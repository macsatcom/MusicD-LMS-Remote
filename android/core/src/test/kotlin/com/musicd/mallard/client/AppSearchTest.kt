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

    @Test fun `a service's artists lead its section, and their folder and the albums' aren't rows too (item 99)`() {
        val h = AppSearchHit.parse(JSONObject("""{"tag":"tidal","name":"TIDAL","menu":{"rows":[{"kind":"node","title":"Everything","go":"e"},
            {"kind":"node","title":"Artists","go":"fa"},{"kind":"node","title":"Albums","go":"fb"}]},
            "albums":{"title":"Albums","go":"fb","rows":[{"kind":"playable","title":"Carmina Burana","album_page":true,"go":"c"}]},
            "artists":{"title":"Artists","go":"fa","rows":[{"kind":"node","title":"Carl Orff","go":"o","image_key":"url-o"},{"kind":"node","title":"Gone"}]}}"""))!!
        assertEquals(listOf("Carl Orff"), h.artists.map { it.title })
        assertEquals(listOf("Carmina Burana"), h.albums.map { it.title })
        assertEquals(listOf("Everything", "Albums"), h.folders.map { it.title })
        assertEquals(false, AppSearchHit.parse(JSONObject("""{"tag":"q","name":"Q","menu":{"rows":[{"kind":"node","title":"X","go":"x"}]},"artists":{"title":null,"go":null,"rows":[{"kind":"node","title":"A","go":"a"}]}}"""))!!.empty)
    }

    @Test fun `a Qobuz or TIDAL album offers no plugin More, any other plugin's album does (item 102)`() {
        val base = AppRow("playable", "Album", "Artist", null, null, go = "g", more = "m", albumPage = true)
        assertEquals(true, base.copy(service = "qobuz").streamingAlbum)
        assertEquals(true, base.copy(url = "tidal://album:1").streamingAlbum)
        assertEquals(true, base.copy(url = "WIMP://album:1").streamingAlbum)
        assertEquals(false, base.streamingAlbum)
        assertEquals(false, base.copy(service = "qobuz", albumPage = false).streamingAlbum)
    }
}
