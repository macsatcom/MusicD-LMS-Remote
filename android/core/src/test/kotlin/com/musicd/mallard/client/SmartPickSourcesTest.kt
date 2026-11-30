package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Smart Picks from every source and its adding (bug-list items 31 and 34), as the server answers them. */
class SmartPickSourcesTest {
    @Test fun aPickCarriesItsServiceAndItsAlbumsUrl() {
        val p = Pick.parse(JSONObject("""{"artist":"Eivør","album":"Tungl","service":"tidal","url":"tidal://album:42","added":false}"""))
        assertEquals("tidal", p.service)
        assertEquals("tidal://album:42", p.url)
        assertEquals("tidal", p.source)
        val old = Pick.parse(JSONObject("""{"artist":"A","album":"B","service":"qobuz"}"""))
        assertNull(old.url)
    }

    @Test fun todaysPicksSayWhetherListenLaterIsThere() {
        assertTrue(SmartPicks.parse(JSONObject("""{"day":"d","picks":[],"later":true}""")).later)
        assertFalse(SmartPicks.parse(JSONObject("""{"day":"d","picks":[]}""")).later)
    }

    @Test fun aPicksAlbumPageIsQobuzsCatalogueAlbumOrTheAppsOwnAlbumRow() {
        val tidal = PickPage.parse(JSONObject("""{"app":{"kind":"playable","title":"Tungl","subtitle":"Eivør","go":"g1","play":"p1","album_page":true,"url":"tidal://album:42"}}"""))
        assertNull(tidal.qobuz)
        assertEquals("g1", tidal.app?.go)
        assertTrue(tidal.app?.albumPage == true)
        val qobuz = PickPage.parse(JSONObject("""{"album":{"kind":"album","token":"t1","title":"Slør","subtitle":"Eivør (2015)","source":"qobuz"}}"""))
        assertNull(qobuz.app)
        assertEquals("Slør", qobuz.qobuz?.title)
    }

    @Test fun theAutoAddChoicesOfferListenLaterOnlyWhileItsPluginIsThere() {
        assertEquals(listOf("off", "library"), SetupSettings.addTo(false, "off").map { it.value })
        assertEquals(listOf("off", "library", "later"), SetupSettings.addTo(true, "off").map { it.value })
        // chosen once and the plugin gone since: still shown, so the setting reads as it is
        assertEquals(listOf("off", "library", "later"), SetupSettings.addTo(false, "later").map { it.value })
        assertEquals("The genre picks will go on Listen Later", SetupSettings.addToSaid("later"))
        assertEquals("All six picks will ask before adding", SetupSettings.addToSaid("off"))
    }
}
