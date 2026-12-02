package com.musicd.mallard

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.musicd.mallard.client.NowPlayingView
import com.musicd.mallard.client.PhoneOwn

/**
 * This phone's own player as the screens show it (owner, 2 Dec, bug-list items 107-108): while it runs for Lyrion's player
 * [playerId], what it really does ([own], set by PhoneRelay on the main thread) stands over Lyrion's answer for that room
 * — the play button when it is silent, the place it is at, and while it plays on from its cache by itself that track's names.
 */
internal object PhoneNow {
    var playerId by mutableStateOf<String?>(null)
    var own by mutableStateOf<PhoneOwn?>(null)

    /** Room [roomId]'s view [v] as the screens draw it: this phone's own player's for its own room. */
    fun over(roomId: String, v: NowPlayingView?): NowPlayingView? {
        val o = own ?: return v
        return if (roomId.isNotEmpty() && roomId == playerId && !LocalNow.on) o.over(v) else v
    }

    /** Lyrion's zone [z] for the lock screen and the widget: this phone's own room playing or paused as its player is. */
    fun zone(z: com.musicd.mallard.client.Zone): com.musicd.mallard.client.Zone {
        val o = own ?: return z
        return if (z.id == playerId && !LocalNow.on) z.copy(state = if (o.playing) "playing" else "paused") else z
    }
}
