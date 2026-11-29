package com.musicd.mallard.client

/**
 * The album's page in three columns (the owner, 2026-11-29: the Shelf's album view, "for all tablet album views"; and
 * "fold phones … once opened they should have the 3 column view like the shelf"): when the app lays it out so, and how
 * wide each column is — the numbers the web page's album-page.css and the Shelf's shelf-open.css use, so the two apps
 * draw the same page. lib/albumpage.test.js holds the same cases as AlbumWordsTest.
 */
object AlbumWords {
    /**
     * Three columns: a screen [widthDp] by [heightDp] at least 700 wide and 600 high, and at least nine tenths as wide as
     * it is high — a tablet held sideways, a fold opened (nearly square, a little taller than wide), a desktop. A phone
     * either way round, and a tablet upright, keep the one column. The web's: `(min-aspect-ratio: 9/10) and
     * (min-width: 700px) and (min-height: 600px)`.
     */
    fun wide(widthDp: Int, heightDp: Int): Boolean = widthDp >= 700 && heightDp >= 600 && widthDp * 10 >= heightDp * 9

    /** The three columns' measures on a screen [widthDp] wide: the left (the cover's), the right (the tracks'), the gap and the edge. */
    data class Columns(val left: Int, val right: Int, val gap: Int, val edge: Int) {
        /** What the middle column (About) has left of [widthDp]. */
        fun middle(widthDp: Int): Int = widthDp - 2 * edge - 2 * gap - left - right
    }

    /**
     * As the CSS's clamp(220px, 25vw, 420px), clamp(260px, 32vw, 560px) and clamp(20px, 2.6vw, 48px), 24 at each edge.
     */
    fun columns(widthDp: Int): Columns = Columns(
        left = (widthDp * 25 / 100).coerceIn(220, 420),
        right = (widthDp * 32 / 100).coerceIn(260, 560),
        gap = (widthDp * 26 / 1000).coerceIn(20, 48),
        edge = 24,
    )
}
