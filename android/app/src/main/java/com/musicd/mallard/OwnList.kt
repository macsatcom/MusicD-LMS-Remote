package com.musicd.mallard

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.MediaSource
import com.musicd.mallard.client.AheadTrack
import com.musicd.mallard.client.GainMode
import com.musicd.mallard.client.Handover
import com.musicd.mallard.client.OwnPlay
import com.musicd.mallard.client.OwnPlayer
import com.musicd.mallard.client.PhoneGain
import com.musicd.mallard.client.PhoneItem
import com.musicd.mallard.client.PhoneList
import com.musicd.mallard.client.PhoneShuffle
import com.musicd.mallard.client.PhoneStream
import com.musicd.mallard.client.PlaysOutbox
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.SignalNow
import com.musicd.mallard.client.ThisPhone
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors

/**
 * AWAY FROM HOME THE PHONE OWNS ITS QUEUE (owner, 3 Dec, bug-list item 143; core OwnQueue.kt says how): a play request
 * becomes the phone's own list (the plugin's /api/phone/list), played on PhoneStreamService's one player from the phone's
 * cache (LocalNow's mode, as Music on device), the next tracks kept made by the plugin (/api/phone/keep) and fetched ahead
 * (PhoneAhead), each levelled as Lyrion would (PhoneGain), its plays sent to the plugin (/api/phone/plays, kept until
 * taken) and the list kept on the phone (phone-queue.json), so it is there to play on the next time, as a music app's is.
 * Every screen is answered from it through ServerClient ([OwnPlayer]). A request the plugin can't make a list of (an app's
 * row, a radio) still goes to Lyrion, whose stream to this phone then takes the player back (PhoneRelay's fresh add).
 */
@OptIn(UnstableApi::class)
internal object OwnList : OwnPlayer {
    private const val NAME = "This phone"
    private val main = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor { r -> Thread(r, "own-list").apply { isDaemon = true } }
    @Volatile private var app: Context? = null

    // The player's side, on the main thread only
    private var player: ExoPlayer? = null
    private var sources: MediaSource.Factory? = null
    private var cache: CacheDataSource.Factory? = null
    private var ahead: PhoneAhead? = null
    private val byId = HashMap<String, PhoneItem>()
    private var seq = 0L
    private var shuffle = 0
    private var counted = false
    private var ticks = 0
    @Volatile private var gain = GainMode()
    @Volatile private var pending: Pair<PhoneList, String>? = null
    /** A zone's list taken on going away (item 144): where in it to start, and the zone to tell once the phone holds it. */
    @Volatile private var handed: Pair<Handover.Taken, String>? = null
    /** The list was taken or played on this trip away (item 219): only then does it go home (Handover.handsBack). */
    @Volatile private var trip = false

    private class Saved(val items: List<PhoneItem>, val index: Int, val ms: Long, val repeat: Int, val shuffle: Int, val gain: GainMode)
    @Volatile private var saved: Saved? = null
    @Volatile private var loaded = false
    private val lock = Any()
    private var outbox: PlaysOutbox? = null

    fun init(c: Context) { app = c.applicationContext; ThisPhone.own = this }

    /** The service's player, and how a track is fetched through the phone's cache; once built (main thread). */
    fun attach(p: ExoPlayer, f: MediaSource.Factory, cached: CacheDataSource.Factory) { player = p; sources = f; cache = cached; p.addListener(watch) }

    /** The service ends: the list kept where it is (main thread). */
    fun detach() {
        save(); main.removeCallbacks(ticker); ahead?.stop(); ahead = null
        player?.removeListener(watch); player = null; sources = null; cache = null
    }

    private val active get() = LocalNow.on && LocalNow.away
    private fun ctx(): Context? = app
    private fun phone(c: Context) = PhoneZone.id ?: ThisPhone.playerId(Store.deviceId(c))
    /** Away, every screen's room is this phone's (AwayRooms' rule); at home only the phone's own player. */
    private fun mine(c: Context, z: String) = Store.awayVia || (z.isNotEmpty() && z == phone(c))
    private fun opus(c: Context) = PhoneStream.opus(Store.awayVia, Store.awayQuality(c))

    private fun <T> onMain(block: () -> T): T? = OwnMove.onMain(main, block)

    // ---- the requests (any thread) ------------------------------------------------------------------------------

    override fun play(path: String, body: JSONObject): JSONObject? {
        val c = ctx() ?: return null
        if (!Store.awayVia) return null
        val client = Store.client(c) ?: return null
        val kind = body.optString("kind", "").ifEmpty { "play_now" }
        val answer = try { client.post("/api/phone/list", OwnPlay.request(Store.deviceId(c), path, body), 60_000) } catch (e: ServerClient.ServerException) {
            // not a list the plugin can make (or a plugin before it could): Lyrion plays it to this phone, as before
            if (e.status == 422 || (e.status == 404 && e.message == "No such route")) { AppLog.line("PHONE", "Lyrion plays this one ($path): ${e.message}"); return null }
            throw e
        }
        val list = PhoneList.parse(answer)
        if (list.items.isEmpty()) throw ServerClient.ServerException(404, "Nothing there to play")
        pending = list to kind
        if (!PhoneStreamService.playOwn(c)) throw IOException("The phone's player couldn't start")
        val first = list.items[list.start]
        AppLog.line("PHONE", "the phone's own list: ${list.items.size} track(s) ($kind, from $path)")
        return JSONObject().put("ok", true).put("queued", list.items.size).put("album", JSONObject().put("title", first.album).put("artist", first.artist))
    }

    override fun state(zoneId: String): JSONObject? {
        val c = ctx() ?: return null
        if (!mine(c, zoneId)) return null
        if (LocalPlay.on) return onMain { LocalPlay.state(phone(c)) }   // Music on Phone, a download (item 173)
        if (active) return onMain { stateNow(c) }
        if (!Store.awayVia) return null
        val s = savedNow(c) ?: return null
        if (onMain { idle() } != true) return null   // Lyrion's stream plays to the phone: its answer stands
        val t = s.items.getOrNull(s.index) ?: return null
        return OwnPlay.zoneState(phone(c), NAME, t, s.ms, null, false, s.shuffle, s.repeat)
    }

    override fun queue(zoneId: String): JSONObject? {
        val c = ctx() ?: return null
        if (LocalPlay.on && mine(c, zoneId)) return onMain { LocalPlay.queue() }
        if (!active || !mine(c, zoneId)) return null
        return onMain { player?.takeIf { active }?.let { OwnPlay.queue(items(it), it.currentMediaItemIndex) } }
    }

    override fun control(zoneId: String, command: String): Boolean {
        val c = ctx() ?: return false
        if (!mine(c, zoneId)) return false
        if (LocalPlay.on) return onMain { LocalPlay.control(command) } == true
        if (active) return onMain { if (active) { LocalNow.command(if (command == "playpause") "toggle" else command); true } else false } == true
        // the list kept from last time, played again: the play button on what Now playing shows
        if (command in setOf("play", "playpause", "toggle") && Store.awayVia && savedNow(c) != null && onMain { idle() } == true) return PhoneStreamService.resumeOwn(c, true)
        return false
    }

    override fun seek(zoneId: String, seconds: Double): Boolean = local(zoneId) { LocalPlay.seek(seconds) } ?: act(zoneId) { p -> p.seekTo((seconds * 1000).toLong()) }

    override fun settings(zoneId: String, shuffle: Int?, repeat: Int?): Boolean = local(zoneId) { LocalPlay.settings(shuffle, repeat) } ?: act(zoneId) { p ->
        repeat?.let { p.repeatMode = repeatMode(it) }
        if (shuffle != null && shuffle != this.shuffle) { this.shuffle = shuffle; reorder(p) }
        gains(); save()
    }

    override fun playFrom(zoneId: String, place: Long): Boolean = local(zoneId) { LocalPlay.playFrom(place) } ?: act(zoneId) { p ->
        if (place in 0 until p.mediaItemCount) { p.seekTo(place.toInt(), 0); LocalNow.command("play") }
    }

    override fun remove(zoneId: String, places: List<Long>): Boolean = local(zoneId) { LocalPlay.remove(places) } ?: act(zoneId) { p ->
        for (k in places.distinct().sortedDescending()) if (k in 0 until p.mediaItemCount) { byId.remove(p.getMediaItemAt(k.toInt()).mediaId); p.removeMediaItem(k.toInt()) }
        gains(); save(); ahead?.soon()
    }

    override fun move(zoneId: String, places: List<Long>, before: Long?, place: String?, play: Boolean): Boolean =
        local(zoneId) { LocalPlay.move(places, before, place, play) } ?: act(zoneId) { p -> OwnMove.apply(p, places, before, place, play); gains(); save(); ahead?.soon() }
    override fun again(zoneId: String, places: List<Long>, place: String): Boolean = local(zoneId) { LocalPlay.again(places, place) } ?: act(zoneId) { p -> val c = ctx(); val f = sources; if (c != null && f != null && OwnMove.again(p, places, place) { at, ms -> p.addMediaSources(at, ms.mapNotNull { m -> byId[m.mediaId]?.let { f.createMediaSource(mediaItem(c, it)) } }) }) { gains(); save(); ahead?.soon() } }

    /** The phone's own music's answer (LocalPlay) for this phone's room, or null when it isn't playing. */
    private fun local(zoneId: String, block: () -> Boolean): Boolean? {
        val c = ctx() ?: return null
        return if (LocalPlay.on && mine(c, zoneId)) onMain(block) == true else null
    }

    private fun act(zoneId: String, block: (ExoPlayer) -> Unit): Boolean {
        val c = ctx() ?: return false
        if (!active || !mine(c, zoneId)) return false
        return onMain { val p = player; if (p != null && active) { block(p); RoomPoke.poke(); true } else false } == true
    }

    // ---- home and away (item 144, HomeAway.kt) --------------------------------------------------------------------

    /** A zone's list [t] put on this phone at its track and place, NOT PLAYING (item 219); [room] told once the phone holds it ([begin]). */
    fun take(c: Context, t: Handover.Taken, room: String): Boolean {
        handed = t to room
        pending = t.list to "play_now"
        if (PhoneStreamService.playOwn(c)) return true
        pending = null; handed = null
        return false
    }

    /** Home again: the own list (tracks, current one, how far in) if taken or played on this trip, playing or not (item 219). */
    fun handBack(): Triple<List<PhoneItem>, Int, Long>? = onMain {
        val p = player
        if (p != null && active && Handover.handsBack(trip, p.mediaItemCount)) Triple(items(p), p.currentMediaItemIndex, p.currentPosition) else null
    }

    fun endTrip() { trip = false }   // home again: the next list to go home is the next trip's

    // ---- the player's side (main thread) -------------------------------------------------------------------------

    /** The list asked for ([play]) on the player: in place of what plays, next, or at the end. */
    fun begin(c: Context) {
        val p = player ?: return
        val f = sources ?: return
        val (list, kind) = pending ?: return
        pending = null
        val hand = handed?.takeIf { it.first.list === list }
        handed = null
        trip = true
        if (hand != null) shuffle = 0   // in the room's own play order, shuffled already if it was
        val place = OwnPlay.place(kind, active && p.mediaItemCount > 0)
        var items = list.items
        var start = list.start
        if (place == OwnPlay.Place.REPLACE && (list.shuffle || kind == PhoneShuffle.KIND || shuffle == 1)) {
            items = listOf(items[start]) + items.filterIndexed { i, _ -> i != start }.shuffled(); start = 0
        }
        if (place == OwnPlay.Place.REPLACE) byId.clear()
        gain = list.gain
        pauseLyrion(c)
        val srcs = items.map { f.createMediaSource(mediaItem(c, it)) }
        when (place) {
            OwnPlay.Place.REPLACE -> {
                p.setMediaSources(srcs, start, hand?.first?.ms ?: 0)
                hand?.let { p.repeatMode = repeatMode(it.first.repeat) }
                // a list handed over on leaving home waits for Play (owner, item 219: "transferring the queue is correct, but not playing")
                p.prepare(); if (hand == null) p.play() else p.playWhenReady = false; counted = false
            }
            OwnPlay.Place.NEXT -> p.addMediaSources((p.currentMediaItemIndex + 1).coerceAtMost(p.mediaItemCount), srcs)
            OwnPlay.Place.END -> p.addMediaSources(srcs)
        }
        started(p)
        hand?.let { (_, room) -> io.execute { HomeAway.held(c, room) } }   // the zone told the phone holds its list (item 219)
    }

    /** The list kept from last time on the player, at its place; played at once when [play]. */
    fun resume(c: Context, play: Boolean) {
        val p = player ?: return
        val f = sources ?: return
        val s = savedNow(c)?.takeIf { it.items.isNotEmpty() } ?: return
        byId.clear(); gain = s.gain; shuffle = s.shuffle; counted = false
        pauseLyrion(c)
        p.setMediaSources(s.items.map { f.createMediaSource(mediaItem(c, it)) }, s.index.coerceIn(0, s.items.size - 1), s.ms.coerceAtLeast(0))
        p.repeatMode = repeatMode(s.repeat)
        p.prepare()
        if (play) { p.play(); trip = true }
        started(p)
        AppLog.line("PHONE", "the phone's own list taken up again: ${s.items.size} track(s)")
    }

    private fun started(p: ExoPlayer) {
        TrackGain.reset()
        LocalNow.begin(p, ownList = true)
        gains(); keepAhead(); save(); RoomPoke.poke()
        main.removeCallbacks(ticker); main.postDelayed(ticker, 5_000)
        io.execute { sendPlays() }
    }

    /** Lyrion's player for this phone paused, so the two don't fight (as Music on device does). */
    private fun pauseLyrion(c: Context) {
        val id = PhoneZone.id ?: return
        val client = Store.client(c) ?: return
        io.execute { runCatching { client.post("/api/control", JSONObject().put("zone_or_output_id", id).put("command", "pause")) } }
    }

    private fun mediaItem(c: Context, t: PhoneItem): MediaItem {
        val id = "own:" + (++seq)
        byId[id] = t
        return MediaItem.Builder().setMediaId(id).setUri(PhoneStream.filePath(t.id, opus(c)))
            .setMediaMetadata(MediaMetadata.Builder().setTitle(t.title).setArtist(t.artist).setAlbumTitle(t.album).build()).build()
    }

    private fun items(p: Player): List<PhoneItem> = (0 until p.mediaItemCount).mapNotNull { byId[p.getMediaItemAt(it).mediaId] }
    private fun repeatMode(r: Int) = when (r) { 1 -> Player.REPEAT_MODE_ONE; 2 -> Player.REPEAT_MODE_ALL; else -> Player.REPEAT_MODE_OFF }
    private fun repeatOf(p: Player) = when (p.repeatMode) { Player.REPEAT_MODE_ONE -> 1; Player.REPEAT_MODE_ALL -> 2; else -> 0 }
    /** Nothing of Lyrion's on the player (the relay holds no tracks). */
    private fun idle(): Boolean = !active && (player?.mediaItemCount ?: 0) == 0

    private fun stateNow(c: Context): JSONObject? {
        val p = player ?: return null
        if (!active) return null
        val playing = p.isPlaying || (p.playWhenReady && p.playbackState == Player.STATE_BUFFERING)
        return byId[p.currentMediaItem?.mediaId].let { cur -> OwnPlay.zoneState(phone(c), NAME, cur, p.currentPosition, p.duration.takeIf { it > 0 }, playing, shuffle, repeatOf(p), SignalNow.of(cur?.id)) }
    }

    /** The track heard now and the one after it, levelled as Lyrion would (WordsSink takes up the next as the decoders move on). */
    private fun gains() {
        val p = player ?: return
        if (!active) return
        val l = items(p)
        val i = p.currentMediaItemIndex
        val rep = repeatOf(p)
        val next = when { rep == 1 -> i; i + 1 < l.size -> i + 1; rep == 2 -> 0; else -> -1 }
        TrackGain.gains(TrackGain.of(PhoneGain.db(gain, l, i, rep)), if (next >= 0) TrackGain.of(PhoneGain.db(gain, l, next, rep)) else 1.0)
    }

    /** Shuffle on: the tracks after the playing one shuffled; off: back in the order they were added (Lyrion's). */
    private fun reorder(p: ExoPlayer) {
        val f = sources ?: return
        val i = p.currentMediaItemIndex
        if (i + 1 >= p.mediaItemCount) return
        val after = (i + 1 until p.mediaItemCount).map { p.getMediaItemAt(it) }
        val order = OwnPlay.reorder(after, shuffle == 1, { it.mediaId.removePrefix("own:").toLongOrNull() ?: 0L }) { it.shuffled() }
        p.removeMediaItems(i + 1, p.mediaItemCount)
        p.addMediaSources(order.map { f.createMediaSource(it) })
    }

    /** The phone tells the plugin how it plays the list's track (item 180); Now playing shows the answer. */
    private fun confirm() { player?.let { p -> SignalCheck.soon(p, { ctx()?.let(::phone) }, { byId[it.mediaId]?.id }, { ctx()?.let(Store::client) }) { RoomPoke.poke() } } }

    private val watch = object : Player.Listener {
        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            if (!active) return
            counted = false; gains(); ahead?.soon(); save(); RoomPoke.poke(); confirm()
        }
        override fun onIsPlayingChanged(isPlaying: Boolean) { if (active) { if (isPlaying) trip = true; save(); RoomPoke.poke(); if (isPlaying) confirm() } }
    }

    /** Every 5 s while the list plays: its play counted once it has played long enough, its place kept now and then. */
    private val ticker = object : Runnable {
        override fun run() {
            val p = player ?: return
            if (!active) return
            if (p.isPlaying) {
                byId[p.currentMediaItem?.mediaId]?.takeIf { !counted }?.let { t ->
                    val dur = t.duration ?: p.duration.takeIf { it > 0 }?.let { it / 1000.0 }
                    if (OwnPlay.counts(p.currentPosition / 1000.0, dur)) { counted = true; addPlay(OwnPlay.play(t, System.currentTimeMillis())) }
                }
                if (++ticks % 3 == 0) save()
                if (ticks % 60 == 0) io.execute { sendPlays() }
            }
            main.postDelayed(this, 5_000)
        }
    }

    /** The tracks after the playing one, kept made by the plugin and fetched onto the phone (PhoneAhead, its own list). */
    private fun keepAhead() {
        ahead?.let { it.soon(); return }
        val c = ctx() ?: return
        val p = player ?: return
        val cf = cache ?: return
        ahead = PhoneAhead(c, p, cf, { Store.client(c) }, "", { opus(c) }, upcoming = {
            val l = if (active) items(p) else emptyList()
            val i = p.currentMediaItemIndex
            (i + 1 until l.size).map { AheadTrack(l[it].id, l[it].title, l[it].artist, l[it].album) }
        }).also { it.soon() }
    }

    // ---- kept on the phone --------------------------------------------------------------------------------------

    private fun queueFile(c: Context) = File(c.filesDir, "phone-queue.json")
    private fun playsFile(c: Context) = File(c.filesDir, "phone-plays.json")

    /** The list and its place, kept (main thread; written behind). */
    private fun save() {
        val p = player ?: return
        val c = ctx() ?: return
        if (!active) return
        val s = Saved(items(p), p.currentMediaItemIndex, p.currentPosition, repeatOf(p), shuffle, gain)
        saved = s; loaded = true
        io.execute {
            runCatching {
                queueFile(c).writeText(JSONObject().put("items", JSONArray(s.items.map { it.json() })).put("index", s.index).put("ms", s.ms)
                    .put("repeat", s.repeat).put("shuffle", s.shuffle).put("gain", s.gain.json()).toString())
            }.onFailure { AppLog.line("PHONE", "couldn't keep the phone's list: ${it.message}") }
        }
    }

    private fun savedNow(c: Context): Saved? = synchronized(lock) {
        if (!loaded) {
            loaded = true
            saved = runCatching {
                val j = JSONObject(queueFile(c).readText())
                val a = j.optJSONArray("items") ?: JSONArray()
                Saved((0 until a.length()).mapNotNull { PhoneItem.parse(a.optJSONObject(it)) }, j.optInt("index", 0), j.optLong("ms", 0),
                    j.optInt("repeat", 0), j.optInt("shuffle", 0), GainMode.parse(j.optJSONObject("gain")))
            }.getOrNull()?.takeIf { it.items.isNotEmpty() }
        }
        saved
    }

    private fun box(c: Context): PlaysOutbox = outbox ?: PlaysOutbox(runCatching { playsFile(c).readText() }.getOrNull()).also { outbox = it }

    private fun addPlay(j: JSONObject) {
        val c = ctx() ?: return
        io.execute {
            synchronized(lock) { box(c).add(j); runCatching { playsFile(c).writeText(box(c).text()) } }
            sendPlays()
        }
    }

    /** What the phone played, to the plugin (its play log and Lyrion's play counts, item 149); kept when it can't be (io thread). */
    private fun sendPlays() {
        val c = ctx() ?: return
        repeat(20) {
            val those = synchronized(lock) { box(c).next() }
            if (those.isEmpty()) return
            val client = Store.client(c) ?: return
            val ok = runCatching { client.post("/api/phone/plays", box(c).body(Store.deviceId(c), those)) }
                .onFailure { AppLog.line("PHONE", "${those.size} play(s) kept on the phone for now: ${it.message}") }.isSuccess
            if (!ok) return
            synchronized(lock) { box(c).sent(those); runCatching { playsFile(c).writeText(box(c).text()) } }
        }
    }
}
