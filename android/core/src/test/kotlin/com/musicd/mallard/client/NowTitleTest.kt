package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** Item 128: lib/nowtitle.test.js runs the same table over the web's rule (app.js setNpTrack). Change one, change both. */
class NowTitleTest {
    private val cases = listOf(
        Triple("Behind the Lines (2007 Remaster)", "Behind the Lines", "(2007 Remaster)"),
        Triple("Hangover Sex (with Viktoria Tolstoy)", "Hangover Sex", "(with Viktoria Tolstoy)"),
        Triple("Blues 365(Live)", "Blues 365", "(Live)"),
        Triple("Duchess", "Duchess", null),
        Triple("(Untitled)", "(Untitled)", null),
        Triple("Song (Part 1) Reprise", "Song (Part 1) Reprise", null),
        Triple("A (b (c))", "A (b (c))", null),
        Triple("Track (one) (two)", "Track (one)", "(two)"),
    )

    @Test fun `a trailing bracket is its own line, anything else stays whole`() {
        for ((title, main, sub) in cases) assertEquals(title, main to sub, NowTitle.split(title))
    }
}
