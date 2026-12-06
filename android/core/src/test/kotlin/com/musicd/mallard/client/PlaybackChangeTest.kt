package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** A request that changes what plays makes the screens ask again at once (the owner: heard before it was shown). */
class PlaybackChangeTest {
    @After fun off() { PlaybackChange.listener = null }

    @Test fun `every way of starting music changes what plays`() {
        for (p in listOf("/api/play", "/api/play-track", "/api/play-tracks", "/api/play-multi", "/api/play-from-here", "/api/play-unheard",
            "/api/playlist/play", "/api/playlist/play-track", "/api/qobuz/play", "/api/smart-picks/play", "/api/apps/act", "/api/tags/play",
            "/api/control", "/api/seek", "/api/radio", "/api/queue/remove", "/api/queue/move", "/api/queue/clear", "/api/queue/again", "/api/transfer-zone", "/api/pause-all",
            "/api/lms/player/aa%3Abb/mode", "/api/lms/player/aa%3Abb/power", "/api/play?zone=x"))
            assertTrue(p, PlaybackChange.changes(p))
    }

    @Test fun `what doesn't change what plays asks nothing (a playlist edited is not a playlist played)`() {
        for (p in listOf("/api/playlists/add", "/api/playlists/delete", "/api/volume", "/api/mute-all", "/api/favourites/toggle",
            "/api/lms/player/aa%3Abb/pref/digitalVolumeControl", "/api/lms/player/aa%3Abb/name", "/api/diagnostics/app", "/api/reindex"))
            assertFalse(p, PlaybackChange.changes(p))
    }

    @Test fun `a play the server accepted tells the screens once, and a refused one, a volume or a read tells nothing`() {
        var told = 0
        PlaybackChange.listener = { told++ }
        val c = ServerClient(ServerAddress("h", 3390), transport = object : Transport {
            override fun json(method: String, path: String, body: JSONObject?, timeout: Int): JSONObject =
                if (body?.optBoolean("refuse") == true) throw ServerClient.ServerException(409, "No") else JSONObject()
            override fun bytes(path: String, timeout: Int) = ByteArray(0)
        })
        c.playAlbum(3, "aa:bb", "play_now")
        assertEquals(1, told)
        runCatching { c.post("/api/play", JSONObject().put("refuse", true)) }
        c.post("/api/volume", JSONObject())
        c.getJson("/api/zone-state?zone=aa")
        assertEquals(1, told)
    }
}
