package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue

class MenuRescanTest {
    @Test fun lyrionFirst() {
        assertEquals(true, MenuRescan.scanning(JSONObject("""{"scanning":true}""")))
        assertEquals(false, MenuRescan.scanning(JSONObject("""{"scanning":false,"host":"x"}""")))
        assertNull(MenuRescan.scanning(JSONObject("""{"host":"x"}""")))
        assertNull(MenuRescan.scanning(null))
    }

    @Test fun thenMallard() {
        assertTrue(MenuRescan.ready(JSONObject("""{"ready":true,"building":false,"count":3007}""")))
        assertFalse(MenuRescan.ready(JSONObject("""{"ready":true,"building":true}""")))
        assertFalse(MenuRescan.ready(JSONObject("""{"ready":false,"building":false}""")))
        assertFalse(MenuRescan.ready(null))
    }
}
