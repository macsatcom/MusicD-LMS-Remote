package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** A plugin album page's facts go under About, its tracks are numbered (item 113; the web's app-album.js FACT). */
class AppAlbumFactsTest {
    private fun track(t: String) = AppRow("playable", t, "Sigur Rós - ( ) (2022 Remaster)", null, null, play = "p")
    private fun text(t: String) = AppRow("text", t, null, null, null)
    private val rows = listOf(text("Disc 1"), track("Untitled #1"), track("Untitled #2"), text("Version: 2022 Remaster"), text("Genre: Alternative & Indie"),
        text("Qobuz Release Type: Album"), text("Duration: 1:56:03"), text("Tracks count: 14"), text("Album Volume Adjustment: -9.07 dB"),
        text("Released at: 10/29/2002"), text("A note: with a colon"), AppRow("text", "Play: this", null, null, null, play = "x"))

    @Test fun `Qobuz's facts are the album's, the tracks what plays`() {
        assertEquals(listOf("Disc 1", "Untitled #1", "Untitled #2", "Play: this"), AppAlbumFacts.tracks(rows).map { it.title })
        assertEquals(listOf("Version" to "2022 Remaster", "Genre" to "Alternative & Indie", "Qobuz Release Type" to "Album", "Duration" to "1:56:03",
            "Tracks count" to "14", "Album Volume Adjustment" to "-9.07 dB", "Released at" to "10/29/2002", "A note" to "with a colon"), AppAlbumFacts.facts(rows))
    }

    @Test fun `only what plays is numbered`() {
        assertEquals(listOf(null, 1, 2, null), AppAlbumFacts.numbers(AppAlbumFacts.tracks(rows)))
    }

    @Test fun `a label too long, or a value missing, is not a fact`() {
        val odd = listOf(text("This is a very long sentence that happens to contain: a colon"), text("Label:"), text("Time:12"))
        assertEquals(emptyList<Pair<String, String>>(), AppAlbumFacts.facts(odd))
    }
}
