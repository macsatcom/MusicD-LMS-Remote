package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** The same table as lib/tileline.test.js (public/tile-line.js): change one, change both. */
class TileLineTest {
    @Test fun theLineSaysWhatTheSettingAsks() {
        val table = listOf(
            listOf("Radiohead", 1997, "16/44.1", "artist", "Radiohead"),
            listOf("Radiohead", 1997, "16/44.1", "year", "Radiohead · 1997"),
            listOf("Radiohead", 1997, "16/44.1", "quality", "Radiohead · 1997 · 16/44.1"),
            listOf("Radiohead", null, "24/96", "quality", "Radiohead · 24/96"),
            listOf("Radiohead", 0, null, "year", "Radiohead"),
            listOf("", 2001, "MP3", "quality", "2001 · MP3"),
            listOf("Björk", 1997, null, "quality", "Björk · 1997"),
            listOf("Björk", 1997, null, "anything", "Björk"),
        )
        for (r in table) assertEquals(r.toString(), r[4], TileLine.of(r[0] as String, r[1] as Int?, r[2] as String?, r[3] as String))
    }

    @Test fun theChoiceIsKeptWithTheOtherScreenSettings() {
        assertEquals("year", WallPrefs.parse("""{"under":"year"}""").under)
        assertEquals("artist", WallPrefs.parse("""{"under":"nonsense"}""").under)
        assertEquals("artist", WallPrefs.parse(null).under)
        assertEquals("musicd-tile-line", ScreenPrefs.KEYS["under"])
    }
}
