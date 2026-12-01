package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The phone's own player away from home, as /api/phone/hello answers, the stream is asked for and the relay commands it. */
class PhonePlayerTest {
    @Test fun `hello, and each track as the file or its Opus`() {
        val h = PhoneHello.parse(JSONObject("""{"player_id":"02:6d:aa:bb:cc:dd","name":"Pixel 8","away":true}"""))
        assertEquals("02:6d:aa:bb:cc:dd", h.playerId); assertTrue(h.away)
        assertEquals("/api/phone/events?player_id=02%3A6d%3Aaa%3Abb%3Acc%3Add", PhoneStream.eventsPath(h.playerId))
        assertEquals("/api/phone/track?player_id=x&seq=7", PhoneStream.trackPath("x", 7))
        assertEquals("/api/phone/track?player_id=x&seq=7&q=opus", PhoneStream.trackPath("x", 7, opus = true))
    }

    @Test fun `a track by id, and its name in the phone's cache`() {
        assertEquals("/api/phone/file?id=42&q=opus", PhoneStream.filePath("42", opus = true))
        assertEquals("/api/phone/file?id=42", PhoneStream.filePath("42", opus = false))
        assertEquals("t42:opus", PhoneStream.cacheKey("/api/phone/file?id=42&q=opus"))
        assertEquals("t42:orig", PhoneStream.cacheKey("/api/phone/file?id=42"))
        assertNull(PhoneStream.cacheKey("/api/phone/track?player_id=x&seq=7"))   // the player's one-off bytes: not kept
        assertEquals("42", RelayCommand.parse("""{"cmd":"add","seq":1,"track_id":"42"}""")!!.trackId)
        assertNull(RelayCommand.parse("""{"cmd":"add","seq":1,"track_id":null}""")!!.trackId)
    }

    @Test fun `a Qobuz or TIDAL track kept ahead as a file's is (item 59), nothing else`() {
        assertEquals("tqobuz-123456:orig", PhoneStream.cacheKey(PhoneStream.filePath("qobuz-123456", opus = false)))
        assertEquals("ttidal-77:opus", PhoneStream.cacheKey(PhoneStream.filePath("tidal-77", opus = true)))
        assertEquals("qobuz-123456", RelayCommand.parse("""{"cmd":"add","seq":1,"track_id":"qobuz-123456"}""")!!.trackId)
        assertNull(RelayCommand.parse("""{"cmd":"add","seq":1,"track_id":"spotify-1"}""")!!.trackId)
        assertNull(PhoneStream.cacheKey("/api/phone/file?id=qobuz-x"))
    }

    @Test fun `two choices, and Opus only away (at home always the file)`() {
        assertEquals(listOf("opus", "exact"), PhoneStream.QUALITIES.map { it.first })
        assertEquals("opus", PhoneStream.quality(null)); assertEquals("opus", PhoneStream.quality("flac")); assertEquals("exact", PhoneStream.quality("exact"))
        assertTrue(PhoneStream.opus(away = true, q = "opus"))
        assertFalse(PhoneStream.opus(away = false, q = "opus"))
        assertFalse(PhoneStream.opus(away = true, q = "exact"))
    }

    @Test fun `the relay's commands, and nothing else`() {
        val add = RelayCommand.parse("""{"cmd":"add","seq":3,"mime":"audio/flac","fresh":true,"play":true,"gain_db":-6.02}""")!!
        assertEquals(3, add.seq); assertEquals("audio/flac", add.mime); assertTrue(add.fresh); assertTrue(add.play)
        assertEquals(-6.02, add.gainDb!!, 1e-9)
        assertNull(RelayCommand.parse("""{"cmd":"add","seq":5,"gain_db":null}""")!!.gainDb)
        assertFalse(RelayCommand.parse("""{"cmd":"add","seq":4,"fresh":false}""")!!.fresh)
        assertEquals("drop", RelayCommand.parse("""{"cmd":"drop","seq":2}""")!!.cmd)
        for (c in listOf("stop", "pause", "resume")) assertEquals(c, RelayCommand.parse("""{"cmd":"$c"}""")!!.cmd)
        assertEquals("Lyrion sent no audio", RelayCommand.parse("""{"cmd":"say","text":"Lyrion sent no audio"}""")!!.text)   // the recovery's words
        assertNull(RelayCommand.parse("""{"cmd":"say","text":" "}"""))   // nothing to say
        assertNull(RelayCommand.parse("""{"cmd":"add"}"""))          // a track needs its number
        assertNull(RelayCommand.parse("""{"cmd":"format"}"""))       // not a command the phone knows
        assertNull(RelayCommand.parse("not json"))
        assertNull(RelayCommand.parse("""{"cmd":"volume","db":-6.02}"""))   // LMS's volume isn't the phone's
    }

    @Test fun `Mallard in Lyrion plays every track by its id, a part-way start only into a whole file`() {
        fun add(j: String) = RelayCommand.parse(j)!!
        val fresh = add("""{"cmd":"add","seq":4,"fresh":true,"play":false,"track_id":"qobuz-3131931","start_ms":202784,"ready":false}""")
        assertEquals(202784L, fresh.startMs)
        assertEquals("qobuz-3131931", fresh.byId(held = true))   // the owner's pause: the phone holds it whole, so from its cache
        assertNull(fresh.byId(held = false))                     // still being made, nowhere to seek: the player's bytes
        assertEquals("qobuz-3131931", add("""{"cmd":"add","seq":4,"fresh":true,"track_id":"qobuz-3131931","start_ms":5000,"ready":true}""").byId(held = false))
        val next = add("""{"cmd":"add","seq":5,"fresh":false,"track_id":"77","start_ms":0,"ready":false}""")
        assertEquals("77", next.byId(held = false))               // not held yet: from the plugin as it is made
        assertNull(add("""{"cmd":"add","seq":5,"fresh":false,"track_id":"77","start_ms":9000,"ready":true}""").byId(held = true))
        assertNull(add("""{"cmd":"add","seq":6,"fresh":true,"track_id":null,"start_ms":0,"ready":false}""").byId(held = false))
    }

    @Test fun `the Docker server's adds keep its rule, by id only when held`() {
        val a = RelayCommand.parse("""{"cmd":"add","seq":1,"fresh":true,"track_id":"42"}""")!!
        assertEquals(false, a.plugin)
        assertEquals(0L, a.startMs)
        assertNull(a.byId(held = false))
        assertEquals("42", a.byId(held = true))
    }
}
