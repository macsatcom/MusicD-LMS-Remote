package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** The Shelf as rows on an upright phone (item 250). lib/shelfrows.test.js reads these tables and runs the web's copy. */
class ShelfRowsTest {
    @Test
    fun whereTheRowsAre() {
        for ((w, h, on) in listOf(
            listOf(393, 852, true),    // a phone upright (Pixel 8)
            listOf(360, 740, true),    // a small phone
            listOf(412, 915, true),    // a Galaxy Z Flip opened: a normal phone shape
            listOf(412, 901, true),    // a Fold's cover screen
            listOf(430, 932, true),    // a large phone
            listOf(540, 1000, true),   // the left side of a tablet's split screen
            listOf(852, 393, false),   // a phone on its side
            listOf(400, 560, false),   // not half again as tall: near square
            listOf(260, 280, false),   // a flip phone's outer screen
            listOf(791, 820, false),   // a Fold opened
            listOf(600, 960, false),   // a small tablet upright
            listOf(820, 1180, false),  // a tablet upright
        )) assertEquals("$w×$h", on, ShelfRows.on(w as Int, h as Int))
    }

    /** While the shelf spins, the list follows it: the album in front in the middle of the rows shown. */
    @Test
    fun theListFollowsTheShelf() {
        for ((p, n, front) in listOf(
            Triple(0f, 18, 0),
            Triple(6.4f, 18, 6),
            Triple(6.6f, 18, 7),
            Triple(69f, 18, 15),       // spun round the shelf three times and more
            Triple(-1f, 18, 17),       // the shelf turned back past its first album
            Triple(5f, 0, 0),          // nothing on the shelf
        )) assertEquals("p $p of $n", front, ShelfRows.front(p, n))
        for ((front, n, shown, top) in listOf(
            listOf(0, 18, 9, 0),       // the first album: the list at its top
            listOf(7, 18, 9, 3),       // in the middle of the nine shown
            listOf(17, 18, 9, 9),      // the last: the list at its end
            listOf(5, 4, 9, 0),        // a list shorter than the screen
            listOf(6000, 13846, 10, 5995),
        )) assertEquals("front $front of $n, $shown shown", top, ShelfRows.topFor(front, n, shown))
    }
}
