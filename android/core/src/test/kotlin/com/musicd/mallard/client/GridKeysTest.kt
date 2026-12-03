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

    @Test fun `a grid reads its lists once, so a list that changes after can't outrun its keys`() {
        val live = mutableListOf<Long>()
        val other = mutableListOf(7L, 10276L)
        val f = GridKeys.freeze(listOf(live, other)) { it }
        live.addAll(listOf(1L, 2L, 3L)); other.clear()      // the screen's lists change after the grid read them
        assertEquals(listOf(emptyList(), listOf(7L, 10276L)), f.lists)
        assertEquals(listOf<Any>(7L, 10276L), f.keys)
        assertEquals(listOf(0, 0), f.starts)
        val g = GridKeys.freeze(listOf(listOf(4L, 4L), listOf(9L, 4L))) { it }
        assertEquals(listOf<Any>(4L, "4#1", 9L, "4#2"), g.keys)
        assertEquals(listOf(0, 2), g.starts)
    }
}
