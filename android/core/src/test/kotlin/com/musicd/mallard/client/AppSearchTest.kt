package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** One search for everything (item 55; the page's app-search.js): an app's answer as albums and folders. */
class AppSearchTest {
    private val qobuz = """{"tag":"qobuz","name":"Qobuz","menu":{"title":"“eiv”","total":2,"layout":"list","rows":[
        {"kind":"node","title":"Artists","go":"a"},{"kind":"node","title":"Releases","go":"r"}]},
        "albums":{"title":"Releases","go":"r","rows":[{"kind":"playable","title":"Tungl","album_page":true,"go":"t"},{"kind":"link","title":"More","line":true}]}}"""

    @Test fun `Qobuz's folders - its peeked albums as tiles, its other folders as rows`() {
        val h = AppSearchHit.parse(JSONObject(qobuz))!!
        assertEquals("Qobuz", h.name)
        assertEquals(listOf("Tungl"), h.albums.map { it.title })
        assertEquals(listOf("Artists", "Releases"), h.folders.map { it.title })
        assertEquals("r", h.albumsGo)
    }

    @Test fun `TIDAL's albums in its answer itself are the tiles`() {
        val h = AppSearchHit.parse(JSONObject("""{"tag":"tidal","name":"TIDAL","menu":{"rows":[{"kind":"playable","title":"Kid A","album_page":true,"go":"k"}]}}"""))!!
        assertEquals(listOf("Kid A"), h.albums.map { it.title })
        assertEquals(0, h.folders.size)
    }

    @Test fun `no search, or nothing found, is no section, and a plugin's own Search row puts its app first`() {
        assertNull(AppSearchHit.parse(JSONObject("""{"tag":"listenlater","none":true}""")))
        assertNull(AppSearchHit.parse(JSONObject("""{"tag":"x","name":"X","menu":{"rows":[]}}""")))
        val apps = listOf(SearchableApp("qobuz", "Qobuz"), SearchableApp("tidal", "TIDAL"))
        assertEquals(listOf("tidal", "qobuz"), AppSearchHit.order(apps, "tidal").map { it.tag })
        assertEquals(listOf("qobuz", "tidal"), AppSearchHit.order(apps, null).map { it.tag })
        assertEquals("tidal", AppMenu.parse(JSONObject("""{"rows":[],"tag":"tidal"}""")).tag)
    }
}
