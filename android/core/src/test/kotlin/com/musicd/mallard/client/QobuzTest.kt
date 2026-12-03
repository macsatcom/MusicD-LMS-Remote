package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Browse Qobuz as the server's /api/qobuz routes answer, and the page's words. */
class QobuzTest {
    @Test fun `the services, or null while the server doesn't know yet (item 57)`() {
        val s = servicesOf(JSONObject("""{"services":[{"tag":"qobuz","name":"Qobuz","usable":true},{"tag":"tidal","name":"TIDAL","usable":false,"notice":"Not signed in"}],"connected":true,"known":true}"""))!!
        assertEquals(listOf("qobuz", "tidal"), s.map { it.tag }); assertTrue(s[0].usable); assertEquals("Not signed in", s[1].notice)
        assertEquals(null, servicesOf(JSONObject("""{"services":[],"connected":true,"known":false}""")))
        assertEquals(null, servicesOf(JSONObject("""{"services":[],"connected":false}""")))
        assertEquals(emptyList<Service>(), servicesOf(JSONObject("""{"services":[]}""")))   // an older server: its answer as it is
    }

    @Test fun `a level of nodes and albums`() {
        val l = QobuzLevel.parse(JSONObject("""{"title":"Browse Qobuz","total":2,"start":0,"notice":null,"items":[
            {"kind":"node","item_id":"0.1","title":"New releases"},
            {"kind":"album","token":"t1","title":"Tungl","subtitle":"Eivør","source":"qobuz","image_key":"url-x","can_queue":true,"can_favorite":true,"fav_key":"k"}]}"""))
        assertTrue(l.items[0].node); assertEquals("0.1", l.items[0].itemId)
        assertFalse(l.items[1].node); assertEquals("t1", l.items[1].token); assertEquals("url-x", l.items[1].imageKey); assertTrue(l.items[1].canFavorite)
        assertEquals(null, l.notice)
    }

    @Test fun `an album's tracks and favourite`() {
        val a = QobuzAlbum.parse(JSONObject("""{"favorite":true,"can_favorite":true,"tracks":[{"title":"A","artist":"B","duration":201.5,"token":"tt","can_queue":false}],"notice":null}"""))
        assertTrue(a.favorite); assertEquals(201.5, a.tracks[0].duration!!, 0.0); assertFalse(a.tracks[0].canQueue)
        assertEquals("✓ In Qobuz", QobuzWords.favourite(true)); assertEquals("＋ Add to Qobuz", QobuzWords.favourite(false))
        assertEquals("Queued → Kitchen", QobuzWords.played("queue", "Kitchen"))
    }

    @Test fun `an album the library has carries its offset, any other opens as the album page`() {
        val l = QobuzLevel.parse(JSONObject("""{"title":"New releases","total":2,"start":0,"items":[
            {"kind":"album","token":"t1","title":"Mezzanine","subtitle":"Massive Attack (1998)","image_key":"mz","can_queue":true,"can_favorite":true,"album_offset":4,"year":1998},
            {"kind":"album","token":"t2","title":"Tungl","subtitle":"Eivør (2026)","image_key":"url-x","can_queue":false,"can_favorite":true}]}"""))
        assertEquals(4L, l.items[0].albumOffset)
        assertEquals(null, l.items[1].albumOffset)
        val r = l.items[1].asAlbumRow()
        assertEquals("Eivør", r.subtitle); assertEquals(2026, r.year); assertEquals("album-page", r.tap)
        assertEquals("Eivør", r.aboutArtist)
        assertEquals("play_now" to "t2", QobuzTokens.split(r.play!!))
        assertEquals(null, r.add)
        assertEquals("queue" to "t1", QobuzTokens.split(l.items[0].asAlbumRow().add!!))
        assertEquals("play_now" to "plain", QobuzTokens.split("plain"))
    }

    @Test fun `an album's tracks as the album page's rows`() {
        val m = QobuzAlbum.parse(JSONObject("""{"favorite":false,"tracks":[{"title":"A","artist":"B","duration":1,"token":"x:1","can_queue":true}],"notice":null}""")).asMenu("Tungl")
        assertEquals(listOf("A"), m.rows.map { it.title })
        assertEquals("play_now" to "x:1", QobuzTokens.split(m.rows[0].play!!))
        assertEquals("queue" to "x:1", QobuzTokens.split(m.rows[0].add!!))
    }

    @Test fun `Back from an album another screen opened goes back to that screen (item 150)`() {
        assertEquals(QobuzBack.Step.LEAVE, QobuzBack.step(albumShown = true, alone = true, depth = 1))         // a Smart Pick's album: back to Smart Picks
        assertEquals(QobuzBack.Step.CLOSE_ALBUM, QobuzBack.step(albumShown = true, alone = false, depth = 3))  // an album tapped while browsing: the level under it
        assertEquals(QobuzBack.Step.UP_A_LEVEL, QobuzBack.step(albumShown = false, alone = false, depth = 2))
        assertEquals(QobuzBack.Step.LEAVE, QobuzBack.step(albumShown = false, alone = false, depth = 1))
    }
}
