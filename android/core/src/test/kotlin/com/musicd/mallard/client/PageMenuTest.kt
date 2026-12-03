package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** An album grid's ⋯ (item 155): the same table as lib/pagemenu.test.js. */
class PageMenuTest {
    @Test fun aPageOfAlbums() {
        val p = PageMenu.of(null, null, listOf(3L, 3L, 1L, -2L, 7L))!!
        assertEquals(3, p.count)
        assertEquals(listOf(3L, 1L, 7L), p.offsets)
        assertEquals(listOf("play", "queue", "tags", "select"), p.rows)
        assertNull("no albums, no menu", PageMenu.of(null, null, emptyList()))
        assertNull("a phone's own albums are not the server's to tag", PageMenu.of(null, null, listOf(-1L)))
    }

    @Test fun theLibraryIsItsView() {
        val p = PageMenu.of(1179, "sort=year&dir=desc&genre=Rock&genre=!Jazz&played=6&tag=Late+night", listOf(1L, 2L))!!
        assertEquals(1179, p.count)
        assertNull(p.offsets)
        assertEquals("year", p.view!!.getString("sort")); assertEquals("desc", p.view!!.getString("dir"))
        assertEquals(listOf("Rock", "!Jazz"), (0 until 2).map { p.view!!.getJSONArray("genre").getString(it) })
        assertEquals("6", p.view!!.getString("played"))
        assertEquals("Late night", p.view!!.getJSONArray("tag").getString(0))
        assertEquals(listOf("tags", "select"), p.rows)
        assertEquals("a view that matches nothing offers nothing", emptyList<String>(), PageMenu.of(0, "genre=Polka", emptyList())!!.rows)
    }

    @Test fun anArtistsPageAddsTagThisArtist() {
        val p = PageMenu.of(null, null, listOf(4L, 5L), " Low ")!!
        assertEquals(listOf("play", "queue", "tags", "artist", "select"), p.rows); assertEquals("Low", p.artist); assertEquals(2, p.count)
        val none = PageMenu.of(null, null, emptyList(), "Low")!!
        assertEquals(0, none.count); assertEquals(listOf("artist"), none.rows); assertNull(none.offsets)
        assertEquals("no artist, no row", listOf("play", "queue", "tags", "select"), PageMenu.of(null, null, listOf(1L), "")!!.rows)
        assertEquals("Tag this artist…", PageMenu.LABELS["artist"])
    }

    @Test fun aViewNamedToTheServer() {
        assertEquals("{}", PageMenu.viewOf("").toString())
        val v = PageMenu.viewOf("prefix=be&seed=42&decade=1990")
        assertEquals("be", v.getString("prefix")); assertEquals("42", v.getString("seed")); assertEquals("1990", v.getJSONArray("decade").getString(0))
    }

    @Test fun headingAndWords() {
        assertEquals("1 album on this page", PageMenu.heading(1))
        assertEquals("1,234 albums on this page", PageMenu.heading(1234))
        assertEquals("For all 12 albums on this page", Tags.forPage(12))
        assertEquals("For the 1 album you chose", Tags.forChosen(1))
    }

    @Test fun setSendsTheViewInsteadOfOffsets() {
        val v = PageMenu.viewOf("genre=Rock")
        val b = Tags.body(emptyList(), listOf("Rock"), emptyList(), v)
        assertEquals(false, b.has("offsets")); assertEquals("Rock", b.getJSONObject("view").getJSONArray("genre").getString(0))
        assertEquals(true, Tags.body(listOf(1L), listOf("x"), emptyList()).has("offsets"))
    }
}
