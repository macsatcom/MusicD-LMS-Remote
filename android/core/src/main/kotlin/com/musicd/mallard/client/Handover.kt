package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/**
 * THE LIST GOES WITH THE PHONE, HOME AND AWAY (owner, 3 Dec, bug-list item 144; the plugin's ApiPhoneHand.pm). Leaving
 * home while the room kept for home plays, the phone takes that room's queue ([TAKE]) and plays on from the same track and
 * place on its own list (item 143), and once it holds it the room is paused ([TAKEN]). Coming home while its own list
 * plays, the room is given the list at that track, NOT playing ([GIVE]; item 166: nobody at home is played to unasked),
 * and the phone stops — unless the room plays something else by then (someone at home is listening: it is left to it).
 * The room is never this phone's own player.
 */
object Handover {
    const val TAKE = "/api/phone/take"
    const val TAKEN = "/api/phone/taken"
    const val GIVE = "/api/phone/give"
    /** Away only counts as LEAVING home when the phone was home this recently (not the app opened already away). */
    const val LEFT_MS = 10 * 60_000L

    /**
     * Whether going away now is leaving home: the phone was seen at home ([homeAt], 0 for never since the app started)
     * within [LEFT_MS]. Opened away, the phone never takes a room's music — someone at home may be listening to it.
     */
    fun leaving(homeAt: Long, now: Long): Boolean = homeAt > 0 && now - homeAt in 0..LEFT_MS

    /** The room the list comes from or goes to: the one kept for home, never this phone's own player ([own]). */
    fun room(home: String?, own: String): String? = home?.trim()?.takeIf { it.isNotEmpty() && it != own }

    fun ask(deviceId: String, room: String): JSONObject = JSONObject().put("device_id", deviceId).put("room", room)

    /** The phone's list for the room: its tracks by id, the one playing ([index]) and how far in it is ([ms]). */
    fun give(deviceId: String, room: String, items: List<PhoneItem>, index: Int, ms: Long): JSONObject =
        ask(deviceId, room).put("ids", JSONArray(items.map { it.id })).put("index", index).put("ms", ms.coerceAtLeast(0))

    /** What the room handed over: its list, from the playing track, [ms] into it, and its repeat. */
    data class Taken(val list: PhoneList, val ms: Long, val repeat: Int)

    /** [TAKE]'s answer: null when the room gave nothing (not playing, or a track the phone can't play). */
    fun taken(j: JSONObject): Taken? {
        if (j.optBoolean("none", false)) return null
        val list = PhoneList.parse(j).copy(shuffle = false)   // in Lyrion's play order, shuffled already if it was
        if (list.items.isEmpty()) return null
        return Taken(list, j.optLong("ms", 0).coerceAtLeast(0), j.optInt("repeat", 0).takeIf { it in 0..2 } ?: 0)
    }
}
