package com.musicd.mallard

import androidx.compose.runtime.mutableStateOf
import com.musicd.mallard.client.NowPlayingView
import com.musicd.mallard.client.PhoneOwn

/**
 * This phone's own player as the screens show it (owner, 2 Dec, bug-list items 107-108): while it runs for Lyrion's player
 * [playerId], what it really does ([own], set by PhoneRelay on the main thread) stands over Lyrion's answer for that room
 * — the play button when it is silent, the place it is at, and while it plays on from its cache by itself that track's names.
 */
internal object PhoneNow {
    private val playerIdState = mutableStateOf<String?>(null)
    private val ownState = mutableStateOf<PhoneOwn?>(null)
    // Plain copies for the lock screen's poll (NowPlayingService's own thread): Compose state is read only by the screens,
    // on the main thread (item 122: read from another thread mid-frame, it crashed Mallard as it opened).
    @Volatile private var playerIdNow: String? = null
    @Volatile private var ownNow: PhoneOwn? = null

    /** Lyrion's player this phone's own player runs for; set on the main thread (PhoneRelay). */
    var playerId: String?
        get() = playerIdState.value
        set(v) { playerIdNow = v; playerIdState.value = v }
    /** What this phone's own player does; set on the main thread (PhoneRelay). */
    var own: PhoneOwn?
        get() = ownState.value
        set(v) { ownNow = v; ownState.value = v }

    /** Room [roomId]'s view [v] as the screens draw it: this phone's own player's for its own room. */
    fun over(roomId: String, v: NowPlayingView?): NowPlayingView? {
        val o = own ?: return v
        return if (roomId.isNotEmpty() && roomId == playerId && !LocalNow.on) o.over(v) else v
    }

    /** Lyrion's zone [z] for the lock screen and the widget: this phone's own room playing or paused as its player is. Any thread. */
    fun zone(z: com.musicd.mallard.client.Zone): com.musicd.mallard.client.Zone {
        val o = ownNow ?: return z
        return if (z.id == playerIdNow && !LocalNow.on) z.copy(state = if (o.playing) "playing" else "paused") else z
    }
}
