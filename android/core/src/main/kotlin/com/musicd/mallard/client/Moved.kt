package com.musicd.mallard.client

import org.json.JSONObject

/**
 * THE MOVE to Lyrion (bug-list item 70, Step 80; owner, 1 Dec: "when they update the app it will automatically change
 * the port … when a user updates it has to be seamless"). A server that has moved everything into Mallard's plugin in
 * Lyrion retires: its /api/status says `retired` and `moved_to` (Lyrion's address, as the server reached it), its
 * /api/moved the removal steps. Mallard follows by itself: it swaps its saved address for Lyrion's — or, when the address
 * the server knew isn't one a phone can use, finds Lyrion on the Wi-Fi — and shows the removal steps once.
 */
object Moved {
    /** Where to go from a retired server's [health]: Lyrion's address, when a phone can use it; null otherwise. */
    fun target(health: Health): ServerAddress? {
        if (!health.retired) return null
        val a = ServerAddress.fromUrl(health.movedTo ?: return null) ?: return null
        return if (usable(a.host)) a else null
    }

    /**
     * Whether [host] is one a phone can reach: not this phone itself, not Docker's own names, and a name with a dot or an
     * address (a bare name like "lms" is a Docker service the server could reach and the phone can't).
     */
    fun usable(host: String): Boolean {
        val h = host.trim().lowercase().removePrefix("[").removeSuffix("]")
        if (h.isEmpty() || h == "localhost" || h == "::1" || h == "0.0.0.0" || h.startsWith("127.")) return false
        if (h.endsWith(".docker.internal") || h.endsWith(".localhost")) return false
        if (h.startsWith("172.17.")) return false   // Docker's own bridge: the server's side of it
        return h.contains('.') || h.contains(':')
    }

    /** A retired server's removal: the command, and the steps in words. */
    data class Removal(val command: String, val steps: List<String>)

    fun removal(j: JSONObject): Removal? {
        val r = j.optJSONObject("remove") ?: return null
        val cmd = r.optString("command").ifEmpty { return null }
        val steps = r.optJSONArray("steps")?.let { a -> (0 until a.length()).map { a.optString(it) }.filter { it.isNotEmpty() } } ?: emptyList()
        return Removal(cmd, steps)
    }

    /**
     * Whether the server can move now: [plugin] the Mallard plugin version Lyrion runs (null: none), [ready] new enough,
     * [repo] the repository to add to Lyrion when it isn't, [auto] a release build moving by itself, and how the last
     * attempt ended ([lastOk], [lastError]).
     */
    data class Status(val plugin: String?, val min: String, val ready: Boolean, val repo: String, val auto: Boolean,
                      val lastOk: Boolean?, val lastError: String?)

    fun status(j: JSONObject): Status {
        val last = j.optJSONObject("last")
        // repo is null from a :dev server that can't name its own address: Android's org.json reads that as the TEXT
        // "null" (the JVM's as the fallback, so no core test sees it) — hence isNull, as for plugin
        return Status(
            plugin = if (!j.has("plugin") || j.isNull("plugin")) null else j.optString("plugin").ifEmpty { null },
            min = j.optString("min", ""), ready = j.optBoolean("ready", false), repo = if (j.isNull("repo")) "" else j.optString("repo", ""),
            auto = j.optBoolean("auto", false),
            lastOk = last?.let { if (it.has("ok")) it.optBoolean("ok") else null },
            lastError = last?.let { if (it.isNull("error")) null else it.optString("error").ifEmpty { null } })
    }

    /** What the move section says, in the owner's plain words, for both apps' Settings → System. */
    fun words(s: Status): String = when {
        s.ready && s.auto -> "Lyrion runs Mallard ${s.plugin}. Mallard moves into Lyrion by itself shortly: your settings, favourites, playlists, covers and away-from-home come with it."
        s.ready -> "Lyrion runs Mallard ${s.plugin}. Move now to bring your settings, favourites, playlists, covers and away-from-home into Lyrion; this server then retires."
        s.plugin != null -> "Lyrion runs Mallard ${s.plugin}; ${s.min} or newer is needed. Update it in Lyrion's Plugins, then come back."
        else -> "First add Mallard to Lyrion: add its repository, install Mallard from Lyrion's Plugins, and restart Lyrion. Then the move can start."
    }
}
