package com.musicd.mallard.client

import com.musicd.mallard.client.ReachLooks.Verdict
import org.junit.Assert.assertEquals
import org.junit.Test

/** The out-of-reach banner (item 238): only the newest look counts, and it takes two misses in a row. */
class ReachLooksTest {
    @Test fun `two misses in a row, out of reach, one is not`() {
        val r = ReachLooks()
        assertEquals(Verdict.AGAIN, r.answered(r.begin(), ok = false, busy = false))
        assertEquals(Verdict.DOWN, r.answered(r.begin(), ok = false, busy = false))
    }

    @Test fun `a look begun before the newest, answering late, means nothing and is not a miss`() {
        val r = ReachLooks()
        val old = r.begin()
        assertEquals(Verdict.AGAIN, r.answered(r.begin(), ok = false, busy = false))   // a newer look missed once
        val newest = r.begin()
        assertEquals(Verdict.STALE, r.answered(old, ok = false, busy = false))        // the old one's late miss
        assertEquals(Verdict.ANSWERED, r.answered(newest, ok = true, busy = false))
    }

    @Test fun `a stale miss never makes the second miss`() {
        val r = ReachLooks()
        val old = r.begin()
        val newest = r.begin()
        assertEquals(Verdict.STALE, r.answered(old, ok = false, busy = false))
        assertEquals(Verdict.AGAIN, r.answered(newest, ok = false, busy = false))     // the first miss that counts
    }

    @Test fun `an answer clears the misses, and the way changing never says out of reach`() {
        val r = ReachLooks()
        assertEquals(Verdict.AGAIN, r.answered(r.begin(), ok = false, busy = false))
        assertEquals(Verdict.ANSWERED, r.answered(r.begin(), ok = true, busy = false))
        assertEquals(Verdict.AGAIN, r.answered(r.begin(), ok = false, busy = false))
        assertEquals(Verdict.AGAIN, r.answered(r.begin(), ok = false, busy = true))
    }
}
