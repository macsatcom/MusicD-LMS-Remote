package com.musicd.mallard

import android.content.Context
import com.musicd.mallard.client.Handover
import com.musicd.mallard.client.ServerClient

/**
 * THE LIST GOES WITH THE PHONE, HOME AND AWAY (owner, 3 Dec, bug-list item 144; core Handover.kt, the plugin's
 * ApiPhoneHand.pm). Called by Away on its own thread as the phone leaves home or comes back; blocking.
 */
internal object HomeAway {
    /** When the phone was last seen at home (Away's look), so that opening the app already away takes nothing. */
    @Volatile var homeAt = 0L

    /**
     * Gone away while the room kept for home plays: its list, from the playing track and place, played on this phone's own
     * list, and the room paused once the phone holds it. Nothing when the phone already plays its own music, or wasn't
     * just at home (Handover.leaving).
     */
    fun leave(c: Context) {
        if (LocalNow.on || !Handover.leaving(homeAt, System.currentTimeMillis())) return
        val room = Handover.room(Store.zone(c), PhoneZone.ownId(c)) ?: return
        val client = Store.client(c) ?: return
        val t = runCatching { Handover.taken(client.post(Handover.TAKE, Handover.ask(Store.deviceId(c), room), 30_000)) }
            .getOrElse { AppLog.line("AWAY", "the room's list wasn't taken: ${it.message}"); return }
            ?: run { AppLog.line("AWAY", "away: the room plays nothing the phone can take"); return }
        if (OwnList.take(c, t, room)) AppLog.line("AWAY", "away: the room's list (${t.list.items.size} track(s)) taken onto this phone")
        else AppLog.line("AWAY", "the phone's player couldn't start: the room plays on", anomaly = true)
    }

    /**
     * Home again while the phone's own list plays: the room kept for home is given it at the same track, not playing, through
     * the home address (else [fallback], the way the phone came). True when the room has it; the phone is stopped after.
     */
    fun arrive(c: Context, fallback: ServerClient?): Boolean {
        val room = Handover.room(Store.zone(c), PhoneZone.ownId(c)) ?: return false
        val (items, index, ms) = OwnList.playingNow()?.takeIf { it.first.isNotEmpty() } ?: return false
        val body = Handover.give(Store.deviceId(c), room, items, index, ms)
        for (client in listOfNotNull(Store.client(c), fallback)) {
            val ok = runCatching { client.post(Handover.GIVE, body, 20_000) }
                .onFailure { AppLog.line("PHONE", "home: the room didn't take the phone's list: ${it.message}") }.isSuccess
            if (ok) { AppLog.line("PHONE", "home: the phone's list (${items.size} track(s)) handed to the room"); return true }
        }
        return false
    }
}
