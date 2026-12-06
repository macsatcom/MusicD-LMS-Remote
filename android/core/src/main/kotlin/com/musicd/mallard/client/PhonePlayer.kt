package com.musicd.mallard.client

import org.json.JSONObject
import java.net.URLEncoder

/*
 * This phone as an LMS player of its own (the server's lib/phoneplayers.js + lib/relayplayer.js), as Mandarin's phone
 * zone: the phone says hello, the server runs its player, LMS streams each track to it as the file's own bytes, and the
 * phone plays them ONE ITEM PER TRACK (PhoneRelay), reporting back. Each track is the file itself — bit-perfect, at home
 * always — or, away from home with Opus chosen (the default, as Mandarin's), its Opus at 256, 128 or 96 kbps (item 177),
 * made by the server per track and played at 24-bit/48 kHz. Its volume is the phone's own (ThisPhone); LMS's ReplayGain is applied on the phone.
 */
data class PhoneHello(val playerId: String, val name: String, val away: Boolean) {
    companion object { fun parse(j: JSONObject) = PhoneHello(j.optString("player_id"), j.optString("name"), j.optBoolean("away")) }
}

object PhoneStream {
    /** How this phone's tracks come away from home (Settings → Audio Devices → This phone): its value and its words. */
    // Each value is also the form the phone reports (Now playing says its bitrate) and the cache's name for it (CachePlan.key).
    val QUALITIES = listOf("opus" to "Opus 256 kbps · 24-bit/48 kHz", "opus128" to "Opus 128 kbps · 24-bit/48 kHz",
        "opus96" to "Opus 96 kbps · 24-bit/48 kHz", "exact" to "Bit-perfect (untouched)")
    const val DEFAULT = "opus"
    const val NOTE = "Away from home, each track comes as Opus — 256 kbps, or 128 or 96 kbps to use less data — made from the file by " +
        "Mallard in Lyrion and played at 24-bit/48 kHz, or bit-perfect: the file itself, untouched, at its own rate " +
        "and depth (for a USB DAC with USB direct on). At home it is always bit-perfect. Lyrion's volume levelling is applied on the " +
        "phone, and the volume is the phone's own: Lyrion has this player fixed at 100%."
    /** The setting as kept: one of [QUALITIES] — an older "flac" (no longer offered) is Opus 256. */
    fun quality(v: String?): String = if (QUALITIES.any { it.first == v }) v!! else DEFAULT
    /**
     * The form a track queued now comes in: its Opus ("opus" 256 kbps, "opus128", "opus96") away from home with Opus chosen
     * (Mandarin's rule; at home always the file), or null for the file itself.
     */
    fun opus(away: Boolean, q: String?): String? = quality(q).takeIf { away && it != "exact" }
    /** An Opus form's bitrate as the server is asked for it: 256 needs nothing (a bare q=opus, as every download asks). */
    private fun kbps(form: String): String = form.removePrefix("opus").let { if (it == "128" || it == "96") "&kbps=$it" else "" }
    /** The request's form: nothing for the file, `&q=opus[&kbps=128|96]` for its Opus. */
    fun query(form: String?): String = if (form == null) "" else "&q=opus" + kbps(form)
    /** The form a [query] names, back: the [QUALITIES] value. */
    private fun formOf(q: String, k: String): String? = if (q.isEmpty()) null else if (k.isEmpty()) "opus" else "opus$k"

    /**
     * What [count] tracks cost on mobile data in quality [q], for the cache's note: about 9 MB a track at 256 kbps (a track of
     * about four and a half minutes), in step with the bitrate; nothing said for bit-perfect, which is the file's own size.
     */
    fun mobileWords(count: Int, q: String): String {
        val f = quality(q).takeIf { it != "exact" } ?: return "Bit-perfect, each track is the size of its file."
        val kbps = f.removePrefix("opus").toIntOrNull() ?: 256
        return "On mobile data $count tracks is about ${Math.round(count * 9.0 * kbps / 256)} MB as Opus $kbps."
    }

    /** The player's commands for [playerId] (Server-Sent Events). */
    fun eventsPath(playerId: String): String = "/api/phone/events?player_id=" + enc(playerId)
    /** A track's id as the server names it: a file's LMS id, or a streaming service's track (`qobuz-<n>`/`tidal-<n>`, bug-list item 59). */
    const val TRACK_ID = "\\d+|(?:qobuz|tidal)-\\d+"
    /** A track by its id (lib/phonefiles.js): the file itself, or ([opus]) its Opus — the address the phone's cache keeps it under. */
    fun filePath(trackId: String, opus: String?): String = "/api/phone/file?id=" + enc(trackId) + query(opus)
    /** As above, the Opus a download takes: 256 kbps (item 172; never the away bitrate). */
    fun filePath(trackId: String, opus: Boolean): String = filePath(trackId, if (opus) "opus" else null)
    /** The cache's name for a [filePath] address (CachePlan.key), or null for any other. */
    fun cacheKey(path: String): String? =
        Regex("/api/phone/file\\?id=($TRACK_ID)(?:(&q=opus)(?:&kbps=(128|96))?)?$").find(path)
            ?.let { CachePlan.key(it.groupValues[1], formOf(it.groupValues[2], it.groupValues[3])) }

    /** One track: the file itself, or its Opus ([opus], a [QUALITIES] form). */
    fun trackPath(playerId: String, seq: Int, opus: String? = null): String =
        "/api/phone/track?player_id=" + enc(playerId) + "&seq=" + seq + query(opus)
    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")
}

/**
 * A command from the server's relay player (its event channel), as the phone acts on it:
 *   add     a track to play: [seq], its type; [fresh] the first of a new start (what was queued goes), [play] start at once,
 *           [gainDb] LMS's ReplayGain for it (null: none), applied on the phone as Mandarin's phone does;
 *           [trackId] its LMS id when it is the library's own and starts at its beginning (null otherwise): then the
 *           phone plays it by id, from its cache when it has it (PhoneStream.filePath)
 *   drop    the queued track [seq] let go (the playlist changed)
 *   stop / pause / resume
 *   say     words for the phone to show ([text]): the server's recovery when Lyrion sends no audio (lib/relayrecover.js)
 * (No volume: LMS has this player fixed at 100%, and its volume is the phone's own — ThisPhone.)
 */
data class RelayCommand(val cmd: String, val seq: Int = 0, val mime: String = "", val fresh: Boolean = false, val play: Boolean = false,
                        val gainDb: Double? = null, val trackId: String? = null, val text: String = "",
                        /** Where in the track Lyrion starts it (a seek, or its resume-by-restart); 0 from the start. */
                        val startMs: Long = 0,
                        /** The plugin holds it whole now in the phone's form (a start part-way can seek in it). */
                        val ready: Boolean = false,
                        /** Sent by Mallard in Lyrion (its adds carry `ready`); the Docker server's never do. */
                        val plugin: Boolean = false,
                        /** A "volume" from another device (item 260): the level to set (0–100), or null for [delta]/[mute] alone. */
                        val level: Int? = null, val delta: Int = 0, val mute: Boolean? = null) {
    /**
     * How the phone plays it (owner, 1 Dec: "it's the plugin doing all of it"): BY ITS ID from Mallard — from the phone's
     * cache when it holds it ([held]), else from the plugin as it is made — whenever it has an id; a start part-way only
     * where there is a whole file to seek in (held, or [ready]) and only as a fresh start. Otherwise the player's bytes
     * (no id: a radio stream; or a part-way start into a track still being made). The Docker server's adds keep its own
     * rule — by id only when held (its file route, LMS's download, once stalled with nothing playing).
     */
    fun byId(held: Boolean): String? = trackId?.takeIf {
        if (!plugin) held && startMs <= 0 else startMs <= 0 || (fresh && (held || ready))
    }

    companion object {
        /** A `data:` line's JSON, or null for anything that isn't a command the phone knows. */
        fun parse(json: String): RelayCommand? {
            val j = runCatching { JSONObject(json) }.getOrNull() ?: return null
            val cmd = j.optString("cmd")
            if (cmd !in setOf("add", "drop", "stop", "pause", "resume", "say", "volume")) return null
            if (cmd == "volume") return volume(j)
            if ((cmd == "add" || cmd == "drop") && j.optInt("seq", 0) <= 0) return null
            if (cmd == "say") return j.optString("text").trim().takeIf { it.isNotEmpty() }?.let { RelayCommand("say", text = it) }
            return RelayCommand(cmd, j.optInt("seq", 0), j.optString("mime"), j.optBoolean("fresh"), j.optBoolean("play"),
                if (!j.has("gain_db") || j.isNull("gain_db")) null else j.optDouble("gain_db"),
                j.optString("track_id").takeIf { !j.isNull("track_id") && it.matches(Regex(PhoneStream.TRACK_ID)) },
                startMs = j.optLong("start_ms", 0).coerceAtLeast(0), ready = j.optBoolean("ready", false), plugin = j.has("ready"))
        }

        /**
         * This phone's volume set from another device (owner, 6 Dec, item 260: the Nothing Phone's slider didn't move the FiiO
         * R7's): `value` 0–100, or `relative` steps, and/or `mute`. Null when it says none of them.
         */
        private fun volume(j: JSONObject): RelayCommand? {
            val level = if (j.has("value") && !j.isNull("value")) j.optDouble("value", Double.NaN).takeIf { !it.isNaN() }?.let { Math.round(it).toInt().coerceIn(0, 100) } else null
            val delta = if (j.has("relative") && !j.isNull("relative")) Math.round(j.optDouble("relative", 0.0)).toInt() else 0
            val mute = if (j.has("mute") && !j.isNull("mute")) j.optBoolean("mute") else null
            if (level == null && delta == 0 && mute == null) return null
            return RelayCommand("volume", level = level, delta = delta, mute = mute)
        }

    }
}

/** Hello: this phone's player, started if it isn't; [maxRate] the highest rate it (its USB DAC) takes. */
fun ServerClient.phoneHello(deviceId: String, name: String, maxRate: Int = 192000): PhoneHello =
    PhoneHello.parse(post("/api/phone/hello", JSONObject().put("device_id", deviceId).put("name", name).put("max_rate", maxRate), 30_000))

/** Home again: its player stopped. */
fun ServerClient.phoneBye(playerId: String) { post("/api/phone/bye", JSONObject().put("player_id", playerId), 15_000) }

/**
 * What the phone plays, for the relay: [ev] started / pos / drained / failed, of track [seq], [ms] into it. [volume]: the
 * phone's own level (item 260, for the other devices' sliders) — null when it can't be changed (a fixed DAC), absent unknown.
 */
fun ServerClient.phoneReport(playerId: String, ev: String, seq: Int, ms: Long, playing: Boolean, form: String? = null, volume: PhoneLevel? = null) {
    // [form]: what a started track plays as — "opus", "opus128", "opus96" or "orig" (the file) — for Now playing's quality line.
    post("/api/phone/report", reportBody(playerId, ev, seq, ms, playing, form, volume), 10_000)
}

/** The phone's own volume as it reports it: [level] 0–100, null when fixed; [muted]. */
data class PhoneLevel(val level: Int?, val muted: Boolean)

/** /api/phone/report's body (PhonePlayerTest). */
fun reportBody(playerId: String, ev: String, seq: Int, ms: Long, playing: Boolean, form: String? = null, volume: PhoneLevel? = null): JSONObject =
    JSONObject().put("player_id", playerId).put("ev", ev).put("seq", seq).put("ms", ms).put("playing", playing).apply {
        if (form != null) put("form", form)
        if (volume != null) { put("volume", volume.level ?: JSONObject.NULL); put("muted", volume.muted) }
    }

/** What this phone's player saw (an error, a fallback), for the server's log, where the owner can read it. */
fun ServerClient.phoneNote(playerId: String, text: String) {
    post("/api/phone/report", JSONObject().put("player_id", playerId).put("ev", "note").put("text", text.take(400)), 10_000)
}

/**
 * The next [count] tracks of this phone's queue after the one playing, by LMS id (for its cache ahead). [opus]: the Opus form
 * the phone keeps them in (null: the file) — Mallard in Lyrion keeps that many READY in that form from then on (item 70, Step 78).
 */
fun ServerClient.phoneAhead(playerId: String, count: Int, opus: String? = null): List<String> {
    val a = getJson(aheadPath(playerId, count, opus), 15_000).optJSONArray("tracks")
        ?: return emptyList()
    return (0 until a.length()).mapNotNull { a.optJSONObject(it)?.optString("id")?.takeIf { id -> id.isNotEmpty() } }
}

/** A track of the queue ahead, with what Now playing says of it while the phone plays it on its own (item 107). */
data class AheadTrack(val id: String, val title: String = "", val artist: String = "", val album: String = "")

/** As [phoneAhead], each track with its names where the server gives them (Mallard in Lyrion 1.5.33 on). */
fun ServerClient.phoneAheadTracks(playerId: String, count: Int, opus: String? = null): List<AheadTrack> {
    val a = getJson(aheadPath(playerId, count, opus), 15_000).optJSONArray("tracks") ?: return emptyList()
    return (0 until a.length()).mapNotNull { i ->
        val o = a.optJSONObject(i) ?: return@mapNotNull null
        val id = o.optString("id").takeIf { it.isNotEmpty() } ?: return@mapNotNull null
        AheadTrack(id, o.optString("title"), o.optString("artist"), o.optString("album"))
    }
}

/**
 * Where the phone is after playing on from its cache while Lyrion couldn't be reached (owner, 2 Dec, item 107): track
 * [trackId], [ms] into it, playing or not. Lyrion goes there (POST /api/phone/at): the phone's place wins.
 */
fun ServerClient.phoneAt(playerId: String, trackId: String, ms: Long, playing: Boolean) {
    post("/api/phone/at", JSONObject().put("player_id", playerId).put("track_id", trackId).put("ms", ms).put("playing", playing), 15_000)
}

/** The ahead request: the player, how many, and the form when it is Opus. */
fun aheadPath(playerId: String, count: Int, opus: String?): String =
    "/api/phone/ahead?player_id=" + java.net.URLEncoder.encode(playerId, "UTF-8") + "&count=" + count + PhoneStream.query(opus)
