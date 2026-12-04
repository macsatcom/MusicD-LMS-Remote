package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Downloads (item 172): a library album's files kept on the phone, shown and played as the server's. */
class DownloadsTest {
    private val page = JSONObject().put("album", JSONObject().put("offset", 42).put("title", "Blue").put("subtitle", "Joni Mitchell")
        .put("image_key", "abc").put("quality", "24/96").put("hires", true).put("year", 1971).put("genres", JSONArray().put("Folk")))
        .put("tracks", JSONArray().put(JSONObject().put("title", "All I Want").put("track_id", 0)).put(JSONObject().put("title", "My Old Man").put("track_id", 1)))
        .put("actions", JSONArray().put(JSONObject().put("kind", "play_now").put("title", "Play now")))
        .put("versions", JSONArray().put(JSONObject().put("offset", 7)))
    private val blue = DownloadAlbum(Downloads.idOf("Blue", "Joni Mitchell"), 42, "Blue", "Joni Mitchell", Downloads.ORIGINAL, Downloads.DONE,
        hasCover = true, page = page, tracks = listOf(DownloadTrack(0, "11", "01 All I Want.flac", "d1", 30_000_000, true),
            DownloadTrack(1, "12", "02 My Old Man.flac", "d2", 25_000_000, true)))

    private fun lib(offset: Long, source: String? = null) = AlbumSummary(offset, "Blue", "Joni Mitchell", null, null, null, null, source)

    @Test fun onlyTheLibrarysOwnFilesCanBeDownloadedNeverAServices() {
        assertNull(Downloads.why(lib(42)))
        assertNotNull(Downloads.why(lib(42, "qobuz")))
        assertNotNull(Downloads.why(lib(42, "tidal")))
        assertNotNull(Downloads.why(lib(-3)))
    }

    @Test fun anAlbumsIdIsItsTitleAndArtistSoARescanKeepsIt() {
        assertEquals(Downloads.idOf("Blue", "Joni Mitchell"), Downloads.idOf("Blue", "Joni Mitchell"))
        assertTrue(Downloads.idOf("Blue", "Joni Mitchell").matches(Regex("[0-9a-f]{16}")))
        assertTrue(Downloads.idOf("Blue", "Joni Mitchell") != Downloads.idOf("Blue", "Someone Else"))
    }

    @Test fun whatIsKeptReadsBackTheSame() {
        val back = DownloadAlbum.parse(JSONObject(blue.json().toString()))!!
        assertEquals(blue.copy(page = null), back.copy(page = null))
        assertEquals("Blue", back.page!!.getJSONObject("album").getString("title"))
        assertNull(DownloadAlbum.parse(JSONObject().put("id", "../etc")))
        assertEquals(Downloads.QUEUED, DownloadAlbum.parse(JSONObject().put("id", blue.id).put("state", "weird"))!!.state)
    }

    @Test fun everyTrackMustBeAFileOfTheLibrary() {
        fun item(id: String) = PhoneItem(id, "t", "a", "Blue")
        assertEquals(listOf("11", "12"), Downloads.ids(2, listOf(item("11"), item("12"))))
        assertNull(Downloads.ids(2, listOf(item("11"), item("qobuz-5"))))
        assertNull(Downloads.ids(2, listOf(item("11"))))
        assertNull(Downloads.ids(0, emptyList()))
    }

    @Test fun namesAreSafeInAnyFolder() {
        assertEquals("AC_DC - Back in Black", Downloads.folderName("AC/DC", "Back in Black"))
        assertEquals("07 What_ Now.flac", Downloads.fileName(7, null, "What? Now", "flac"))
        assertEquals("2-03 Song.opus", Downloads.fileName(3, 2, "Song", "opus"))
        assertEquals("_", Downloads.safe("..."))
        assertEquals("flac", Downloads.extOf("audio/flac", false))
        assertEquals("m4a", Downloads.extOf("audio/mp4; codecs=alac", false))
        assertEquals("opus", Downloads.extOf("audio/flac", true))
    }

    @Test fun itsTileSitsInItsOwnRangeWithItsOwnCover() {
        val t = Downloads.summary(blue, 2)
        assertEquals(Downloads.BASE - 2, t.offset)
        assertEquals("dl-${blue.id}", t.imageKey)
        assertEquals("24/96", t.quality)
        assertTrue(t.hires)
        assertNull(t.source)
        assertEquals("Opus", Downloads.summary(blue.copy(form = Downloads.OPUS), 0).quality)
        assertEquals(blue.id, Downloads.idAt(listOf(blue, blue, blue), Downloads.BASE - 2))
        assertNull(Downloads.idAt(listOf(blue), -1))
        assertNull(Downloads.idAt(listOf(blue), 5))
        assertNull(Downloads.idAt(listOf(blue), ListenLaterRow.APP_BASE))
    }

    @Test fun itsPageIsTheServersPagePlayedOnThePhone() {
        val v = Downloads.view(blue)
        assertEquals(-1L, v.album.offset)
        assertEquals("dl-${blue.id}", v.album.imageKey)
        assertEquals(listOf("Folk"), v.genres)
        assertEquals(listOf("All I Want", "My Old Man"), v.tracks.map { it.title })
        assertEquals(listOf("play_next"), v.actions.map { it.kind })
        assertEquals("Opus", Downloads.view(blue.copy(form = Downloads.OPUS)).album.quality)
        assertTrue(page.has("versions"))
    }

    @Test fun theWordsFollowItsState() {
        assertEquals("Download", Downloads.menuWords(null))
        assertEquals("Remove download", Downloads.menuWords(blue))
        val going = blue.copy(state = Downloads.DOWNLOADING, tracks = listOf(blue.tracks[0], blue.tracks[1].copy(done = false)))
        assertEquals("Downloading… 1/2", Downloads.menuWords(going))
        assertEquals("↓ 1/2", Downloads.badge(going))
        assertNull(Downloads.badge(blue))
        assertEquals("1 album · 55 MB", Downloads.line(listOf(blue)))
        assertEquals("1 album · 55 MB · 1 on the way", Downloads.line(listOf(blue, going.copy(tracks = emptyList()))))
        assertEquals("1.2 GB", Downloads.size(1_200_000_000))
    }
}
