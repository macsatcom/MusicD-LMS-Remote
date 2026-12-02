package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Listen Later from the album page: asked whether LMS has the plugin, then the album added by its offset. */
class ListenLaterTest {
    private val sent = mutableListOf<Pair<String, JSONObject?>>()
    private val c = ServerClient(ServerAddress("h", 3390), transport = object : Transport {
        override fun json(method: String, path: String, body: JSONObject?, timeout: Int): JSONObject {
            sent += "$method $path" to body
            return when (path) {
                "/api/listenlater" -> JSONObject().put("installed", true)
                "/api/listenlater/add" -> JSONObject().put("ok", true).put("said", "Added to Wish List")
                else -> JSONObject()
            }
        }
        override fun bytes(path: String, timeout: Int) = ByteArray(0)
    })

    @Test fun `a Home row's list carries its page in Apps, for the title (item 43)`() {
        val j = JSONObject("""{"albums":[{"offset":5,"title":"Both Sides of the Sky","subtitle":"Jimi Hendrix"}],"page":{"title":"Wish List","go":"fw"}}""")
        val row = ListenLaterRow.parse(j)
        assertEquals(1, row.albums.size)
        assertEquals("Wish List\nfw", row.page)
        assertEquals(null, ListenLaterRow.parse(JSONObject("""{"albums":[],"page":null}""")).page)
    }

    @Test fun `a saved album the library hasn't is drawn with the plugin's artwork and opens its page`() {
        val row = ListenLaterRow.parse(JSONObject("""{"albums":[{"offset":5,"title":"Both Sides of the Sky","subtitle":"Jimi Hendrix"},
            {"title":"Only On Qobuz","subtitle":"Somebody","image_key":"url-abc","app":{"title":"Only On Qobuz","go":"t2"}},
            {"title":"No token","app":{"title":"No token","go":""}}],"page":null}"""))
        assertEquals(listOf(5L, ListenLaterRow.APP_BASE - 1), row.albums.map { it.offset })
        assertEquals("url-abc", row.albums[1].imageKey)
        assertEquals("Somebody", row.albums[1].subtitle)
        assertEquals(mapOf(ListenLaterRow.APP_BASE - 1 to "Only On Qobuz\nt2"), row.apps)
        assertTrue(row.albums[1].offset < -1_000_000L)   // never Music on device's -1, -2…
    }

    @Test fun `the album page asks whether LMS has the plugin and remembers it`() {
        ListenLater.installed = false
        assertTrue(c.listenLaterInstalled())
        assertTrue(ListenLater.installed)
        assertEquals("GET /api/listenlater", sent.single().first)
    }

    @Test fun `an album is added by its offset to the list chosen, and what came of it is said`() {
        assertEquals("Added to Wish List", c.listenLaterAdd(42, "wishlist"))
        val (what, body) = sent.single()
        assertEquals("POST /api/listenlater/add", what)
        assertEquals(42L, body!!.getLong("offset")); assertEquals("wishlist", body.getString("list"))
        assertEquals(listOf("later", "wishlist"), ListenLater.LISTS.map { it.first })
    }
}
