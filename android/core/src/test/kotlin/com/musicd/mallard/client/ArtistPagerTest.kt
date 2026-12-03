package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The Artists wall's paging (item 169): every Sort tap shows its order, whatever was being asked when it was tapped. */
class ArtistPagerTest {
    @Test fun `pages one at a time, to the end`() {
        val p = ArtistPager(); p.restart()
        val a = p.next(true)!!
        assertEquals(0, a.offset)
        assertNull("one at a time", p.next(true))
        assertTrue(p.got(a, 120, 200)); p.done(a)
        assertNull("not near the end: nothing asked", p.next(false))
        val b = p.next(true)!!
        assertEquals(120, b.offset)
        assertTrue(p.got(b, 80, 200)); p.done(b)
        assertNull("all read", p.next(true))
        assertEquals(200, p.size)
    }

    @Test fun `the owner's taps - each order shows, though its first ask was cancelled by the clearing`() {
        val p = ArtistPager(); p.restart()
        val first = p.next(true)!!; p.got(first, 120, 300); p.done(first)
        for (order in listOf("za", "albums", "fewest", "random", "az", "za")) {
            p.restart()                       // Sort tapped: the wall clears for the new order...
            val cancelled = p.next(true)!!    // ...its first ask goes out and is cancelled by the clearing
            p.done(cancelled)                 // (the old wall never let it go: the next ask never went)
            val ask = p.next(true)
            assertTrue("$order: its first page is asked", ask != null && ask.offset == 0)
            assertTrue(p.got(ask!!, 120, 300)); p.done(ask)
            assertEquals("$order: shown", 120, p.size)
        }
    }

    @Test fun `an older order's ask never blocks the new one, and its late answer is dropped`() {
        val p = ArtistPager(); p.restart()
        val old = p.next(true)!!
        p.restart()                           // tapped again before the answer came
        val now = p.next(true)
        assertTrue("the new order asks at once", now != null && now.offset == 0)
        assertFalse("the old order's answer is dropped", p.got(old, 120, 300)); p.done(old)
        assertNull("the old one ending doesn't let a second ask out", p.next(true))
        assertTrue(p.got(now!!, 120, 300)); p.done(now)
        assertEquals(120, p.size)
        assertEquals(300, p.total)
    }

    @Test fun `a new order keeps the last count shown until it answers, so the menu stays and Sort doesn't move`() {
        val p = ArtistPager()
        assertNull("nothing said yet", p.shown)
        p.restart(); val a = p.next(true)!!; p.got(a, 120, 300); p.done(a)
        p.restart()
        assertEquals("Sort tapped: still 300 shown", 300, p.shown)
        assertNull("the new order's own count not yet known", p.total)
        val b = p.next(true)!!; p.got(b, 4, 4); p.done(b)
        assertEquals("its answer replaces it", 4, p.shown)
    }
}
