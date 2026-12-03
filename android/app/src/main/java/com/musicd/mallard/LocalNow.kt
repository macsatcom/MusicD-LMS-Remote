package com.musicd.mallard

import androidx.compose.runtime.mutableStateOf
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer

/**
 * What the phone's own player plays of Music on device (item 47; PhoneStreamService's local mode), for the screens: the
 * mini player shows it while it plays ([on]), its controls go to the player here, and Lyrion's relay leaves the player
 * alone (PhoneRelay), until Lyrion is asked to play to this phone again, which ends it (Mandarin's rule: a server load
 * takes over). Lyrion isn't told of these tracks; they are this phone's alone.
 */
internal object LocalNow {
    /** Local playback holds the player. */
    @Volatile var on = false; private set
    val active = mutableStateOf(false)
    /**
     * What plays is the phone's own list away from home (item 143, OwnList), not Music on device: the screens are answered
     * from it in the server's shapes, so the ordinary mini player and Now playing show it.
     */
    @Volatile var away = false; private set
    val awayList = mutableStateOf(false)
    val title = mutableStateOf("")
    val artist = mutableStateOf("")
    val album = mutableStateOf("")
    /** The album's key (its page: "phone-album") and its cover's key ("phone-<key>"). */
    val key = mutableStateOf<String?>(null)
    val imageKey = mutableStateOf<String?>(null)
    val playing = mutableStateOf(false)
    @Volatile private var player: ExoPlayer? = null

    /** The player takes up local playback. */
    fun begin(p: ExoPlayer, ownList: Boolean = false) { player = p; on = true; away = ownList; active.value = true; awayList.value = ownList; from(p) }

    /** Local playback over: Lyrion's (or nothing) has the player again. */
    fun end() { on = false; away = false; active.value = false; awayList.value = false; playing.value = false }

    /** What the player has now, read again (on the main thread, as the player's own calls are). */
    fun from(p: Player) {
        if (!on) return
        val m: MediaItem? = p.currentMediaItem
        val md = m?.mediaMetadata
        title.value = md?.title?.toString().orEmpty(); artist.value = md?.artist?.toString().orEmpty(); album.value = md?.albumTitle?.toString().orEmpty()
        key.value = md?.extras?.getString("album_key"); imageKey.value = md?.extras?.getString("image_key")
        playing.value = p.isPlaying
    }

    /** A transport command ("play", "pause", "next", "previous"), from the mini player or the lock screen; on the main thread. */
    fun command(cmd: String) {
        val p = player ?: return
        if (!on) return
        // after an error or the list's end the player is taken up again from where it stopped
        fun go() { if (p.playbackState == Player.STATE_IDLE) p.prepare(); if (p.playbackState == Player.STATE_ENDED) p.seekTo(p.currentMediaItemIndex, 0); p.play() }
        when (cmd) {
            "play" -> go()
            "pause", "stop" -> p.pause()
            "toggle", "playpause" -> if (p.isPlaying) p.pause() else go()
            "next" -> if (p.hasNextMediaItem()) p.seekToNextMediaItem()
            "previous" -> if (p.currentPosition > 3000 || !p.hasPreviousMediaItem()) p.seekTo(0) else p.seekToPreviousMediaItem()
        }
    }

    /** Where it is in the track and how long it is, in ms (0 while nothing). */
    fun position(): Long = player?.currentPosition ?: 0
    fun duration(): Long = player?.duration?.takeIf { it > 0 } ?: 0
}
