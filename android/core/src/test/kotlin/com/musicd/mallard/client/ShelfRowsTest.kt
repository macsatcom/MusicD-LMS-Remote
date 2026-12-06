package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** The Shelf as rows on an upright phone (item 250). lib/shelfrows.test.js reads these two tables and runs the web's copy. */
class ShelfRowsTest {
    @Test
    fun whereTheRowsAre() {
        for ((w, h, on) in listOf(
            listOf(393, 852, true),    // a phone upright (Pixel 8)
            listOf(360, 740, true),    // a small phone
            listOf(412, 915, true),    // a Galaxy Z Flip opened: a normal phone shape
            listOf(412, 901, true),    // a Fold's cover screen
            listOf(430, 932, true),    // a large phone
            listOf(852, 393, false),   // a phone on its side
            listOf(400, 560, false),   // not half again as tall: near square
            listOf(260, 280, false),   // a flip phone's outer screen
            listOf(791, 820, false),   // a Fold opened
            listOf(600, 960, false),   // a small tablet upright
            listOf(820, 1180, false),  // a tablet upright
        )) assertEquals("$w×$h", on, ShelfRows.on(w as Int, h as Int))
    }

    @Test
    fun genreOnTwoLines() {
        for ((g, lines) in listOf(
            "Alternative & Indie" to listOf("Alternative", "& Indie"),
            "Rock" to listOf("Rock"),
            "Hip-Hop/Rap" to listOf("Hip-Hop/Rap"),
            "Electronic Dance Music" to listOf("Electronic", "Dance Music"),
            "  Singer & Songwriter " to listOf("Singer", "& Songwriter"),
            "" to emptyList(),
        )) assertEquals(g, lines, ShelfRows.genreLines(g))
    }
}
