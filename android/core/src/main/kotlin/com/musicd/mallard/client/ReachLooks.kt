package com.musicd.mallard.client

/**
 * What a look at the server means for the out-of-reach banner (bug list item 238; the app's ServerReach).
 *
 * A look runs on a thread of its own and answers later; a newer look (back on screen, the network changed, Try again)
 * never took back one already out. That old look, answering after the newer began — often a miss from the network just
 * left — counted toward the two misses in a row that raise the banner, and set what the banner says over the newer
 * look's answer. Now each look has its turn ([begin]) and only the newest one's answer counts ([answered]).
 * Used from the one (main) thread.
 */
class ReachLooks {
    enum class Verdict {
        /** A look begun before the newest: its answer means nothing. */
        STALE,
        /** A miss not yet said (Mandarin's "two missed in a row", or the way home/away changing): look again soon. */
        AGAIN,
        /** The server answered: what it said is what the banner says. */
        ANSWERED,
        /** Two misses in a row with nothing changing the way: out of reach. */
        DOWN
    }

    private var turn = 0
    private var misses = 0

    /** A look begins: its turn. */
    fun begin(): Int = ++turn

    /** The answer of the look of turn [t]: [ok] when the server answered; [busy] while the way home/away is changing. */
    fun answered(t: Int, ok: Boolean, busy: Boolean): Verdict {
        if (t != turn) return Verdict.STALE
        if (ok) { misses = 0; return Verdict.ANSWERED }
        return if (++misses < 2 || busy) Verdict.AGAIN else Verdict.DOWN
    }
}
