package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A classical Qobuz album as works and movements (item 138): lib/appalbumworks.test.js's table. */
class AppAlbumWorksTest {
    private val album = AppRow("playable", "Mozart: The Complete Wind Concertos (Hi-Res)", "Gli Angeli Genève, Stephan MacLeod (2026)", null, null, albumPage = true, service = "qobuz")
    private val w1 = "Concerto for Bassoon and Orchestra in B-Flat Major, K.191"
    private val w2 = "Concerto for Oboe and Orchestra in C Major, K.314"
    private fun workRow(t: String, p: String) = AppRow("playable", t, null, null, null, play = p, add = "$p+", go = "${p}g")
    private fun head(t: String) = AppRow("text", t, null, null, null)
    private fun mv(t: String, who: String, work: String, p: String) =
        AppRow("playable", t, "Gli Angeli Genève, Stephan MacLeod, $who - Mozart: The Complete Wind Concertos (Hi-Res) - $work", null, null, play = p, tapPlays = true)
    private val menu = listOf(
        workRow("Wolfgang Amadeus Mozart: $w1", "w1"), workRow("Wolfgang Amadeus Mozart: $w2", "w2"),
        head("Wolfgang Amadeus Mozart: $w1"),
        mv("I. Allegro", "Giorgio Mandolesi", w1, "t1"), mv("II. Andante ma adagio", "Giorgio Mandolesi", w1, "t2"),
        head("Wolfgang Amadeus Mozart: $w2"),
        mv("I. Allegro aperto", "Emmanuel Laporte", w2, "t3"),
        head("--------"),
        AppRow("playable", "Bonus", "Gli Angeli Genève, Stephan MacLeod - Mozart: The Complete Wind Concertos (Hi-Res)", null, null, play = "t4", tapPlays = true),
        head("Genre: Concertos"), head("Duration: 1:02:03"), head("Released at: 2026-10-10"),
    )

    @Test fun `the facts are the rows after the last track, a work heading is not one`() {
        assertEquals(listOf("Genre" to "Concertos", "Duration" to "1:02:03", "Released at" to "2026-10-10"), AppAlbumFacts.facts(menu))
        assertEquals(9, AppAlbumFacts.tracks(menu).size)
    }

    @Test fun `the works, each with its own play, its composer off its name, its movements under it`() {
        val rows = AppAlbumFacts.tracks(menu)
        val mozart = "Wolfgang Amadeus Mozart"
        assertEquals(listOf(
            AppAlbumWorks.Line.Head(AppAlbumWorks.Work(w1, mozart, "w1", "w1+", null), listOf(3, 4)),
            AppAlbumWorks.Line.Row(3, true), AppAlbumWorks.Line.Row(4, true),
            AppAlbumWorks.Line.Head(AppAlbumWorks.Work(w2, mozart, "w2", "w2+", null), listOf(6)),
            AppAlbumWorks.Line.Row(6, true),
            AppAlbumWorks.Line.Row(8, false),
        ), AppAlbumWorks.lines(rows))
        assertEquals(listOf(null, null, null, 1, 2, null, 3, null, 4), AppAlbumFacts.numbers(rows))
    }

    @Test fun `a movement's line is who plays it, not the album's artists, the album or the work`() {
        assertEquals("Giorgio Mandolesi", AppAlbumFacts.trackLine(menu[3], album, w1))
        assertNull(AppAlbumFacts.trackLine(menu[8], album))
    }

    @Test fun `an album that isn't set out as works, or a disc's heading, is no work`() {
        fun t(n: String) = AppRow("playable", n, "A - X", null, null, play = n, tapPlays = true)
        assertNull(AppAlbumWorks.lines(listOf(t("a"), t("b"))))
        assertNull(AppAlbumWorks.lines(listOf(head("Disc 1"), t("a"), head("Disc 2"), t("b"))))
        assertEquals(listOf(AppAlbumWorks.Line.Head(AppAlbumWorks.Work("Symphony No. 5", null, "s", "s+", null), listOf(1, 2)), AppAlbumWorks.Line.Row(1, true), AppAlbumWorks.Line.Row(2, true)),
            AppAlbumWorks.lines(listOf(workRow("Symphony No. 5", "s"), t("I. Allegro"), t("II. Andante"))))
    }
}
