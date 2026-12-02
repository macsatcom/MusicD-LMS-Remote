package com.musicd.mallard.client

import org.junit.Test
import org.junit.Assert.assertEquals

/** The same table as lib/albumdiscs.test.js (public/album-discs.js): change one, change both. */
class AlbumDiscsTest {
    @Test fun oneDiscHasNoTab() {
        assertEquals(emptyList<Int>(), AlbumDiscs.list(listOf(1, 1, 1)))
        assertEquals(emptyList<Int>(), AlbumDiscs.list(listOf(0, 0)))
        assertEquals(emptyList<Int>(), AlbumDiscs.list(emptyList()))
    }

    @Test fun discsInTheirOrder() {
        assertEquals(listOf(1, 2, 3), AlbumDiscs.list(listOf(1, 1, 2, 2, 3)))
        assertEquals(listOf(1, 2), AlbumDiscs.list(listOf(0, 0, 2, 0)))
    }

    @Test fun anUnsaidDiscIsTheOneBefore() {
        assertEquals(listOf(1, 1, 2, 2), AlbumDiscs.of(listOf(0, 0, 2, 0)))
        assertEquals(listOf(2, 3), AlbumDiscs.tracks(listOf(0, 0, 2, 0), 2))
        assertEquals(listOf(0, 1), AlbumDiscs.tracks(listOf(1, 0, 2, 2), 1))
    }
}
