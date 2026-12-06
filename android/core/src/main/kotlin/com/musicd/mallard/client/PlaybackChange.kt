package com.musicd.mallard.client

/*
 * A request that changes what a room plays (an album started, a track skipped, the queue moved), so the screens showing
 * that room ask again AT ONCE rather than at the poll's next turn — which is 6 s away when the room had been stopped or
 * paused (the owner: "when I select an album to play, I hear it playing before the UI shows it"; the log showed the
 * mini player's cover 5 s after the play). Every play path goes through ServerClient.post, so it is told here once,
 * rather than at each of the dozen buttons that start music (only three of them used to ask again). The web app's
 * public/play-watch.js holds the same list: change one, change both.
 */
object PlaybackChange {
    /** Told, on the request's own thread, after each such request the server accepted. */
    @Volatile var listener: (() -> Unit)? = null

    /** The requests that change what plays, by path (the query left off). Volume and mute are not: their sliders keep their own. */
    private val EXACT = setOf(
        "/api/play", "/api/control", "/api/seek", "/api/radio", "/api/transfer-zone", "/api/pause-all",
        "/api/qobuz/play", "/api/smart-picks/play", "/api/apps/act", "/api/playlist/play", "/api/playlist/play-track",
        "/api/queue/remove", "/api/queue/move", "/api/queue/clear", "/api/queue/again", "/api/tags/play",
    )
    /** A room's shuffle and repeat, and its power (off stops it). */
    private val PLAYER = Regex("^/api/lms/player/[^/]+/(mode|power)$")

    /** Whether a POST to [path] changes what a room plays: /api/play and every /api/play-… (track, tracks, multi, from-here, unheard). */
    fun changes(path: String): Boolean {
        val p = path.substringBefore('?')
        return p in EXACT || p.startsWith("/api/play-") || PLAYER.matches(p)
    }

    /** After a POST to [path] the server accepted: the listener told when it changed what plays. */
    internal fun after(path: String) { if (changes(path)) listener?.invoke() }
}
