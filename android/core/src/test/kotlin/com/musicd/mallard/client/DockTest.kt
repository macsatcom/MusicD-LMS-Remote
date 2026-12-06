package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The bottom row and the mini player docked side by side (item 258), the same screens as the web's dock.css: a tablet held
 * landscape docks; held upright, a phone either way, or split screen's left side, the mini player stays over the row.
 */
class DockTest {
    @Test fun aTabletHeldLandscapeDocks() {
        assertTrue("a 10-inch tablet landscape (1280 × 800)", Dock.docked(1280, 800, 800, false))
        assertTrue("a 7-inch tablet landscape (960 × 600)", Dock.docked(960, 600, 600, false))
        assertTrue("a Pixel Fold opened, turned (841 × 673)", Dock.docked(841, 673, 673, false))
    }

    @Test fun uprightAPhoneOrSplitScreenStacks() {
        assertFalse("a tablet upright", Dock.docked(800, 1280, 800, false))
        assertFalse("a Pixel Fold opened, upright (673 × 841)", Dock.docked(673, 841, 673, false))
        assertFalse("a phone held landscape", Dock.docked(915, 412, 412, false))
        assertFalse("a phone upright", Dock.docked(412, 915, 412, false))
        assertFalse("split screen's left side, which has no mini player", Dock.docked(1280, 800, 800, true))
        assertFalse("a square screen is not landscape", Dock.docked(800, 800, 800, false))
    }

    @Test fun theDockIsTheBarGrownByFifteenPerCent() {
        assertEquals(Math.round(Dock.STACKED_DP * 1.15).toInt(), Dock.HEIGHT_DP)
        assertEquals("hairline, meter, the row's padding and the cover add up to the dock", Dock.HEIGHT_DP, 1 + 9 + 4 + Dock.ROW_TOP + Dock.COVER_DP + Dock.ROW_BOTTOM)
        assertEquals("50/50 on a tablet", 0.5f, Dock.NAV_SHARE, 0f)
    }
}
