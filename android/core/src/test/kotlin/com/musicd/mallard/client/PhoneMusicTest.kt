package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Music on device (bug-list item 47): the phone's own albums as the lists and the album page read them. */
class PhoneMusicTest {
    private val tapes = PhoneAlbum("ab12", "Home Tapes", "Me", 2020, true, listOf(PhoneTrack("One", "Me", 61.0, "flac", 96000, 24), PhoneTrack("Two", "You", 90.0, "flac", 96000, 24)))

    @Test fun aTileIsItsOwnPlaceBelowTheServersOffsetsWithItsCoverAndBadge() {
        val t = PhoneMusic.summary(tapes, 2)
        assertEquals(-3L, t.offset)
        assertEquals("phone-ab12", t.imageKey)
        assertEquals("local", t.source)
        assertEquals("24/96", t.quality)
        assertTrue(t.hires)
        assertEquals("ab12", PhoneMusic.keyOf(listOf(tapes, tapes, tapes), -3L))
        assertNull(PhoneMusic.keyOf(listOf(tapes), -3L))
        assertNull(PhoneMusic.summary(tapes.copy(hasArt = false), 0).imageKey)
    }

    @Test fun itsPageHasNoServerOffsetAndEachTrackItsPlace() {
        val a = PhoneMusic.view(tapes)
        assertEquals(-1L, a.album.offset)
        assertEquals(listOf(-1L, -2L), a.tracks.map { it.id })
        assertEquals(listOf("One", "Two"), a.tracks.map { it.title })
        assertEquals("You · 1:30", a.tracks[1].subtitle)
        assertEquals(listOf("Me"), a.artists)
        assertEquals(listOf("play_next"), a.actions.map { it.kind })   // ⋯'s Play next, as the server's page (item 171)
    }

    @Test fun theBadgeSaysTheDepthOfALosslessFileAndTheFormatOfALossyOne() {
        assertEquals("MP3", PhoneMusic.quality(PhoneAlbum("x", "", "", null, false, listOf(PhoneTrack("", "", 1.0, "mp3", 44100, 0)))))
        assertEquals("16/44.1", PhoneMusic.quality(PhoneAlbum("x", "", "", null, false, listOf(PhoneTrack("", "", 1.0, "flac", 44100, 16)))))
        assertFalse(PhoneMusic.hires(PhoneAlbum("x", "", "", null, false, listOf(PhoneTrack("", "", 1.0, "flac", 44100, 16)))))
        assertNull(PhoneMusic.quality(PhoneAlbum("x", "", "", null, false, emptyList())))
    }

    @Test fun theFolderSaysWhatItHoldsOrWhyNot() {
        val at = { t: Long -> "T$t" }
        assertEquals("1 album · 12 tracks · read T5", LocalFolder.state(LocalFolder("Music", 1, 12, false, 5, true, null), at))
        assertEquals("2 albums · 1 track · read never", LocalFolder.state(LocalFolder("Music", 2, 1, false, 0, true, null), at))
        assertEquals("Reading the folder…", LocalFolder.state(LocalFolder("Music", 2, 1, true, 0, false, null), at))
        assertEquals("Not reachable right now — its card may be out", LocalFolder.state(LocalFolder("Music", 2, 1, false, 0, false, null), at))
    }
}
