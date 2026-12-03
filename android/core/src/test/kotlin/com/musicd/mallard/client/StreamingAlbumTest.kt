package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.Locale

/** A Qobuz or TIDAL album's page says what the library page says (item 137): its facts, each track's artist only and its length. */
class StreamingAlbumTest {
    private val album = AppRow("playable", "Pocket Full Of Kryptonite (Hi-Res)", "Spin Doctors (1991)", null, null, albumPage = true, service = "qobuz")
    private fun track(t: String, sub: String?) = AppRow("playable", t, sub, null, null, play = "p")

    @Test fun `a track's line is its artist where it isn't the album's, never the album's name`() {
        assertNull(AppAlbumFacts.trackLine(track("Two Princes", "Spin Doctors - Pocket Full Of Kryptonite"), album))
        assertNull(AppAlbumFacts.trackLine(track("Two Princes", "Spin Doctors – Pocket Full Of Kryptonite (Hi-Res)"), album))
        assertNull(AppAlbumFacts.trackLine(track("Two Princes", "Spin Doctors"), album))
        assertEquals("Spin Doctors feat. Biz Markie", AppAlbumFacts.trackLine(track("Off My Line", "Spin Doctors feat. Biz Markie - Pocket Full Of Kryptonite"), album))
        assertEquals("Sigur Rós", AppAlbumFacts.trackLine(track("Untitled #1", "Sigur Rós - ( ) (2022 Remaster)"), AppRow("playable", "( ) (2022 Remaster)", "Various", null, null)))
        assertEquals("Jay-Z", AppAlbumFacts.trackLine(track("x", "Jay-Z"), album))
    }

    @Test fun `each track its length, by place, else by title`() {
        val rows = listOf(AppRow("text", "Disc 1", null, null, null), track("Jimmy Olsen's Blues", null), track("What Time Is It?", null))
        assertEquals(listOf(null, "4:05", "2:58"), AppAlbumFacts.lengths(rows, listOf(StreamingTrack("Jimmy Olsen's Blues", 245.0), StreamingTrack("What Time Is It?", 178.6))))
        assertEquals(listOf(null, null, "2:58"), AppAlbumFacts.lengths(rows, listOf(StreamingTrack("What time is it", 178.6))))
    }

    @Test fun `the answer read as the library page writes it`() {
        val a = StreamingAlbum.parse(JSONObject("""{"service":"qobuz","released":"1991-08-27","year":1991,"quality":"24/96","hires":true,"length":2862,"genre":"Rock","offset":4,
            "tracks":[{"title":"Two Princes","duration":256},{"title":"x","duration":null}]}"""))
        assertEquals("27 August 1991", a.date(Locale.UK))
        assertEquals("47:42", a.lengthText)
        assertEquals("24/96", a.quality); assertEquals(true, a.hires); assertEquals("Rock", a.genre); assertEquals(4L, a.offset)
        assertEquals(listOf(256.0, null), a.tracks.map { it.duration })
        val bare = StreamingAlbum.parse(JSONObject("""{"service":"tidal","year":1991,"offset":null,"genre":null,"tracks":[]}"""))
        assertEquals("1991", bare.date(Locale.UK)); assertEquals("", bare.lengthText); assertNull(bare.genre); assertNull(bare.offset); assertNull(bare.quality)
    }
}
