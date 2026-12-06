package com.musicd.mallard

import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.MediaSource
import com.musicd.mallard.client.OwnPlay
import com.musicd.mallard.client.PhoneItem
import org.json.JSONObject

/**
 * Now playing for Music on Phone and Downloads (owner, 3 Dec, item 173: the mini player's tap opened the album's page again,
 * one more on every tap, so Back took as many taps). While the phone's own player plays them (LocalNow, not the list away,
 * which OwnList answers), this phone's room is answered from that player in the server's shapes, as the list away is: its
 * track, cover, place, queue and controls. OwnList asks here first; everything on the main thread.
 */
@OptIn(UnstableApi::class)
internal object LocalPlay {
    private const val NAME = "This phone"
    private var player: ExoPlayer? = null
    private var sources: MediaSource.Factory? = null
    private var shuffle = 0
    /** The list's order before shuffle was turned on: each track's place, by its id. */
    private val order = HashMap<String, Int>()

    /** This phone's room: the one Now playing opens on from the mini player. */
    fun room(c: android.content.Context): String = PhoneZone.id ?: com.musicd.mallard.client.ThisPhone.playerId(Store.deviceId(c))

    /** Music on Phone or a download holds the player. Any thread. */
    val on: Boolean get() = LocalNow.on && !LocalNow.away

    /** The service's player, and how its own files are read ([f], PhoneStreamService's local sources). */
    fun attach(p: ExoPlayer, f: MediaSource.Factory) { player = p; sources = f; p.addListener(watch) }
    fun detach() { player?.removeListener(watch); player = null; sources = null }

    /** A new list of the phone's own music on the player: in its own order, shuffle off. */
    fun began() { shuffle = 0; order.clear(); RoomPoke.poke() }

    private val watch = object : Player.Listener {
        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) { if (on) RoomPoke.poke() }
        override fun onIsPlayingChanged(isPlaying: Boolean) { if (on) RoomPoke.poke() }
    }

    private fun item(m: MediaItem): PhoneItem {
        val md = m.mediaMetadata
        val x = md.extras
        return PhoneItem(m.mediaId, md.title?.toString().orEmpty(), md.artist?.toString().orEmpty(), md.albumTitle?.toString().orEmpty(),
            duration = x?.getDouble("duration")?.takeIf { it > 0 }, imageKey = x?.getString("image_key"))
    }

    private fun items(p: Player): List<PhoneItem> = (0 until p.mediaItemCount).map { item(p.getMediaItemAt(it)) }
    private fun repeatOf(p: Player) = when (p.repeatMode) { Player.REPEAT_MODE_ONE -> 1; Player.REPEAT_MODE_ALL -> 2; else -> 0 }

    /** /api/zone-state's answer for this phone's room [id], or null when the phone's own music isn't playing. */
    fun state(id: String): JSONObject? {
        val p = player?.takeIf { on } ?: return null
        val playing = p.isPlaying || (p.playWhenReady && p.playbackState == Player.STATE_BUFFERING)
        val cur = p.currentMediaItem?.let(::item)
        // a file of the phone's own: its actual quality (item 180), no path
        return OwnPlay.zoneState(id, NAME, cur, p.currentPosition, p.duration.takeIf { it > 0 }, playing, shuffle, repeatOf(p), cur?.let { SignalCheck.local(p, it.id) })
    }

    /** /api/queue's answer: the track playing and those after it, the ones before it as played. */
    fun queue(): JSONObject? = player?.takeIf { on }?.let { OwnPlay.queue(items(it), it.currentMediaItemIndex) }

    /** Play, pause, next, previous: the phone's own player's. */
    fun control(command: String): Boolean {
        if (!on) return false
        LocalNow.command(if (command == "playpause") "toggle" else command)
        return true
    }

    fun seek(seconds: Double): Boolean = act { it.seekTo((seconds * 1000).toLong()) }

    fun playFrom(place: Long): Boolean = act { p -> if (place in 0 until p.mediaItemCount) { p.seekTo(place.toInt(), 0); LocalNow.command("play") } }

    fun remove(places: List<Long>): Boolean = act { p -> for (k in places.distinct().sortedDescending()) if (k in 0 until p.mediaItemCount) p.removeMediaItem(k.toInt()) }

    fun move(places: List<Long>, before: Long?, place: String?, play: Boolean): Boolean = act { p -> OwnMove.apply(p, places, before, place, play) }

    /** Played tracks put in again (item 253): the same items, after the playing one or at the end. */
    fun again(places: List<Long>, place: String): Boolean = act { p -> OwnMove.again(p, places, place) { at, ms -> p.addMediaItems(at, ms) } }

    /** [shuffle] 0/1 (the tracks after the playing one shuffled, or back in their order) and [repeat] 0 off, 1 track, 2 all. */
    fun settings(shuffle: Int?, repeat: Int?): Boolean = act { p ->
        repeat?.let { p.repeatMode = when (it) { 1 -> Player.REPEAT_MODE_ONE; 2 -> Player.REPEAT_MODE_ALL; else -> Player.REPEAT_MODE_OFF } }
        if (shuffle != null && shuffle != this.shuffle) { this.shuffle = shuffle; reorder(p) }
    }

    private fun reorder(p: ExoPlayer) {
        val f = sources ?: return
        if (shuffle == 1 && order.isEmpty()) for (i in 0 until p.mediaItemCount) order.putIfAbsent(p.getMediaItemAt(i).mediaId, i)
        val i = p.currentMediaItemIndex
        if (i + 1 >= p.mediaItemCount) return
        val after = (i + 1 until p.mediaItemCount).map { p.getMediaItemAt(it) }
        val next = OwnPlay.reorder(after, shuffle == 1, { (order[it.mediaId] ?: Int.MAX_VALUE).toLong() }) { it.shuffled() }
        if (shuffle == 0) order.clear()
        p.removeMediaItems(i + 1, p.mediaItemCount)
        p.addMediaSources(next.map { f.createMediaSource(it) })
    }

    private fun act(block: (ExoPlayer) -> Unit): Boolean {
        val p = player?.takeIf { on } ?: return false
        block(p); RoomPoke.poke()
        return true
    }
}
