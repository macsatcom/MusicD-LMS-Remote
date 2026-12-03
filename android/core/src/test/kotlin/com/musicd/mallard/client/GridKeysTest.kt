package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** A grid's keys are unique even when the list names one album twice (item 129: Recently played crashed). */
class GridKeysTest {
    @Test fun `each album its offset`() {
        assertEquals(listOf<Any>(4L, 0L, 10276L), GridKeys.of(listOf(4L, 0L, 10276L)))
    }

    @Test fun `a repeat gets a key of its own`() {
        val keys = GridKeys.of(listOf(10276L, 3L, 10276L, 10276L, -1L, -1L))
        assertEquals(listOf<Any>(10276L, 3L, "10276#1", "10276#2", -1L, "-1#1"), keys)
        assertEquals(keys.size, keys.toSet().size)
    }

    @Test fun `a Home row's own keys too`() {
        assertEquals(listOf<Any>("A|x", "B|y", "A|x#1"), GridKeys.of(listOf("A|x", "B|y", "A|x")))
    }

    @Test fun `nothing, nothing`() {
        assertEquals(emptyList<Any>(), GridKeys.of(emptyList()))
    }
}
