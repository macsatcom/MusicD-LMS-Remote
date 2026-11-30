package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/** The server's /api/streaming/library answers (lib/streaminglib.js) and the words both apps show. */
class ServiceLibraryTest {
    @Test fun `an album its service hasn't, one it has, one of no service`() {
        val out = ServiceLibrary.parse(JSONObject("""{"service":"tidal","name":"TIDAL","in_library":false,"can_change":true}"""))
        assertEquals("Add to TIDAL library", out.menuWords)
        assertEquals(AlbumHeart.ADD, AlbumHeart.of(out.service, out.inLibrary, false))
        val inIt = ServiceLibrary.parse(JSONObject("""{"service":"qobuz","name":"Qobuz","in_library":true,"can_change":true,"ok":true}"""))
        assertEquals("Remove from Qobuz library", inIt.menuWords)
        assertEquals("Added to your Qobuz library", inIt.said())
        assertEquals(AlbumHeart.HEART, AlbumHeart.of(inIt.service, inIt.inLibrary, false))
        val none = ServiceLibrary.parse(JSONObject("""{"service":null,"in_library":null,"can_change":false}"""))
        assertFalse(none.known); assertNull(none.menuWords)
    }

    @Test fun `refs, a library album, a TIDAL row by its url, none for a row without one`() {
        assertEquals("offset=4", ServiceLibraryRef.query(ServiceLibraryRef.library(4)))
        val row = AppRow("playable", "Kid A", "Radiohead", null, null, url = "tidal://album:123")
        assertEquals("url=tidal%3A%2F%2Falbum%3A123&title=Kid+A&artist=Radiohead", ServiceLibraryRef.query(ServiceLibraryRef.app(row)!!))
        assertNull(ServiceLibraryRef.app(row.copy(url = null)))
        // Qobuz's rows through Apps have no url: the server names their service (lib/appalbums.js withService)
        assertEquals("service=qobuz&title=Kid+A&artist=Radiohead", ServiceLibraryRef.query(ServiceLibraryRef.app(row.copy(url = null, service = "qobuz"))!!))
    }
}
