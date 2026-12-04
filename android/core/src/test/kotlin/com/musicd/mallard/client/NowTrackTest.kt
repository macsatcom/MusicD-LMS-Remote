package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** The disc on the track playing (item 196): lib/nowdisc.test.js's table, the web page's now-disc.js __nowRow. Change one, change both. */
class NowTrackTest {
    private val titles = listOf("Watch As We Rise", "Hell Remains", "We March", "Hell Remains")
    private fun view(title: String, album: String) =
        NowPlayingView("Room", title, "Eleine", album, null, true, 0.0, null, canNext = true, canPrevious = true, answeredAtMs = 0L)
    private fun row(np: NowPlayingView?, album: String) = NowTrack.of(np, album)?.rowOf(titles) ?: -1

    @Test fun findsTheRowPlayingByNames() {
        val album = "The Water Taste Of Blood"
        val cases = listOf(
            Triple("the album playing: its track's row", view("We March", album), album) to 2,
            Triple("names compared without case or outer spaces", view(" we march ", "the water taste of blood"), "The Water Taste Of Blood ") to 2,
            Triple("two rows of one name: the first", view("Hell Remains", album), album) to 1,
            Triple("another album playing: none", view("We March", "Dark Waters"), album) to -1,
            Triple("a track the album hasn't: none", view("Enemies", album), album) to -1,
            Triple("nothing playing: none", null, album) to -1,
            Triple("a track with no name: none", view("  ", album), album) to -1,
        )
        for ((c, want) in cases) assertEquals(c.first, want, row(c.second, c.third))
    }

    @Test fun saysWhetherItPlays() {
        assertEquals(false, NowTrack.of(view("We March", "X").copy(playing = false), "x")?.playing)
    }
}
