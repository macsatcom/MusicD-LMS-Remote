package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/** The screens show this phone's own player for its room (items 107-108). */
class PhoneOwnTest {
    private val lyrion = NowPlayingView("This phone", "Song A", "Artist", "Album", "abc", true, 10.0, 200.0, true, true, 1_000)

    @Test fun `silent while Lyrion says playing - the play button, at the phone's place`() {
        val v = PhoneOwn(playing = false, positionMs = 61_500, atMs = 5_000, lengthMs = 240_000).over(lyrion)!!
        assertFalse(v.playing)
        assertEquals(61.5, v.seekSeconds, 0.001)
        assertEquals(240.0, v.lengthSeconds!!, 0.001)
        assertEquals("Song A", v.title)
        assertEquals(61.5, v.position(9_000), 0.001)   // not playing: the clock doesn't move it
    }

    @Test fun `playing on from the cache - that track's names, not Lyrion's last`() {
        val v = PhoneOwn(true, 2_000, 5_000, 180_000, AheadTrack("199605", "Song B", "Artist 2", "Album 2")).over(lyrion)!!
        assertEquals("Song B", v.title); assertEquals("Artist 2", v.artist); assertEquals("Album 2", v.album)
        assertNull(v.imageKey); assertEquals(199605L, v.trackId)
        assertEquals(PhoneOwn(true, 0, 0, null, AheadTrack("qobuz-1")).over(null)!!.title, "Next track")
    }

    @Test fun `no answer and nothing of its own - nothing`() {
        assertNull(PhoneOwn(false, 0, 0, null).over(null))
    }

    @Test fun `a tap on this phone acts on it, and Lyrion is told the concrete command`() {
        val sent = mutableListOf<String>()
        val c = ServerClient(ServerAddress("h", 3390), transport = object : Transport {
            override fun json(method: String, path: String, body: org.json.JSONObject?, timeout: Int): org.json.JSONObject { sent += "$path ${body?.optString("command")}"; return org.json.JSONObject() }
            override fun bytes(path: String, timeout: Int) = ByteArray(0)
        })
        ThisPhone.transport = { zone, _ -> if (zone == "02:6d:aa") "play" else null }
        try {
            c.control("02:6d:aa", "playpause")
            c.control("00:04:20", "playpause")
        } finally { ThisPhone.transport = null }
        assertEquals(listOf("/api/control play", "/api/control playpause"), sent)
    }
}
