package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * When the album's page is three columns, and how wide they are: the same cases as lib/albumpage.test.js, which runs
 * them against the web page's media query and clamps.
 */
class AlbumWordsTest {
    @Test fun threeColumnsSidewaysOnATabletAndOnAFoldOpened() {
        assertTrue("an iPad held sideways", AlbumWords.wide(1180, 820))
        assertTrue("an Android tablet held sideways", AlbumWords.wide(1280, 752))
        assertTrue("a fold opened, a little taller than wide", AlbumWords.wide(830, 860))
        assertTrue("a desktop", AlbumWords.wide(1440, 900))
        assertFalse("a tablet upright", AlbumWords.wide(820, 1180))
        assertFalse("a phone upright", AlbumWords.wide(411, 891))
        assertFalse("a phone sideways", AlbumWords.wide(891, 411))
        assertFalse("a fold upright and tall", AlbumWords.wide(700, 900))
    }

    @Test fun theColumnsAsTheCssClampsThem() {
        assertEquals(AlbumWords.Columns(295, 377, 30, 24), AlbumWords.columns(1180))
        assertEquals(AlbumWords.Columns(220, 265, 21, 24), AlbumWords.columns(830))
        assertEquals(AlbumWords.Columns(420, 560, 48, 24), AlbumWords.columns(2560))
        assertTrue("About keeps room on a fold", AlbumWords.columns(830).middle(830) >= 240)
    }
}
