package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/*
 * AWAY FROM HOME THE PHONE OWNS ITS QUEUE (owner, 3 Dec, bug-list item 143, step 2 of 3; the plugin's half is item 142):
 * "once it has tracks cached it must act like a normal music app". Away, a play request is not sent to Lyrion: the phone
 * asks the plugin what it MEANS (/api/phone/list: the tracks, each by its id), plays them on its own player from its
 * cache, skips, seeks and plays on with no signal, and hands back what it played (/api/phone/plays). Every screen asks
 * the same things as before (ServerClient); while the phone's own list plays they are answered here ([OwnPlayer]), in
 * the server's shapes, so Now playing, the mini player, the Queue and the lock screen follow it with nothing new to draw.
 * The pure half lives here; the app's OwnPlay.kt runs it on the phone's player.
 */

/** A track's ReplayGain facts as Lyrion holds them (the plugin sends them); [remote] a stream's (Qobuz, TIDAL). */
data class GainFacts(val track: Double? = null, val trackPeak: Double? = null, val album: Double? = null, val albumPeak: Double? = null, val remote: Boolean = false) {
    fun json(): JSONObject = JSONObject().apply {
        track?.let { put("track", it) }; trackPeak?.let { put("track_peak", it) }; album?.let { put("album", it) }; albumPeak?.let { put("album_peak", it) }
        if (remote) put("remote", 1)
    }
    companion object {
        fun parse(j: JSONObject?): GainFacts? = j?.let {
            GainFacts(it.num("track"), it.num("track_peak"), it.num("album"), it.num("album_peak"), it.optInt("remote", 0) != 0 || it.optBoolean("remote", false))
        }
    }
}

/** One track of the phone's own list: [id] a library file's own (numeric) or "qobuz-<n>"/"tidal-<n>"; [offset] its library album. */
data class PhoneItem(
    val id: String, val title: String, val artist: String, val album: String, val duration: Double? = null, val tracknum: Int? = null,
    val disc: Int? = null, val imageKey: String? = null, val offset: Long? = null, val gain: GainFacts? = null,
) {
    fun json(): JSONObject = JSONObject().put("id", id).put("title", title).put("artist", artist).put("album", album).apply {
        duration?.let { put("duration", it) }; tracknum?.let { put("tracknum", it) }; disc?.let { put("disc", it) }
        imageKey?.let { put("image_key", it) }; offset?.let { put("offset", it) }; gain?.let { put("gain", it.json()) }
    }
    companion object {
        fun parse(j: JSONObject?): PhoneItem? {
            if (j == null) return null
            val id = j.optString("id", "").takeIf { it.matches(Regex(PhoneStream.TRACK_ID)) } ?: return null
            return PhoneItem(id, j.optString("title", ""), j.optString("artist", ""), j.optString("album", ""), j.num("duration"),
                j.num("tracknum")?.toInt(), j.num("disc")?.toInt(), j.optString("image_key", "").ifEmpty { null }.takeIf { !j.isNull("image_key") },
                j.num("offset")?.toLong(), GainFacts.parse(j.optJSONObject("gain")))
        }
    }
}

/** The levelling Lyrion's player prefs set for this phone's player: [mode] 0 off, 1 track, 2 album, 3 smart; [local]/[remote] dB. */
data class GainMode(val mode: Int = 0, val local: Double = 0.0, val remote: Double = -5.0) {
    fun json(): JSONObject = JSONObject().put("mode", mode).put("local", local).put("remote", remote)
    companion object {
        fun parse(j: JSONObject?): GainMode = if (j == null) GainMode() else
            GainMode(j.optInt("mode", 0).takeIf { it in 0..3 } ?: 0, j.num("local") ?: 0.0, j.num("remote") ?: -5.0)
    }
}

/** /api/phone/list's answer: the tracks, the one to start from, whether to shuffle them, and the levelling. */
data class PhoneList(val items: List<PhoneItem>, val start: Int, val shuffle: Boolean, val gain: GainMode) {
    companion object {
        fun parse(j: JSONObject): PhoneList {
            val a = j.optJSONArray("items") ?: JSONArray()
            val items = (0 until a.length()).mapNotNull { PhoneItem.parse(a.optJSONObject(it)) }
            return PhoneList(items, j.optInt("start", 0).takeIf { it in items.indices } ?: 0, j.optBoolean("shuffle", false), GainMode.parse(j.optJSONObject("gain")))
        }
    }
}

/**
 * The dB Lyrion would level a track by (Slim::Player::ReplayGain fetchGainMode, item 143: "as Lyrion does"): off → none;
 * a stream → its own gain, else the remote setting; track mode → the track's, else the local setting; album mode → the
 * album's; smart → the album's while a neighbour in the list is the same album's next or last track, else as track mode.
 * Every answer held under the peak (preventClipping).
 */
object PhoneGain {
    fun db(mode: GainMode?, items: List<PhoneItem>, i: Int, repeat: Int): Double? {
        val m = mode ?: return null
        if (m.mode == 0) return null
        val t = items.getOrNull(i) ?: return null
        val g = t.gain ?: GainFacts()
        if (g.remote) return clip(g.track ?: m.remote, g.trackPeak)
        if (m.mode == 1) return clip(g.track ?: m.local, g.trackPeak)
        if (m.mode == 2) return clip(g.album, g.albumPeak)
        if (g.album != null && (match(items, i, -1, repeat) || match(items, i, 1, repeat))) return clip(g.album, g.albumPeak)
        return clip(g.track ?: m.local, g.trackPeak)
    }

    /** Lyrion's trackAlbumMatch: the track [offset] away is the same album's, numbered that far on (wrapping only while repeating). */
    private fun match(items: List<PhoneItem>, i: Int, offset: Int, repeat: Int): Boolean {
        val n = items.size
        if (n <= 1 || repeat == 1) return false
        val k = i + offset
        if (k < 0) return repeat != 0 && match(items, i, n - 1, repeat)
        if (k >= n) return repeat != 0 && match(items, i, -i, repeat)
        val a = items[i]; val b = items[k]
        if ((a.gain?.remote == true) != (b.gain?.remote == true)) return false
        return a.offset != null && a.offset == b.offset && a.tracknum != null && b.tracknum != null && a.tracknum + offset == b.tracknum
    }

    /** Lyrion's preventClipping: no louder than the peak allows. */
    fun clip(gain: Double?, peak: Double?): Double? {
        if (gain != null && peak != null && peak > 0) {
            val noclip = -20 * Math.log10(peak)
            if (noclip < gain) return noclip
        }
        return gain
    }
}

/** The phone's own list, as the screens are answered from it, and the requests it is made from. */
object OwnPlay {
    /** The play requests the plugin turns into the phone's list (ApiPhoneList.pm _list); anything else still goes to Lyrion. */
    private val PATHS = setOf(
        "/api/play", "/api/play-track", "/api/play-tracks", "/api/play-multi", "/api/play-unheard", "/api/shortcut/play-random",
        "/api/playlist/play", "/api/playlist/play-track", "/api/smart-picks/play", "/api/streaming/play", "/api/tags/play",
    )

    fun takes(path: String): Boolean = path.substringBefore('?') in PATHS

    /** The played tracks /api/queue lists, the latest (lib/zonesview.js PLAYED_MAX, item 253). */
    const val PLAYED_MAX = 100

    /** Where new tracks go in the list. */
    enum class Place { REPLACE, NEXT, END }

    /** A request's [kind] (play_now, play_next, queue, shuffle) as a place; with nothing in the list everything starts it. */
    fun place(kind: String, hasList: Boolean): Place = when {
        !hasList -> Place.REPLACE
        kind == "play_next" || kind == "add_next" -> Place.NEXT
        kind == "queue" || kind == "add" -> Place.END
        else -> Place.REPLACE
    }

    /** /api/phone/list's body for the request [path] [body] the screen made. */
    fun request(deviceId: String, path: String, body: JSONObject): JSONObject =
        JSONObject().put("device_id", deviceId).put("path", path.substringBefore('?')).put("body", body)

    /** Lyrion's scrobble rule (lib/scrobble.js): a play counts once it has played 30 s and half its length or 4 minutes. */
    fun counts(elapsedS: Double, durationS: Double?): Boolean =
        elapsedS >= 30 && (durationS == null || durationS <= 0 || elapsedS >= durationS * 0.5 || elapsedS >= 240)

    /** One play for /api/phone/plays, [ts] ms when it counted. */
    fun play(t: PhoneItem, ts: Long): JSONObject = JSONObject().put("ts", ts).put("track", t.title).put("artist", t.artist).put("album", t.album)
        .put("duration", t.duration ?: 0.0).put("id", t.id)

    /**
     * The list after [cur] in its new order: shuffled ([on], by [shuffle]) or back in the order each was added ([seq], the
     * numbers they were given), the track playing left where it is — as Lyrion's shuffle and unshuffle.
     */
    fun <T> reorder(after: List<T>, on: Boolean, seq: (T) -> Long, shuffle: (List<T>) -> List<T>): List<T> = if (on) shuffle(after) else after.sortedBy(seq)

    /** /api/zone-state's answer for this phone's own list ([cur] playing at [positionMs]; [shuffle] 0/1, [repeat] 0 off, 1 track, 2 all). */
    fun zoneState(playerId: String, name: String, cur: PhoneItem?, positionMs: Long, lengthMs: Long?, playing: Boolean, shuffle: Int, repeat: Int,
                  quality: SignalNow.Held? = null): JSONObject {
        val z = JSONObject().put("zone_id", playerId).put("display_name", name)
            .put("state", if (cur == null) "stopped" else if (playing) "playing" else "paused")
            .put("shuffle", shuffle).put("repeat", repeat).put("radio", false)
            .put("is_play_allowed", true).put("is_pause_allowed", true).put("is_next_allowed", true).put("is_previous_allowed", true).put("is_seek_allowed", true)
            .put("outputs", JSONArray().put(JSONObject().put("output_id", playerId).put("display_name", name).put("is_muted", false)))
        if (cur != null) {
            val len = lengthMs?.takeIf { it > 0 }?.let { it / 1000 } ?: cur.duration?.toLong()
            z.put("now_playing", JSONObject().put("line1", cur.title).put("line2", cur.artist).put("line3", cur.album)
                .put("image_key", cur.imageKey ?: JSONObject.NULL).put("length", len ?: JSONObject.NULL)
                .put("seek_position", positionMs.coerceAtLeast(0) / 1000).put("album_offset", cur.offset ?: JSONObject.NULL)
                .put("track_id", cur.id.toLongOrNull() ?: JSONObject.NULL)
                // What it plays as (item 180): the plugin's confirmed path for this track, or a file's own quality
                .apply { quality?.format?.let { put("format", JSONObject().put("kind", it.kind).put("text", it.text)) }; quality?.signal?.let { put("signal", it.json()) } })
        }
        return JSONObject().put("zone", z)
    }

    /** /api/queue's answer: from track [cur] on (each by its place in the list), and those before it as played, oldest first (item 253). */
    fun queue(items: List<PhoneItem>, cur: Int): JSONObject {
        fun row(i: Int) = items[i].let { t ->
            JSONObject().put("queue_item_id", i).put("title", t.title).put("subtitle", t.artist).put("album", t.album)
                .put("image_key", t.imageKey ?: JSONObject.NULL).put("length", t.duration?.toInt() ?: JSONObject.NULL).put("tracknum", t.tracknum ?: 0)
        }
        val a = JSONArray(); val p = JSONArray()
        for (i in cur.coerceAtLeast(0) until items.size) a.put(row(i))
        for (i in maxOf(0, cur.coerceAtMost(items.size) - PLAYED_MAX) until cur.coerceAtMost(items.size)) p.put(row(i))
        return JSONObject().put("items", a).put("played", p).put("cur_index", if (cur in items.indices) cur else JSONObject.NULL)
    }
}

/**
 * What the phone played, kept until the plugin has it (/api/phone/plays): sent as each counts and again with the next
 * when it couldn't be (no signal), oldest first; the plugin takes each once, so a play sent twice counts once.
 */
class PlaysOutbox(saved: String? = null) {
    private val plays = ArrayList<JSONObject>()
    init { runCatching { JSONArray(saved ?: "[]") }.getOrNull()?.let { a -> for (i in 0 until a.length()) a.optJSONObject(i)?.let { plays += it } } }

    val size: Int get() = plays.size

    /** A play added; the oldest dropped past [MAX] (a phone away for months without a signal). */
    fun add(p: JSONObject) { plays += p; while (plays.size > MAX) plays.removeAt(0) }

    /** The next to send: the oldest [n]. */
    fun next(n: Int = BATCH): List<JSONObject> = plays.take(n)

    /** The plugin has these: they go. */
    fun sent(those: List<JSONObject>) { plays.removeAll { p -> those.any { it === p } } }

    /** /api/phone/plays's body. */
    fun body(deviceId: String, those: List<JSONObject>): JSONObject = JSONObject().put("device_id", deviceId).put("plays", JSONArray(those))

    /** As kept on the phone. */
    fun text(): String = JSONArray(plays).toString()

    companion object { const val MAX = 2000; const val BATCH = 100 }
}

/**
 * The phone's own player, set by the app while it can play its own list: ServerClient asks it first, and a request it
 * answers never reaches Lyrion. Each answer is null (or false) when it isn't its to answer — at home, or a room that
 * isn't this phone, or (for the transport) while the phone's own list isn't what plays.
 */
interface OwnPlayer {
    /** A play request: the list made and playing, answered as the server would; null when Lyrion is to have it. */
    fun play(path: String, body: JSONObject): JSONObject?
    fun state(zoneId: String): JSONObject?
    fun queue(zoneId: String): JSONObject?
    fun control(zoneId: String, command: String): Boolean
    fun seek(zoneId: String, seconds: Double): Boolean
    /** [shuffle] 0/1 and [repeat] 0 off, 1 track, 2 all (null: as it is). */
    fun settings(zoneId: String, shuffle: Int?, repeat: Int?): Boolean
    fun playFrom(zoneId: String, place: Long): Boolean
    fun remove(zoneId: String, places: List<Long>): Boolean
    /** [places] moved together before [before] (null: the end) or to [place] "next"/"end" (QueueMoves.plan); [play] plays the first. */
    fun move(zoneId: String, places: List<Long>, before: Long?, place: String?, play: Boolean): Boolean = false
    /** Played tracks [places] put in again (item 253): "next" after the playing one, or "end". */
    fun again(zoneId: String, places: List<Long>, place: String): Boolean = false
}

private fun JSONObject.num(k: String): Double? = if (!has(k) || isNull(k)) null else optDouble(k, Double.NaN).takeIf { !it.isNaN() }
