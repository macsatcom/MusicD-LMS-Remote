package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.assertEquals

/** The Library's bookmarks (item 82): read as the server sends them, and each view said as the page says it (lib/bookmarksui.test.js, one table). */
class BookmarksTest {
    private fun v(j: String) = LibraryView.ofJson(JSONObject(j))

    @Test fun eachViewSaidAsThePageSaysIt() {
        assertEquals("Album name ↑", Bookmarks.summary(v("""{}""")))
        assertEquals("Release year ↓ · 1 in Focus", Bookmarks.summary(v("""{"sort":"year","dir":"desc","genre":["Electronic"]}""")))
        assertEquals("Random · 3 in Focus", Bookmarks.summary(v("""{"sort":"random","dir":"desc","bits":["24"],"decade":["1990","!2000"]}""")))
        assertEquals("Most played ↓ · 1 in Focus", Bookmarks.summary(v("""{"sort":"plays","dir":"desc","played":"never"}""")))
        assertEquals("Album name ↑", Bookmarks.summary(v("""{"sort":"nope"}""")))
    }

    /** A Home tile's name (item 183; lib/bookmarksui.test.js, one table): the bookmark's name and its way. */
    @Test fun aHomeTilesName() {
        fun t(name: String, j: String) = Bookmarks.tile(Bookmark("b", name, v(j)))
        assertEquals("Jazz ↓", t("Jazz", """{"sort":"year","dir":"desc"}"""))
        assertEquals("Jazz ↑", t("Jazz", """{"sort":"year"}"""))
        assertEquals("New in ↑", t(" New in ", """{}"""))
        assertEquals("a random one has no way", "Shuffle", t("Shuffle", """{"sort":"random","dir":"desc"}"""))
        assertEquals("an arrow it already says isn't said twice", "Release year ↓ · 1 in Focus", t("Release year ↓ · 1 in Focus", """{"sort":"year","dir":"desc"}"""))
    }

    @Test fun readAsTheServerSendsThem() {
        val got = Bookmarks.parse(JSONObject("""{"bookmarks":[{"id":"bm_1","name":"Jazz","view":{"sort":"year","dir":"desc","genre":["Jazz"]}},{"id":"x","name":"  "},{"name":"No view"}],"max":50}"""))
        assertEquals(listOf("Jazz", "No view"), got.map { it.name })
        assertEquals("year", got[0].view.sort)
        assertEquals(listOf("Jazz"), got[0].view.facets["genre"])
        assertEquals("album", got[1].view.sort)
    }

    @Test fun whatSaveSends() {
        val b = Bookmarks.body("Jazz", LibraryView(sort = "year", dir = "desc", prefix = "ja"), "bm_1")
        assertEquals("bm_1", b.getString("id"))
        assertEquals("year", b.getJSONObject("view").getString("sort"))
        assertEquals(false, b.getJSONObject("view").has("prefix"))
    }
}
