package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The list goes with the phone, home and away (item 144). */
class HandoverTest {
    @Test fun `the room is the one kept for home, never this phone`() {
        assertEquals("aa:bb", Handover.room(" aa:bb ", "02:6d:01"))
        assertNull(Handover.room("02:6d:01", "02:6d:01"))
        assertNull(Handover.room("", "02:6d:01"))
        assertNull(Handover.room(null, "02:6d:01"))
    }

    @Test fun `only leaving home takes a room's music - never the app opened already away`() {
        val now = 50_000_000L
        assertTrue(Handover.leaving(now - 30_000, now))
        assertFalse(Handover.leaving(0, now))
        assertFalse(Handover.leaving(now - Handover.LEFT_MS - 1, now))
        assertFalse(Handover.leaving(now + 5_000, now))
    }

    @Test fun `coming home - the tracks by id, the one playing and how far in`() {
        val items = listOf(PhoneItem("11", "A", "X", "Al"), PhoneItem("qobuz-7", "B", "X", "Al"))
        val j = Handover.give("dev-1", "aa:bb", items, 1, 61_250)
        assertEquals("dev-1", j.getString("device_id")); assertEquals("aa:bb", j.getString("room"))
        assertEquals("""["11","qobuz-7"]""", j.getJSONArray("ids").toString())
        assertEquals(1, j.getInt("index")); assertEquals(61_250L, j.getLong("ms"))
        assertEquals(0L, Handover.give("dev-1", "aa:bb", items, 0, -5).getLong("ms"))
    }

    @Test fun `going away - the room's list from its playing track and place, in its own order`() {
        val t = Handover.taken(JSONObject("""{"items":[{"id":"11","title":"A"},{"id":"tidal-5","title":"B"}],"start":1,"ms":61250,"repeat":2,"shuffle":true,"gain":{"mode":1}}"""))!!
        assertEquals(listOf("11", "tidal-5"), t.list.items.map { it.id })
        assertEquals(1, t.list.start)
        assertFalse(t.list.shuffle)
        assertEquals(61_250L, t.ms); assertEquals(2, t.repeat); assertEquals(1, t.list.gain.mode)
    }

    @Test fun `nothing handed over - nothing taken`() {
        assertNull(Handover.taken(JSONObject("""{"none":true,"why":"The room isn't playing"}""")))
        assertNull(Handover.taken(JSONObject("""{"items":[]}""")))
        assertEquals(0, Handover.taken(JSONObject("""{"items":[{"id":"1"}],"repeat":7}"""))!!.repeat)
    }
}
