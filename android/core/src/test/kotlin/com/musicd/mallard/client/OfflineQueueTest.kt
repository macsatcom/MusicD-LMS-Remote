package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Playing on from the phone's cache while Lyrion can't be reached (item 107). */
class OfflineQueueTest {
    private val order = listOf("b", "c", "d", "e")
    private val held = setOf("b", "c", "d")

    @Test fun `the next of Lyrion's queue, from the track it was asked at or one played on`() {
        assertEquals("b", OfflineQueue.next(order, "a", "a") { it in held })
        assertEquals("c", OfflineQueue.next(order, "a", "b") { it in held })
        assertEquals("d", OfflineQueue.next(order, "a", "c") { it in held })
    }

    @Test fun `a track not on the phone ends it - never skipped - and nothing past the queue`() {
        assertNull("e isn't held", OfflineQueue.next(order, "a", "d") { it in held })
        assertNull(OfflineQueue.next(order, "a", "e") { true })
        assertNull("a track the queue doesn't name", OfflineQueue.next(order, "a", "z") { true })
        assertNull(OfflineQueue.next(order, "a", null) { true })
    }

    @Test fun `Lyrion's track at the phone's place is the same playing, not started again`() {
        assertTrue(OfflineQueue.same("c", 120_000, "c", 118_000))
        assertFalse("from its start: not where the phone is", OfflineQueue.same("c", 120_000, "c", 0))
        assertFalse(OfflineQueue.same("c", 120_000, "d", 120_000))
        assertFalse(OfflineQueue.same(null, 0, "c", 0))
    }
}
