package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class OfflineTest {
    @Test fun `lost 30 s is offline, the switch untouched, looked for every 30 s, on after 3 minutes`() {
        val r = OfflineRules()
        assertNull(r.due())
        r.heard(false, 1_000)
        assertEquals(OfflineRules.Mode.LOST, r.mode)
        assertFalse(r.offline)
        assertEquals(31_000L, r.due())
        r.heard(false, 20_000)   // another miss doesn't move the clock
        assertEquals(31_000L, r.due())
        assertFalse(r.looked(false, 31_000))
        assertTrue(r.offline)
        assertEquals(OfflineRules.Mode.OFFLINE, r.mode)
        var t = 31_000L
        repeat(5) { t += 30_000; assertEquals(t, r.due()); assertFalse(r.looked(false, t)) }
        assertEquals(211_000L, r.due())
        assertTrue(r.looked(false, 211_000))   // three minutes after going offline
        assertEquals(OfflineRules.Mode.SWITCHED, r.mode)
        assertNull("no looking while the switch is on", r.due())
    }

    @Test fun `an answer brings it back, but never past the switch`() {
        val r = OfflineRules()
        r.heard(false, 0)
        r.heard(true, 5_000)   // a request answered inside the 30 s
        assertEquals(OfflineRules.Mode.ONLINE, r.mode)
        r.heard(false, 10_000)
        r.looked(false, 40_000)
        assertTrue(r.offline)
        assertFalse(r.looked(true, 70_000))
        assertFalse(r.offline)
        r.switched(true)
        r.heard(true, 80_000)
        assertTrue(r.offline)
        assertFalse(r.looked(true, 90_000))
        assertTrue(r.offline)
        r.switched(false)
        assertFalse(r.offline)
        assertNull(r.due())
    }

    @Test fun `offline, the server's own Settings panes say so, the phone's stay`() {
        assertTrue("lms" in SettingsLists.NEEDS_SERVER)
        for (p in listOf("downloads", "appearance", "system", "away", "playback")) assertFalse(p, p in SettingsLists.NEEDS_SERVER)
        assertEquals("LMS server", SettingsLists.title("lms"))
    }

    @Test fun `the gate stops requests but not the look, and tells what it heard`() {
        val heard = mutableListOf<Boolean>()
        Offline.heard = { heard += it }
        try {
            assertEquals(1, Offline.request { 1 })
            assertThrows(IOException::class.java) { Offline.request<Int> { throw IOException("refused") } }
            assertThrows(ServerClient.ServerException::class.java) { Offline.request<Int> { throw ServerClient.ServerException(503, "busy") } }
            assertEquals(listOf(true, false, true), heard)
            Offline.gate = true
            var went = false
            val refused = assertThrows(IOException::class.java) { Offline.request { went = true } }
            assertFalse(went)
            assertEquals("Offline", Failure.said(refused, "?"))
            assertEquals(2, Offline.probe { Offline.request { 2 } })
            assertEquals("the gate's refusals and the looks aren't heard", listOf(true, false, true), heard)
        } finally { Offline.gate = false; Offline.heard = null }
    }

    @Test fun `a miss while the way rests (the phone's Tailscale stopped itself) wakes it and is not the server lost`() {
        val heard = mutableListOf<Boolean>()
        var woken = 0
        Offline.heard = { heard += it }
        Offline.wake = { woken++ }
        try {
            Offline.resting = { true }
            assertThrows(IOException::class.java) { Offline.request<Int> { throw IOException("Failed to connect to /127.0.0.1:34390") } }
            assertEquals("not heard as lost", emptyList<Boolean>(), heard)
            assertEquals(1, woken)
            assertEquals(3, Offline.request { 3 })
            assertEquals(listOf(true), heard)
            Offline.resting = { false }
            assertThrows(IOException::class.java) { Offline.request<Int> { throw IOException("refused") } }
            assertEquals("a miss with the way up is heard", listOf(true, false), heard)
            assertEquals(1, woken)
        } finally { Offline.heard = null; Offline.wake = null; Offline.resting = { false } }
    }

    @Test fun `a miss the app can't trust (off screen, the network held back) is not heard, and says why when it is`() {
        val heard = mutableListOf<Boolean>()
        val why = mutableListOf<String>()
        Offline.heard = { heard += it }
        Offline.missed = { why += it }
        try {
            Offline.trusted = { false }
            assertThrows(IOException::class.java) { Offline.request<Int> { throw IOException("Failed to connect to /192.168.0.249:9000") } }
            assertThrows(ServerClient.ServerException::class.java) { Offline.request<Int> { throw ServerClient.ServerException(200, "not JSON") } }
            assertEquals("untrusted misses aren't heard", emptyList<Boolean>(), heard)
            assertEquals(1, Offline.request { 1 })
            assertEquals("an answer is always heard", listOf(true), heard)
            Offline.trusted = { true }
            assertThrows(IOException::class.java) { Offline.request<Int> { throw IOException("timeout") } }
            assertEquals(listOf(true, false), heard)
            assertEquals(listOf("timeout"), why)
        } finally { Offline.heard = null; Offline.missed = null; Offline.trusted = { true } }
    }

    @Test fun `looks off screen never go offline and never turn the switch on`() {
        val r = OfflineRules()
        r.heard(false, 0)
        assertFalse(r.looked(false, 30_000, trusted = false))
        assertEquals("lost, then a look it can't trust: forgotten", OfflineRules.Mode.ONLINE, r.mode)
        assertNull(r.due())
        r.heard(false, 40_000)
        r.looked(false, 70_000)
        assertTrue(r.offline)
        var t = 70_000L
        repeat(20) { t += 30_000; assertFalse(r.looked(false, t, trusted = false)) }   // ten minutes off screen
        assertEquals("offline stays, the switch untouched", OfflineRules.Mode.OFFLINE, r.mode)
        repeat(5) { t += 30_000; assertFalse(r.looked(false, t)) }
        assertTrue("three minutes of trusted misses turn it on", r.looked(false, t + 30_000))
    }
}
