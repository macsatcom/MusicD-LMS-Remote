package com.musicd.mallard.client

import kotlin.math.roundToInt

/**
 * The Shelf as rows on a phone held upright (bug-list item 250, the owner: "on a phone sized portrait screen only … the
 * shelf albums to be horizontal so you swipe up and down"). Where the rows are, and where the list stands while the shelf
 * moves under it (a spin): the web's public/shelf-rows.js is the same, run by lib/shelfrows.test.js on ShelfRowsTest.
 */
object ShelfRows {
    /** Narrower than this (dp, CSS px) is a phone's width. */
    const val PHONE = 600

    /** A normal phone held upright: narrower than [PHONE] and at least half again as tall as wide. A phone on its side, an
     *  opened Fold (near square), a flip phone's small outer screen and a tablet keep the shelf. */
    fun on(widthDp: Int, heightDp: Int): Boolean = widthDp in 1 until PHONE && heightDp * 2 >= widthDp * 3

    /** The album in front of a shelf of [n] at place [p] (its list index): the one a spin lands on, marked in the rows. */
    fun front(p: Float, n: Int): Int = if (n <= 0) 0 else ShelfMotion.mod(p.roundToInt(), n)

    /** The first row to show so that row [front] is in the middle of [shown] rows, within a list of [n]. */
    fun topFor(front: Int, n: Int, shown: Int): Int = (front - shown / 2).coerceAtMost(n - shown).coerceAtLeast(0)
}
