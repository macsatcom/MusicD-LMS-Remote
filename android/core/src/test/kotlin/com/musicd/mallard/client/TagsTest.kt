package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

/** The Tags sheets say what the page's do (public/tags.js; lib/tagsui.test.js holds the same table). */
class TagsTest {
    @Test fun countsSaidAsThePageSaysThem() {
        assertEquals("1 album", Tags.albums(1))
        assertEquals("0 albums", Tags.albums(0))
        assertEquals("1,234 albums", Tags.albums(1234))
    }

    @Test fun aTypedNameTidiedAsTheServerKeepsIt() {
        assertEquals("Road trip", Tags.clean("  Road \t trip "))
        assertEquals(40, Tags.clean("x".repeat(55)).length)
        assertEquals("", Tags.clean("   "))
    }

    @Test fun aSheetKeepsTheTagsItHasShown() {
        val seen = mutableListOf<String>()
        assertEquals(listOf(Tag("Gym", 1), Tag("road trip", 2)), Tags.keep(seen, listOf(Tag("road trip", 2), Tag("Gym", 1))))
        assertEquals(listOf(Tag("Gym", 0), Tag("road trip", 2)), Tags.keep(seen, listOf(Tag("road trip", 2))), "the last album untagged: still there to tick")
    }

    @Test fun theServersAnswersRead() {
        val a = Tags.parseAlbum(JSONObject("""{"tags":["Live",""],"all":[{"name":"Live","count":3},{"name":"","count":1},{"count":2,"name":"Gym"}]}"""))
        assertEquals(listOf("Live"), a.mine)
        assertEquals(listOf(Tag("Live", 3), Tag("Gym", 2)), a.all)
        val b = Tags.body(listOf(3L, 7L), listOf("Gym"), emptyList())
        assertEquals("[3,7] [\"Gym\"] []", b.getJSONArray("offsets").toString() + " " + b.getJSONArray("add") + " " + b.getJSONArray("remove"))
        assertEquals("sort=album&dir=asc&tag=Road+trip", Tags.view("Road trip").query())
    }

    private fun assertEquals(want: Any?, got: Any?, why: String) = org.junit.Assert.assertEquals(why, want, got)
}
