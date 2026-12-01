package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

/** The update row's words, the server's and Lyrion's (the web app's public/update-words.js holds the same table). */
class UpdateWordsTest {
    private fun j(s: String) = JSONObject(s)

    @Test fun `the server keeps its words`() {
        val s = j("""{"current":"1.0.89","latest":"1.0.90","available":true,"channel":"release"}""")
        assertEquals("Server", UpdateWords.title(s))
        assertEquals("Mallard server v1.0.89 · v1.0.90 is available", UpdateWords.note(s))
        assertEquals("Updating — the server restarts by itself in a minute", UpdateWords.applying(s))
        assertEquals("Mallard server 1.0.90 is available" to "Update the server from Settings → System.", UpdateWords.offer(s, "1.0.90"))
        assertEquals("Mallard server v1.0.90-t3 · a test build", UpdateWords.note(j("""{"current":"1.0.90-t3","channel":"dev"}""")))
    }

    @Test fun `in Lyrion it updates the plugin`() {
        val s = j("""{"current":"1.5.0","latest":"1.5.1","available":true,"channel":"release","via":"lyrion"}""")
        assertEquals("Mallard in Lyrion", UpdateWords.title(s))
        assertEquals("Mallard in Lyrion v1.5.0 · v1.5.1 is available", UpdateWords.note(s))
        assertEquals("Updating — Lyrion downloads it and restarts by itself to finish", UpdateWords.applying(s))
        assertEquals("Mallard in Lyrion 1.5.1 is available" to "Update it from Settings → System: Lyrion fetches it and restarts.", UpdateWords.offer(s, "1.5.1"))
        assertEquals("Mallard in Lyrion v1.5.0 · up to date", UpdateWords.note(j("""{"current":"1.5.0","available":false,"via":"lyrion"}""")))
        assertEquals("Mallard in Lyrion v1.5.0 · Accept Lyrion's warning about other people's plugins first",
            UpdateWords.note(j("""{"current":"1.5.0","available":false,"via":"lyrion","error":"Accept Lyrion's warning about other people's plugins first"}""")))
        assertEquals("…", UpdateWords.note(j("{}")))
    }
}
