package com.musicd.mallard.client

/**
 * AN ALBUM'S DISCS (owner, 2 Dec, item 91: "like versions, multi disc albums need a disc tab … Disc 1, Disc 2"): the album
 * page's Discs tab, shown only when its tracks span more than one disc; each disc's tracks drawn as Tracks draws them,
 * numbered from 1. A track whose disc isn't said is on the one before it (or disc 1) — ShelfPlaying.rows' rule. A merged
 * set's disc is its part's place (the server's albumDetail). public/album-discs.js holds the same rules (AlbumDiscsTest
 * and lib/albumdiscs.test.js run one table).
 */
object AlbumDiscs {
    /** Each track's disc ([discs]: as the server sends them, 0 where not said). */
    fun of(discs: List<Int>): List<Int> {
        var last = 1
        return discs.mapIndexed { i, d -> (if (d >= 1) d else if (i == 0) 1 else last).also { last = it } }
    }

    /** The album's discs in the order they come, when there are two or more; else none (no Discs tab). */
    fun list(discs: List<Int>): List<Int> = of(discs).distinct().takeIf { it.size > 1 } ?: emptyList()

    /** The places (in the whole list) of disc [d]'s tracks. */
    fun tracks(discs: List<Int>, d: Int): List<Int> = of(discs).withIndex().filter { it.value == d }.map { it.index }
}
