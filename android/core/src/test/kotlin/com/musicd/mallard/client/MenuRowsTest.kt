package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The side menu's rows shown only when needed and Home's New Releases row (bug-list item 39). */
class MenuRowsTest {
    @Test fun mergedAlbumsShowsOnceAnAlbumIsMerged() {
        assertFalse(Features.parse(JSONObject("""{"features":{"labels":false},"merged":false}""")).merged)
        assertTrue(Features.parse(JSONObject("""{"features":{},"merged":true}""")).merged)
        // an older server that doesn't say: the row stays
        assertTrue(Features.parse(JSONObject("""{"features":{}}""")).merged)
        assertFalse(Features.parse(JSONObject("""{"features":{"labels":false},"merged":false}""")).on("labels"))
    }

    @Test fun homeHasANewReleasesRowAfterForYou() {
        val ids = HomeRowsSettings.TITLES.keys.toList()
        assertEquals("New Releases", HomeRowsSettings.TITLES["lbnew"])
        assertEquals(ids.indexOf("lbforyou") + 1, ids.indexOf("lbnew"))
    }

    /** Home's Bookmarks row (item 183): the first of the switches, as the server's HOME_ROW_IDS. */
    @Test fun bookmarksIsHomesFirstRow() {
        assertEquals("bookmarks", HomeRowsSettings.TITLES.keys.first())
        assertEquals("Bookmarks", HomeRowsSettings.TITLES["bookmarks"])
    }

    @Test fun listeningHistoryIsKnownByItsTag() {
        val list = AppList.parse(JSONObject("""{"apps":[{"tag":"listeninghistory","name":"Listening History","go":"t1"}]}"""))
        assertEquals("t1", list.app(AppList.LISTENING_HISTORY)?.go)
    }
}
