package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Away the phone owns its queue (item 143): the plugin's list read, Lyrion's levelling, and the screens answered from it. */
class OwnQueueTest {
    private fun t(n: Int, offset: Long? = 7, gain: GainFacts? = GainFacts(track = -3.0, trackPeak = 0.9, album = -6.0, albumPeak = 0.95), id: String = (100 + n).toString()) =
        PhoneItem(id, "Song $n", "Artist", "Album", 200.0, n, 1, "c$n", offset, gain)

    @Test fun `the plugin's list - its items, where to start, shuffle and the levelling`() {
        val j = JSONObject("""{"items":[{"id":"812","title":"A","artist":"X","album":"Y","duration":181.5,"tracknum":1,"disc":1,"image_key":"ab12","offset":4,
            "gain":{"track":-7.2,"track_peak":0.98,"album":-8.1}},{"id":"qobuz-55","title":"B","artist":"X","album":"Z","gain":{"remote":1}},
            {"id":"http://x","title":"bad"}],"start":1,"shuffle":true,"gain":{"mode":3,"remote":-5}}""")
        val l = PhoneList.parse(j)
        assertEquals(listOf("812", "qobuz-55"), l.items.map { it.id })
        assertEquals(1, l.start); assertTrue(l.shuffle); assertEquals(GainMode(3, 0.0, -5.0), l.gain)
        assertEquals(4L, l.items[0].offset); assertEquals(-7.2, l.items[0].gain!!.track!!, 0.0); assertTrue(l.items[1].gain!!.remote)
        assertEquals(l.items[0], PhoneItem.parse(l.items[0].json()))   // kept on the phone and read back the same
        assertEquals(0, PhoneList.parse(JSONObject("""{"items":[{"id":"1"}],"start":9}""")).start)
        assertEquals(GainMode(), PhoneList.parse(JSONObject("{}")).gain)
    }

    @Test fun `levelling as Lyrion works it out - off, track, album, a stream`() {
        val l = listOf(t(1), t(2))
        assertNull(PhoneGain.db(GainMode(0), l, 0, 0))
        assertEquals(-3.0, PhoneGain.db(GainMode(1), l, 0, 0)!!, 1e-9)
        assertEquals(-6.0, PhoneGain.db(GainMode(2), l, 0, 0)!!, 1e-9)
        assertEquals(1.5, PhoneGain.db(GainMode(1, local = 1.5), listOf(t(1, gain = null)), 0, 0)!!, 1e-9)   // no gain of its own: the local setting
        assertNull(PhoneGain.db(GainMode(2), listOf(t(1, gain = GainFacts(track = -3.0))), 0, 0))
        val s = t(1, gain = GainFacts(remote = true), id = "tidal-9")
        assertEquals(-5.0, PhoneGain.db(GainMode(1), listOf(s), 0, 0)!!, 1e-9)
        assertEquals(-2.0, PhoneGain.db(GainMode(3, remote = -2.0), listOf(s), 0, 0)!!, 1e-9)
        // never louder than the peak allows: a +6 dB track peaking at 0.8 is held to 1.94 dB
        assertEquals(-20 * Math.log10(0.8), PhoneGain.db(GainMode(1), listOf(t(1, gain = GainFacts(track = 6.0, trackPeak = 0.8))), 0, 0)!!, 1e-9)
    }

    @Test fun `smart levelling - the album's while a neighbour is the same album in order, else the track's`() {
        val m = GainMode(3)
        assertEquals(-6.0, PhoneGain.db(m, listOf(t(1), t(2)), 0, 0)!!, 1e-9)
        assertEquals(-6.0, PhoneGain.db(m, listOf(t(1), t(2)), 1, 0)!!, 1e-9)
        assertEquals(-3.0, PhoneGain.db(m, listOf(t(1), t(3)), 0, 0)!!, 1e-9)                  // not the next track
        assertEquals(-3.0, PhoneGain.db(m, listOf(t(1), t(2, offset = 8)), 0, 0)!!, 1e-9)      // another album
        assertEquals(-3.0, PhoneGain.db(m, listOf(t(1), t(2)), 0, 1)!!, 1e-9)                  // repeating the track
        assertEquals(-3.0, PhoneGain.db(m, listOf(t(1)), 0, 0)!!, 1e-9)                        // alone
    }

    @Test fun `which requests the phone takes, and where their tracks go`() {
        assertTrue(OwnPlay.takes("/api/play")); assertTrue(OwnPlay.takes("/api/shortcut/play-random?zone=This%20phone")); assertTrue(OwnPlay.takes("/api/streaming/play")); assertTrue(OwnPlay.takes("/api/tags/play"))
        assertFalse(OwnPlay.takes("/api/qobuz/play")); assertFalse(OwnPlay.takes("/api/apps/act")); assertFalse(OwnPlay.takes("/api/control"))
        assertEquals(OwnPlay.Place.REPLACE, OwnPlay.place("play_now", true))
        assertEquals(OwnPlay.Place.REPLACE, OwnPlay.place("shuffle", true))
        assertEquals(OwnPlay.Place.NEXT, OwnPlay.place("play_next", true))
        assertEquals(OwnPlay.Place.END, OwnPlay.place("queue", true))
        assertEquals(OwnPlay.Place.REPLACE, OwnPlay.place("queue", false))   // nothing playing: it starts
        val r = OwnPlay.request("dev1", "/api/play?x=1", JSONObject().put("offset", 4))
        assertEquals("/api/play", r.getString("path")); assertEquals(4, r.getJSONObject("body").getInt("offset")); assertEquals("dev1", r.getString("device_id"))
    }

    @Test fun `a play counts as Lyrion's do - 30 s and half the track or 4 minutes`() {
        assertFalse(OwnPlay.counts(29.0, 40.0)); assertTrue(OwnPlay.counts(30.0, 50.0))
        assertFalse(OwnPlay.counts(100.0, 600.0)); assertTrue(OwnPlay.counts(240.0, 600.0)); assertTrue(OwnPlay.counts(31.0, null))
    }

    @Test fun `shuffle and back - the tracks after the playing one, in the order they were added again`() {
        val after = listOf(5L, 3L, 4L)
        assertEquals(listOf(3L, 4L, 5L), OwnPlay.reorder(after, false, { it }) { it })
        assertEquals(listOf(4L, 5L, 3L), OwnPlay.reorder(after, true, { it }) { listOf(4L, 5L, 3L) })
    }

    @Test fun `Now playing and the queue are answered in the server's shapes`() {
        val z = ZoneState.parse(OwnPlay.zoneState("02:6d:aa", "This phone", t(2), 61_400, 200_000, true, 1, 2)).zone!!
        assertEquals("playing", z.state); assertEquals("This phone", z.name)
        val np = z.nowPlaying!!
        assertEquals("Song 2", np.title); assertEquals(61, np.seekSeconds); assertEquals(200, np.lengthSeconds); assertEquals("7", np.albumId); assertEquals(102L, np.trackId)
        assertTrue(z.shuffle); assertEquals("loop", z.loop)
        assertEquals("paused", ZoneState.parse(OwnPlay.zoneState("p", "n", t(1, id = "qobuz-1"), 0, null, false, 0, 0)).zone!!.state)
        assertNull(ZoneState.parse(OwnPlay.zoneState("p", "n", t(1, id = "qobuz-1"), 0, null, false, 0, 0)).zone!!.nowPlaying!!.trackId)
        assertEquals("stopped", ZoneState.parse(OwnPlay.zoneState("p", "n", null, 0, null, false, 0, 0)).zone!!.state)
        val q = QueueView.parse(OwnPlay.queue(listOf(t(1), t(2), t(3)), 1))
        assertEquals(listOf(1L, 2L), q.items.map { it.id }); assertEquals("Song 2", q.items[0].title)
        assertEquals(listOf("Song 1"), q.played.map { it.title }); assertEquals(listOf(0L), q.played.map { it.id }); assertEquals(3, q.count)
        val long = QueueView.parse(OwnPlay.queue((1..130).map { t(it) }, 125))
        assertEquals("the latest 100 played, as the server keeps", 100, long.played.size); assertEquals(25L, long.played[0].id); assertEquals(124L, long.played.last().id)
    }

    @Test fun `plays wait on the phone until the plugin has them`() {
        val o = PlaysOutbox()
        o.add(OwnPlay.play(t(1), 1000)); o.add(OwnPlay.play(t(2), 2000))
        val first = o.next(1)
        assertEquals("Song 1", first[0].getString("track")); assertEquals("101", first[0].getString("id"))
        o.sent(first)
        assertEquals(1, o.size)
        val back = PlaysOutbox(o.text())
        assertEquals(2000L, back.next()[0].getLong("ts"))
        val body = back.body("d", back.next())
        assertEquals("d", body.getString("device_id")); assertEquals(1, body.getJSONArray("plays").length())
        repeat(PlaysOutbox.MAX + 5) { back.add(JSONObject().put("ts", it)) }
        assertEquals(PlaysOutbox.MAX, back.size)
        assertEquals(PlaysOutbox(null).size, PlaysOutbox("not json").size)
    }

    @Test fun `ServerClient asks the phone first, and Lyrion only what the phone leaves`() {
        val sent = mutableListOf<String>()
        val c = ServerClient(ServerAddress("h", 3390), transport = object : Transport {
            override fun json(method: String, path: String, body: JSONObject?, timeout: Int): JSONObject { sent += path; return JSONObject() }
            override fun bytes(path: String, timeout: Int) = ByteArray(0)
        })
        val asked = mutableListOf<String>()
        ThisPhone.own = object : OwnPlayer {
            override fun play(path: String, body: JSONObject) = if (body.optLong("offset") == 1L) JSONObject().put("ok", true).also { asked += "play $path" } else null
            override fun state(zoneId: String) = if (zoneId == "me") OwnPlay.zoneState("me", "This phone", t(1), 0, null, true, 0, 0) else null
            override fun queue(zoneId: String) = if (zoneId == "me") OwnPlay.queue(listOf(t(1)), 0) else null
            override fun control(zoneId: String, command: String) = (zoneId == "me").also { if (it) asked += command }
            override fun seek(zoneId: String, seconds: Double) = (zoneId == "me").also { if (it) asked += "seek $seconds" }
            override fun settings(zoneId: String, shuffle: Int?, repeat: Int?) = (zoneId == "me").also { if (it) asked += "mode $shuffle $repeat" }
            override fun playFrom(zoneId: String, place: Long) = (zoneId == "me").also { if (it) asked += "from $place" }
            override fun remove(zoneId: String, places: List<Long>) = (zoneId == "me").also { if (it) asked += "remove $places" }
            override fun move(zoneId: String, places: List<Long>, before: Long?, place: String?, play: Boolean) = (zoneId == "me").also { if (it) asked += "move $places $before $place $play" }
        }
        try {
            c.playAlbum(1, "me", "play_now")
            c.playAlbum(2, "me", "play_now")                     // the phone left it: Lyrion's
            c.post("/api/qobuz/play", JSONObject().put("offset", 1))   // never the phone's
            c.control("me", "next"); c.control("room", "next")
            c.lyrionControl("me", "pause")                         // Lyrion's player paused, never the phone's own music (item 173)
            c.seek("me", 12.0); c.zoneSettings("me", loop = "loop_one"); c.playFromHere("me", 3); c.queueRemove("me", listOf(4))
            c.queueMove("me", listOf(5), place = "end"); c.queueClear("me")   // the phone's list: moved by it, and cleared by removing what follows the playing one (item 193)
            assertEquals("Song 1", c.zoneState("me").zone!!.nowPlaying!!.title)
            assertEquals(1, c.queue("me").items.size)
        } finally { ThisPhone.own = null }
        assertEquals(listOf("play /api/play", "next", "seek 12.0", "mode null 1", "from 3", "remove [4]", "move [5] null end false", "remove []"), asked)
        assertEquals(listOf("/api/play", "/api/qobuz/play", "/api/control", "/api/control"), sent)
    }
}
