package com.musicd.mallard.client

import com.musicd.mallard.client.SplitScreen.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Split screen (item 218): the web's public/split-layout.js runs the same table (lib/splitlayout.test.js). */
class SplitScreenTest {
    // width, height, fine pointer, kind, left
    private val table = listOf(
        listOf(393, 852, false, Kind.NONE, 393),        // a phone upright
        listOf(852, 393, false, Kind.NONE, 852),        // a phone sideways
        listOf(412, 901, false, Kind.NONE, 412),        // a fold, folded
        listOf(791, 820, false, Kind.FOLD, 395),        // a Pixel Pro Fold opened
        listOf(692, 717, false, Kind.FOLD, 346),
        listOf(820, 791, false, Kind.FOLD, 410),        // … turned
        listOf(820, 1180, false, Kind.NONE, 820),       // an iPad upright
        listOf(744, 1133, false, Kind.NONE, 744),       // an iPad mini upright
        listOf(1180, 820, false, Kind.TABLET, 430),     // an iPad sideways
        listOf(1280, 800, false, Kind.TABLET, 430),     // an Android tablet sideways
        listOf(1440, 900, true, Kind.DESKTOP, 430),     // a computer
        listOf(1000, 480, true, Kind.NONE, 1000),       // too low for Now playing
        listOf(900, 900, true, Kind.FOLD, 450),         // a square window
    )

    @Test fun `where split screen applies, and how wide the left side is`() {
        for (r in table) {
            val (w, h, fine, kind, left) = r
            val k = SplitScreen.kind(w as Int, h as Int, fine as Boolean)
            assertEquals("$w×$h", kind, k)
            assertEquals("$w×$h left", left, SplitScreen.left(k, w))
        }
    }

    @Test fun `a computer's divider - where it was left, kept clear of both edges`() {
        assertEquals(600, SplitScreen.left(Kind.DESKTOP, 1440, 600))
        assertEquals(360, SplitScreen.left(Kind.DESKTOP, 1440, 200))
        assertEquals(1040, SplitScreen.left(Kind.DESKTOP, 1440, 1300))
    }

    @Test fun `the switch is greyed out on a phone`() {
        assertFalse(SplitScreen.possible(393)); assertFalse(SplitScreen.possible(412))
        assertTrue(SplitScreen.possible(692)); assertTrue(SplitScreen.possible(800))
    }
}
