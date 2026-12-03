package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** An artist's albums on the services and an album's versions (bug-list items 32 and 33), as the server answers them. */
class DiscographyTest {
    @Test fun anArtistsAlbumsOnTheServicesAreTheirPluginRows() {
        val d = ArtistDiscography.parse(JSONObject("""{"heading":"More on Qobuz and TIDAL","albums":[
            {"kind":"playable","title":"Heligoland","subtitle":"Massive Attack","year":2010,"go":"g1","album_page":true,"service":"qobuz"},
            {"kind":"playable","title":"Kid A","subtitle":"Radiohead","go":"g2","album_page":true,"url":"tidal://album:42","service":"tidal"}]}"""))
        assertEquals("More on Qobuz and TIDAL", d.heading)
        assertEquals(listOf("qobuz", "tidal"), d.albums.map { it.service })
        assertEquals(2010, d.albums[0].year)
        // ＋ names each to the server (item 30): Qobuz's by its names, TIDAL's by its url
        assertEquals("qobuz", ServiceLibraryRef.app(d.albums[0])?.get("service"))
        assertEquals("tidal://album:42", ServiceLibraryRef.app(d.albums[1])?.get("url"))
    }

    @Test fun versionsAreTheLibrarysThenTheServicesEachWithItsSourceAndItsControl() {
        val v = AlbumVersion.list(JSONObject("""{"versions":[
            {"kind":"library","album":{"offset":1,"title":"Mezzanine","subtitle":"Massive Attack","year":1998},"label":"1998 release","source":"library","current":true},
            {"kind":"library","album":{"offset":5,"title":"Mezzanine [Deluxe]","subtitle":"Massive Attack"},"label":"Deluxe","source":"qobuz"},
            {"kind":"service","row":{"kind":"playable","title":"Mezzanine (2018 Remaster)","subtitle":"Massive Attack","year":2018,"go":"g","album_page":true,"url":"tidal://album:7","service":"tidal"},"label":"2018 Remaster","source":"tidal"}]}"""))
        assertEquals(listOf("Your files", "Qobuz", "TIDAL"), v.map { it.from })
        assertTrue(v[0].current)
        assertNull("the library's own files: no ＋ or −", v[0].ref)
        assertEquals("5", v[1].ref?.get("offset")); assertTrue("added from Qobuz: −", v[1].inService)
        assertEquals("tidal://album:7", v[2].ref?.get("url")); assertFalse("TIDAL's the library hasn't: ＋", v[2].inService)
        assertEquals(2018, v[2].year)
    }

    @Test fun oneTilePerAlbumTheMainCopyMarkedAndATileSaysItsVersions() {   // item 64
        val v = AlbumVersion.list(JSONObject("""{"versions":[
            {"kind":"library","album":{"offset":1,"title":"Mezzanine","subtitle":"Massive Attack"},"label":"1998 release","source":"library","current":true},
            {"kind":"library","album":{"offset":2,"title":"Mezzanine","subtitle":"Massive Attack","quality":"24/96"},"label":"1998 release","source":"qobuz","main":true}]}"""))
        assertFalse(v[0].main); assertTrue(v[1].main)
        val tile = AlbumSummary.parse(JSONObject("""{"offset":2,"title":"Mezzanine","subtitle":"Massive Attack","versions":3}"""))
        assertEquals(3, tile.versions)
        val page = Album.parse(JSONObject("""{"album":{"offset":1,"title":"Mezzanine","subtitle":"Massive Attack","main":false},"tracks":[]}"""))
        assertFalse("another copy: ⋯ offers Make this the main version", page.mainVersion)
        assertTrue("a server that doesn't say: the main", Album.parse(JSONObject("""{"album":{"offset":1,"title":"X","subtitle":"Y"},"tracks":[]}""")).mainVersion)
    }

    @Test fun `a version says whether its service has it, as the plugin read it now (item 140)`() {
        val v = AlbumVersion.list(JSONObject("""{"versions":[
            {"kind":"service","source":"qobuz","label":"Deluxe","row":{"title":"ELP (Deluxe)","subtitle":"ELP (1970)","service":"qobuz","kind":"playable","album_page":true},"in_service":true},
            {"kind":"service","source":"qobuz","label":"Remaster","row":{"title":"ELP (Remaster)","subtitle":"ELP (1970)","service":"qobuz","kind":"playable","album_page":true},"in_service":false},
            {"kind":"service","source":"tidal","label":"1970 release","row":{"title":"ELP","subtitle":"ELP","service":"tidal","url":"tidal://album:7","kind":"playable","album_page":true}}]}"""))
        assertTrue("added to Qobuz here, not yet in Lyrion's library: in it", v[0].inService)
        assertFalse("not in Qobuz's favourites: +", v[1].inService)
        assertFalse("the plugin couldn't say: a service's version, +", v[2].inService)
    }
}
