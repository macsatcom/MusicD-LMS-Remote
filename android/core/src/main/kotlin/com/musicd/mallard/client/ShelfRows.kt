package com.musicd.mallard.client

/**
 * The Shelf as rows on a phone held upright (bug-list item 250, the owner: "on a phone sized portrait screen only … the
 * shelf albums to be horizontal so you swipe up and down … This is only for normal phones (not flip)"). Each album is a
 * spine lying down: a small cover at the left, the artist over the album, the genre a little right of centre on two
 * lines, the quality over the year at the right. The web page's public/shelf-rows.js holds the same rules
 * (lib/shelfrows.test.js runs it on ShelfRowsTest's table).
 */
object ShelfRows {
    /** Narrower than this (dp, CSS px) is a phone; a fold opened or a tablet is wider. */
    const val PHONE = 600

    /**
     * A normal phone held upright: narrower than [PHONE] and at least half again as tall as wide — so not a phone on its
     * side, not an opened fold (near square, and wider) and not a flip phone's outer screen (near square).
     */
    fun on(widthDp: Int, heightDp: Int): Boolean = widthDp in 1 until PHONE && heightDp * 2 >= widthDp * 3

    /** The genre on two lines, as the owner's "Alternative & Indie": its first word over the rest; one word, one line. */
    fun genreLines(genre: String): List<String> {
        val g = genre.trim()
        if (g.isEmpty()) return emptyList()
        val i = g.indexOfFirst { it.isWhitespace() }
        return if (i < 0) listOf(g) else listOf(g.substring(0, i), g.substring(i).trim())
    }
}
