package com.musicd.mallard.client

/**
 * Lyrion's own sign-in (item 70, Step 7): Mallard in Lyrion is behind Lyrion's password when Lyrion has one (Settings →
 * Security, HTTP Basic), the plugin's pages included. The app sets it from what the person typed (Store); every request
 * to Mallard's own address carries it — never one to another host (a service's cover on the web).
 */
object ServerLogin {
    /** The Authorization header, or null when Lyrion asks for none. */
    @Volatile var authorization: String? = null
    /** The username and password, for what can't take a header (a web page's own sign-in prompt). */
    @Volatile var user: String? = null
        private set
    @Volatile var password: String? = null
        private set

    /** HTTP Basic for [user] and [password] (UTF-8, as Lyrion's own pages send it). */
    fun basic(user: String, password: String): String =
        "Basic " + java.util.Base64.getEncoder().encodeToString("$user:$password".toByteArray(Charsets.UTF_8))

    /** Set from what was typed; an empty username is none (Lyrion without a password). */
    fun set(user: String?, password: String?) {
        val u = user?.trim().orEmpty()
        this.user = u.ifEmpty { null }
        this.password = if (u.isEmpty()) null else password.orEmpty()
        authorization = if (u.isEmpty()) null else basic(u, password.orEmpty())
    }

    /** The header for [url], when it is Mallard's own ([base]); null for any other address. */
    fun headerFor(url: String, base: String): String? = authorization?.takeIf { url == base || url.startsWith("$base/") }
}
