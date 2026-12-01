package com.musicd.mallard.client

import org.json.JSONObject

/**
 * Settings → System's update row and Home's notice, in words that fit what answers (/api/update/status): the Mallard
 * SERVER (Docker), or Mallard IN LYRION (`via` "lyrion"), whose update is Lyrion's own plugin update — downloaded, then
 * Lyrion restarts to finish (the plugin's ApiUpdate.pm). The web app says the same (public/update-words.js; owner, 1 Dec:
 * the server's update button is repurposed to update the plugin). Change one, change both.
 */
object UpdateWords {
    fun lyrion(j: JSONObject?): Boolean = j?.optString("via") == "lyrion"

    /** The row's name. */
    fun title(j: JSONObject?): String = if (lyrion(j)) "Mallard in Lyrion" else "Server"

    /** The line under it: the version, and whether a newer one is on offer (or why not). */
    fun note(j: JSONObject?): String {
        val current = j?.optString("current").orEmpty().takeIf { it.isNotEmpty() && !j!!.isNull("current") } ?: return "…"
        val name = SettingsLists.version(j) ?: return "…"
        if (j!!.optString("channel") == "dev") return "$name · a test build"
        val error = j.optString("error").takeIf { it.isNotEmpty() && !j.isNull("error") }
        if (error != null) return "$name · $error"
        return name + if (available(j)) " · v${j.optString("latest")} is available" else " · up to date"
    }

    fun available(j: JSONObject?): Boolean = j?.optBoolean("available") == true && j.optBoolean("isDowngrade") != true && j.optString("latest").isNotEmpty()

    /** Said once the update has been asked for. */
    fun applying(j: JSONObject?): String =
        if (lyrion(j)) "Updating — Lyrion downloads it and restarts by itself to finish" else "Updating — the server restarts by itself in a minute"

    /** Home's notice for version [v]: its headline and the line under it. */
    fun offer(j: JSONObject?, v: String): Pair<String, String> =
        if (lyrion(j)) "Mallard in Lyrion $v is available" to "Update it from Settings → System: Lyrion fetches it and restarts."
        else "Mallard server $v is available" to "Update the server from Settings → System."
}
