package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Home's toasts (items 12, 13): the words, the same table as lib/plugintoast.test.js, and Not Now's 24 hours. */
class HomeToastsTest {
    private fun of(json: String) = PluginUpdates.parse(JSONObject(json))!!

    @Test fun theWordsAsTheWebPageSaysThem() {
        assertEquals("Mallard 1.4.74 is ready: restart Lyrion to install it.", of("""{"updates":[{"name":"MallardHelper","title":"Mallard","version":"1.4.74"}],"restart":false}""").line)
        assertEquals("Mallard 1.4.74 and TIDAL 1.2.0 are ready: restart Lyrion to install them.",
            of("""{"updates":[{"title":"Mallard","version":"1.4.74"},{"title":"TIDAL","version":"1.2.0"}],"restart":false}""").line)
        assertEquals("A 1, B 2 and C are ready: restart Lyrion to install them.",
            of("""{"updates":[{"title":"A","version":"1"},{"title":"B","version":"2"},{"title":"C","version":""}],"restart":true}""").line)
        val waiting = of("""{"updates":[],"restart":true}""")
        assertEquals("Lyrion needs a restart", waiting.head)
        assertEquals("Plugin changes are downloaded: restart Lyrion to use them.", waiting.line)
        assertEquals("Plugin updates ready", of("""{"updates":[{"title":"A","version":"1"}]}""").head)
    }

    @Test fun nothingToSayAndNoAnswer() {
        assertFalse(of("""{"updates":[],"restart":false}""").shows)
        assertNull(PluginUpdates.parse(JSONObject("""{"error":"No such route"}""")))
    }

    @Test fun notNowHidesForADayThenItComesBack() {
        val t = 1_000_000L
        val until = Snooze.until(t)
        assertFalse(Snooze.shows(t + 1, until))
        assertFalse(Snooze.shows(t + Snooze.FOR_MS - 1, until))
        assertTrue(Snooze.shows(t + Snooze.FOR_MS, until))
        assertTrue(Snooze.shows(t, 0))
    }
}
