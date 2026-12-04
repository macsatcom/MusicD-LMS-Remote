package com.musicd.mallard.client

/**
 * This phone's own player as the screens show it while the room is this phone (owner, 2 Dec, bug-list items 107-108:
 * "when playback stops the play button doesn't show, it still shows the pause button"). Lyrion's answer for the phone's
 * player says "playing" for as long as Lyrion streams to it — through a stall, another app's sound, or no connection at all —
 * so the screens take [playing], the place and the length from the phone's own player, and while it plays on from its
 * cache by itself ([offline]) that track's names too (Lyrion's answer still names the track before it).
 */
data class PhoneOwn(val playing: Boolean, val positionMs: Long, val atMs: Long, val lengthMs: Long?, val offline: AheadTrack? = null,
                    /** What the plugin confirmed for the track the phone plays (item 180): its format and signal path. */
                    val quality: SignalNow.Held? = null) {
    /** [v], Lyrion's answer for this phone's player (null before one came), as the phone's own player has it. */
    fun over(v: NowPlayingView?): NowPlayingView? {
        val base = v ?: if (offline != null) NowPlayingView("This phone", "", "", "", null, false, 0.0, null, false, false, atMs) else return null
        val placed = base.copy(playing = playing, seekSeconds = positionMs.coerceAtLeast(0) / 1000.0, answeredAtMs = atMs,
            lengthSeconds = lengthMs?.takeIf { it > 0 }?.let { it / 1000.0 } ?: base.lengthSeconds)
            .let { p -> quality?.let { q -> p.copy(format = q.format ?: p.format, signal = q.signal ?: p.signal) } ?: p }
        val t = offline ?: return placed
        // Its own track: Lyrion's answer names the one before it, so only what the phone confirmed for this one (item 180).
        return placed.copy(title = t.title.ifEmpty { "Next track" }, artist = t.artist, album = t.album, imageKey = null, artists = emptyList(),
            trackId = t.id.toLongOrNull(), albumId = null, format = quality?.format, signal = quality?.signal)
    }
}
