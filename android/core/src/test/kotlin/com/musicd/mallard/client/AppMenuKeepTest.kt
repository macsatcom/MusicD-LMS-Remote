package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** A plugin's page drawn again only when what it shows changed (bug-list item 56). */
class AppMenuKeepTest {
    private fun row(t: String, go: String = "g-$t") = AppRow("node", t, null, null, null, go = go)

    @Test fun `the same rows with new tokens stay where they are, their tokens renewed`() {
        val rows = mutableListOf(row("A", "old1"), row("B", "old2"))
        val held = rows[0]
        AppMenuKeep.merge(rows, listOf(row("A", "new1"), row("B", "new2")), 0, 2)
        assertEquals(listOf("new1", "new2"), rows.map { it.go })
        assertTrue("same size, same rows", AppMenuKeep.sameAsShown(listOf(held), listOf(row("A", "x")), 1))
    }

    @Test fun `a changed, shorter or reordered list is drawn afresh`() {
        assertFalse(AppMenuKeep.sameAsShown(listOf(row("A"), row("B")), listOf(row("B"), row("A")), 2))
        assertFalse("a row gone from the end", AppMenuKeep.sameAsShown(listOf(row("A"), row("B")), listOf(row("A")), 1))
        assertFalse("a row added", AppMenuKeep.sameAsShown(listOf(row("A")), listOf(row("A"), row("B")), 2))
        val rows = mutableListOf(row("A"), row("B"))
        AppMenuKeep.merge(rows, listOf(row("C")), 0, 1)
        assertEquals(listOf("C"), rows.map { it.title })
    }

    @Test fun `later pages read before stay while the first page is part of a longer menu`() {
        assertTrue(AppMenuKeep.sameAsShown(listOf(row("A"), row("B"), row("C")), listOf(row("A"), row("B")), 3))
        val rows = mutableListOf(row("A"))
        AppMenuKeep.merge(rows, listOf(row("B")), 1, 2)
        assertEquals(listOf("A", "B"), rows.map { it.title })
    }

    @Test fun `kept by token, term and room`() {
        val m = AppMenu("T", 1, 0, "list", null, listOf(row("A")))
        AppMenuKeep.put("tok", "", "kitchen", m, m.rows)
        assertSame(m, AppMenuKeep.get("tok", "", "kitchen")!!.menu)
        assertEquals(null, AppMenuKeep.get("tok", "", "lounge"))
    }
}
