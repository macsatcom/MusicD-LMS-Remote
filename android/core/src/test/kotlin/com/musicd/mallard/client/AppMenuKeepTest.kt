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

    @Test fun `a page coming back reads every row it shows, so a row added past the first page shows (item 187)`() {
        assertEquals("a first read: one page", AppMenuKeep.PAGE, AppMenuKeep.firstRead(0))
        assertEquals("fewer rows shown than a page: a page", AppMenuKeep.PAGE, AppMenuKeep.firstRead(40))
        assertEquals("150 shown: all 150 read again", 150, AppMenuKeep.firstRead(150))
        // 150 favourites shown A to Z; one added in the Qobuz app sorts at 120: the re-read (150 of 151) is drawn afresh
        val shown = (0 until 150).map { row("A%03d".format(it * 2)) }
        val fresh = (shown.take(120) + row("A239") + shown.drop(120))
        val rows = shown.toMutableList()
        AppMenuKeep.merge(rows, fresh.take(AppMenuKeep.firstRead(rows.size)), 0, 151)
        assertTrue("the added album is there", rows.any { it.title == "A239" })
    }

    @Test fun `kept by token, term and room`() {
        val m = AppMenu("T", 1, 0, "list", null, listOf(row("A")))
        AppMenuKeep.put("tok", "", "kitchen", m, m.rows)
        assertSame(m, AppMenuKeep.get("tok", "", "kitchen")!!.menu)
        assertEquals(null, AppMenuKeep.get("tok", "", "lounge"))
    }
}
