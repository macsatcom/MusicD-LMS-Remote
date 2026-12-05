package com.musicd.mallard

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import com.musicd.mallard.client.Handover
import com.musicd.mallard.client.ServerClient

/**
 * THE LIST GOES WITH THE PHONE, HOME AND AWAY (owner, 3 Dec, bug-list item 144; core Handover.kt, the plugin's
 * ApiPhoneHand.pm), AS THE OWNER SETS IT (item 219: Settings → Audio devices, the plugin's Transfer.pm decides). Called by
 * Away on its own thread as the phone leaves home or comes back; blocking.
 */
internal object HomeAway {
    /** When the phone was last seen at home (Away's look), so that opening the app already away takes nothing. */
    @Volatile var homeAt = 0L

    /**
     * Gone away: the queue of the last zone that played (the plugin knows it; the room kept for home as the fallback), from
     * its current track and place, put on this phone's own list NOT PLAYING. Nothing when Transfer Queue is off, the phone
     * already plays its own music, or wasn't just at home (Handover.leaving).
     */
    fun leave(c: Context) {
        if (LocalNow.on || !Handover.leaving(homeAt, System.currentTimeMillis())) return
        val room = Handover.room(Store.zone(c), PhoneZone.ownId(c)).orEmpty()
        val client = Store.client(c) ?: return
        val t = runCatching { Handover.taken(client.post(Handover.TAKE, Handover.ask(Store.deviceId(c), room), 30_000)) }
            .getOrElse { AppLog.line("AWAY", "the zone's list wasn't taken: ${it.message}"); return }
            ?: run { AppLog.line("AWAY", "away: no zone's list to take (switched off, or nothing the phone can play)"); return }
        val from = t.room.ifEmpty { room }
        if (OwnList.take(c, t, from)) AppLog.line("AWAY", "away: $from's list (${t.list.items.size} track(s)) put on this phone, waiting for Play")
        else AppLog.line("AWAY", "the phone's player couldn't start: the zone keeps its list", anomaly = true)
    }

    /** The phone holds [room]'s list now: the zone stopped and cleared only when Stop Transfer Zone Playing is on (item 219). */
    fun held(c: Context, room: String) {
        val client = Store.client(c) ?: return
        runCatching { client.post(Handover.TAKEN, Handover.ask(Store.deviceId(c), room)) }
            .onSuccess { AppLog.line("AWAY", "the zone's list is on this phone, waiting for Play" + if (it.optBoolean("stopped")) "; the zone stopped and cleared" else "; the zone left as it was") }
            .onFailure { AppLog.line("AWAY", "the zone wasn't told the phone holds its list: ${it.message}") }
    }

    /**
     * Home again with a list taken or played on this trip: the default home zone (the plugin decides; the room kept for home
     * as the fallback) is given it at the same track, not playing, through the home address (else [fallback], the way the
     * phone came) — unless that zone plays something by then, when it is left to it and the phone says so (owner, 5 Dec,
     * item 221). Either way the list becomes This phone's own queue at home (Handover.here), so choosing This phone finds the
     * queue it came back with, not the one Lyrion kept from before it left. True when a zone has it; the phone is stopped
     * after (PhoneZone.goHome), keeping its list and place.
     */
    fun arrive(c: Context, fallback: ServerClient?): Boolean {
        val got = OwnList.handBack()?.takeIf { it.first.isNotEmpty() }
        OwnList.endTrip()
        val (items, index, ms) = got ?: return false
        val body = Handover.give(Store.deviceId(c), Handover.room(Store.zone(c), PhoneZone.ownId(c)).orEmpty(), items, index, ms)
        var reached: ServerClient? = null
        var handed = false
        var why: String? = null
        for (client in listOfNotNull(Store.client(c), fallback)) {
            val j = try { client.post(Handover.GIVE, body, 20_000) } catch (e: ServerClient.ServerException) {
                reached = client; why = e.message; AppLog.line("PHONE", "home: no zone took the phone's list: ${e.message}"); break
            } catch (e: Exception) { AppLog.line("PHONE", "home: the phone's list couldn't be sent: ${e.message}"); continue }
            reached = client
            if (j.optBoolean("off")) AppLog.line("PHONE", "home: Away from Home Transfer Queue is off; the phone's list stays on it")
            else { handed = true; AppLog.line("PHONE", "home: the phone's list (${items.size} track(s)) handed to ${j.optString("room")}, waiting for Play") }
            break
        }
        reached?.let { client ->
            runCatching { client.post(Handover.GIVE, Handover.here(body), 20_000) }
                .onSuccess { AppLog.line("PHONE", "home: the phone's list is This phone's queue at home") }
                .onFailure { AppLog.line("PHONE", "home: This phone's queue at home wasn't set: ${it.message}") }
        }
        if (!handed) why?.let { w -> Handler(Looper.getMainLooper()).post { Toast.makeText(c, Handover.stayed(w), Toast.LENGTH_LONG).show() } }
        return handed
    }
}
