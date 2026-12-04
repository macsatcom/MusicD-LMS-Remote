package com.musicd.mallard.client

import org.json.JSONObject

/**
 * Home's toasts (owner, 1 Dec, items 12 and 13). Lyrion's plugin updates — Mallard's own among them — offered with
 * Install (every update downloaded, then Lyrion restarted: /api/lms/plugin-updates/apply), Review (the Plugins page, to
 * see what is in each first; item 181) and Not Now; a newer
 * Mallard app with Update Now and Not Now. Not Now hides a toast on this device for 24 hours, then it comes back; the
 * Plugins page's Restart LMS and Settings → System's update stay as they are. public/plugin-toast.js says the SAME words
 * (lib/plugintoast.test.js and HomeToastsTest run one table): change one, change both.
 */
data class PluginUpdates(val updates: List<Pair<String, String>>, val restart: Boolean) {
    /** Whether there is anything to say. */
    val shows: Boolean get() = updates.isNotEmpty() || restart

    // What Lyrion OFFERS is only on offer: many keep Lyrion's automatic plugin updates off to see what is in an update
    // first (an LMS developer, 4 Dec), so nothing here says an update is downloaded or ready unless it is (item 181).
    val head: String get() = if (updates.isNotEmpty()) "Plugin updates available" else "Lyrion needs a restart"

    val line: String get() {
        if (updates.isEmpty()) return "Plugin changes are downloaded: restart Lyrion to use them."
        val names = updates.map { (title, v) -> if (v.isEmpty()) title else "$title $v" }
        val list = if (names.size == 1) names[0] else names.dropLast(1).joinToString(", ") + " and " + names.last()
        val one = names.size == 1
        return "$list " + (if (one) "is" else "are") + " available. Install downloads " + (if (one) "it" else "them") + " and restarts Lyrion."
    }

    /** The main button: Install while updates are on offer (each downloaded, then Lyrion restarted), else Restart LMS. */
    val button: String get() = if (updates.isNotEmpty()) "Install" else "Restart LMS"

    companion object {
        /** /api/lms/plugin-updates' answer; null when there is none (a Mallard server, not Lyrion). */
        fun parse(j: JSONObject?): PluginUpdates? {
            if (j == null || !j.has("updates")) return null
            val a = j.optJSONArray("updates")
            val list = (0 until (a?.length() ?: 0)).mapNotNull { a?.optJSONObject(it) }.map { it.optString("title", it.optString("name", "")) to it.optString("version", "") }
            return PluginUpdates(list, j.optBoolean("restart", false))
        }
    }
}

/** Not Now: a toast hidden for 24 hours on this device. */
object Snooze {
    const val FOR_MS = 24L * 60 * 60 * 1000
    fun until(now: Long): Long = now + FOR_MS
    fun shows(now: Long, until: Long): Boolean = now >= until
}
