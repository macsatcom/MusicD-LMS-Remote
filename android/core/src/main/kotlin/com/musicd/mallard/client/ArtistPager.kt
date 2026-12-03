package com.musicd.mallard.client

/**
 * The Artists wall's paging (item 169). Each order or find is a new GENERATION ([restart]); a page is asked only when
 * none of this generation is being asked ([next]), and an answer counts only for the generation that asked it ([got]).
 * Owner, 3 Dec: every other Sort tap showed nothing. The wall cleared itself for the new order and, in clearing, cancelled
 * the new order's first ask, whose "being asked" was never let go; so the next ask never went, until the list was already
 * empty (the order after it). A generation's ask is let go when it ends whichever way ([done]), and a new generation
 * never waits on an older one's.
 */
class ArtistPager {
    /** One ask: its generation and the offset it reads from. */
    data class Ask(val gen: Int, val offset: Int)

    private var gen = 0
    private var asking = -1

    /** How many are shown, and how many there are once a page has said (null before). */
    var size = 0
        private set
    var total: Int? = null
        private set

    /** How many the heading and the ⋯ say: the last answer's, KEPT through a new order until it answers (owner, 3 Dec:
     * with none, the ⋯ went and the Sort pill jumped to the right on every tap). Null only before any answer. */
    var shown: Int? = null
        private set

    /** A new order or find: the wall starts again from its top; an older ask still out no longer counts. */
    fun restart() { gen++; asking = -1; size = 0; total = null }

    /** The page to ask now, or null: not [near] the end, one already being asked, or all read. */
    fun next(near: Boolean): Ask? {
        val t = total
        if (!near || asking == gen || (t != null && !ArtistsWall.more(size, t))) return null
        asking = gen
        return Ask(gen, size)
    }

    /** [a]'s answer: [count] more of [total]. False when it is an older generation's, which is dropped. */
    fun got(a: Ask, count: Int, total: Int): Boolean {
        if (a.gen != gen || a.offset != size) return false
        size += count; this.total = total; shown = total
        return true
    }

    /** [a] ended (answered, failed or cancelled): its generation may ask again. */
    fun done(a: Ask) { if (a.gen == gen && asking == gen) asking = -1 }
}
