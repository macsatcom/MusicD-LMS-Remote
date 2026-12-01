package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue

/** Mallard reaching its plugin inside Lyrion (item 70, Step 7): found, named, and said as such. */
class LyrionConnectTest {
    @Test fun thePluginIsRecognisedAndNamed() {
        val plugin = Health.parse(JSONObject("""{"app":"mallard","version":"1.4.55","ready":true,"albums":6,"paired":true,"core_id":"u","core_name":"Lyrion Music Server 9.2.0","zone_count":2,"channel":"release","tailscale":null}"""))
        assertTrue(plugin.inLyrion); assertTrue(plugin.connected); assertEquals(2, plugin.rooms); assertEquals("Lyrion Music Server 9.2.0", plugin.lms)
        val server = Health.parse(JSONObject("""{"app":"musicd-lms-remote","paired":true,"zone_count":1}"""))
        assertFalse(server.inLyrion)
    }

    @Test fun aSearchAsksBothDefaultPortsTheTypedOneFirst() {
        assertEquals(listOf(3390, 9000), ServerAddress.searchPorts(3390))
        assertEquals(listOf(9000, 3390), ServerAddress.searchPorts(9000))
        assertEquals(listOf(8080), ServerAddress.searchPorts(8080))
        assertEquals(listOf("10.0.0.2:3390", "10.0.0.2:9000", "10.0.0.3:3390", "10.0.0.3:9000"),
            Finder.targets(listOf("10.0.0.2", "10.0.0.3"), listOf(3390, 9000)))
        assertEquals(ServerAddress("10.0.0.2", 9000), ServerAddress.parse("10.0.0.2:9000", ""))
    }

    @Test fun theVersionSaysWhereMallardRuns() {
        assertEquals("Mallard in Lyrion v1.4.55", SettingsLists.version(JSONObject("""{"current":"1.4.55","via":"lyrion"}""")))
        assertEquals("Mallard server v1.0.89", SettingsLists.version(JSONObject("""{"current":"1.0.89"}""")))
    }
}
