package com.musicd.mallard.client

import java.io.IOException

/**
 * Offline mode (owner, 4 Dec, item 174): the side menu's switch, or the server lost for 30 s. While offline every request
 * to the server stops before it goes ([gate]), so the screens fall back on what the phone holds at once, and the only
 * thing that goes out is the look for the server again, every 30 s ([probe]) — none at all while the switch is on.
 * [HttpTransport] tells [heard] of every request to the server: answered (any answer), or not reached.
 */
object Offline {
    /** A request the gate stopped: screens say "Offline" for it ([Failure.said]). */
    class Refused : IOException(Failure.OFFLINE)

    /** Requests to the server stopped before they go. */
    @Volatile var gate = false

    /** Told of each request to the server: true when it answered, false when it couldn't be reached. Not of the looks. */
    @Volatile var heard: ((Boolean) -> Unit)? = null

    /**
     * The way to the server stopped on purpose: away, the phone's Tailscale ended by itself (idle, or its CPU guard) with
     * the app off screen. A request that misses then is not the server lost — the way is started again ([wake]).
     */
    @Volatile var resting: () -> Boolean = { false }
    /** Told of a request that missed while [resting]: start the way again. */
    @Volatile var wake: (() -> Unit)? = null

    private val probing = ThreadLocal<Boolean>()

    /** [block] run past the [gate]: the look that finds the server again. */
    fun <T> probe(block: () -> T): T {
        probing.set(true)
        try { return block() } finally { probing.remove() }
    }

    /** A request to the server through the gate, its answer told to [heard]. */
    internal fun <T> request(block: () -> T): T {
        val look = probing.get() == true
        if (gate && !look) throw Refused()
        val tell = if (look) null else heard
        try {
            return block().also { tell?.invoke(true) }
        } catch (e: ServerClient.ServerException) {
            tell?.invoke(e.status >= 400)   // a 200 that isn't JSON is a captive portal, not the server
            throw e
        } catch (e: IOException) {
            // The way resting (the phone's Tailscale stopped itself): started again, and not the server lost.
            if (!look && resting()) wake?.invoke() else tell?.invoke(false)
            throw e
        }
    }
}

/**
 * When the app is offline (item 174), from what the requests found and the side menu's switch; pure, so it is tested
 * without a phone. Lost for [LOST_MS] (a look at the end of it missed too) it is offline, the switch untouched; then the
 * server is looked for every [LOOK_MS], and still lost [SWITCH_MS] after going offline the switch is turned on, which
 * ends the looking. Any answer brings it back, unless the switch is on: only switching it off does that.
 */
class OfflineRules {
    enum class Mode { ONLINE, LOST, OFFLINE, SWITCHED }

    var mode = Mode.ONLINE
        private set
    private var lostAt = 0L
    private var offAt = 0L
    private var lookedAt = 0L

    /** Offline: by the switch, or lost long enough. */
    val offline: Boolean get() = mode == Mode.OFFLINE || mode == Mode.SWITCHED

    /** The side menu's switch turned [on] or off. Off, the app is online again until a request misses. */
    fun switched(on: Boolean) { mode = if (on) Mode.SWITCHED else Mode.ONLINE }

    /** A request to the server [answered] or not, at [now]. */
    fun heard(answered: Boolean, now: Long) {
        if (mode == Mode.SWITCHED) return
        if (answered) mode = Mode.ONLINE
        else if (mode == Mode.ONLINE) { mode = Mode.LOST; lostAt = now }
    }

    /** When the server is next looked for, or null for no look. */
    fun due(): Long? = when (mode) {
        Mode.LOST -> lostAt + LOST_MS
        Mode.OFFLINE -> lookedAt + LOOK_MS
        else -> null
    }

    /** A look at [now] found the server or not. True when the switch is to be turned on (lost too long). */
    fun looked(answered: Boolean, now: Long): Boolean {
        if (mode == Mode.SWITCHED || mode == Mode.ONLINE) return false
        if (answered) { mode = Mode.ONLINE; return false }
        lookedAt = now
        if (mode == Mode.LOST) {
            if (now - lostAt >= LOST_MS) { mode = Mode.OFFLINE; offAt = now }
            return false
        }
        if (now - offAt < SWITCH_MS) return false
        mode = Mode.SWITCHED
        return true
    }

    companion object {
        const val LOST_MS = 30_000L
        const val LOOK_MS = 30_000L
        const val SWITCH_MS = 180_000L
    }
}
