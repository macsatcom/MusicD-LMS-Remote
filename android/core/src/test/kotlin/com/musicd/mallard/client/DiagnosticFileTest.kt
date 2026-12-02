package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * The diagnostic log saved on the phone (Settings → System → Log, DiagnosticFile): named by when it was saved, in the
 * phone's own time; the server's log first, then this phone's recent lines under its name, each without what is the
 * owner's alone.
 */
class DiagnosticFileTest {
    @Test fun `named by when it was saved, in the phone's own time`() {
        val was = TimeZone.getDefault()
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("Europe/London"))
            assertEquals("mallard-log-202606151407.txt", DiagnosticFile.name(1_781_528_820_000L))   // 2026-06-15 13:07 UTC, 14:07 BST
        } finally { TimeZone.setDefault(was) }
    }

    @Test fun `an older log by its number, its size in words, its row (item 111)`() {
        val was = TimeZone.getDefault()
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("Europe/London"))
            assertEquals("mallard-log-202606151407-3.txt", DiagnosticFile.name(1_781_528_820_000L, 3))
        } finally { TimeZone.setDefault(was) }
        assertEquals("512 KB", DiagnosticFile.sizeWord(512L * 1024))
        assertEquals("7.9 MB", DiagnosticFile.sizeWord(8_300_000L))
        val f = LogFileInfo.parse(org.json.JSONObject("""{"file":3,"name":"mallard-diagnostics.log.3","size":8388608,"modified":1781528820000}"""))
        assertEquals(LogFileInfo(3, "mallard-diagnostics.log.3", 8_388_608L, 1_781_528_820_000L), f)
        assertEquals("Older log 3 \u00b7 8.0 MB", f.label)
        assertEquals("Live log \u00b7 1 KB", LogFileInfo(0, "x", 10, 0).label)
    }

    @Test fun `the server's log, then this phone's lines under its name, each redacted`() {
        val f = DiagnosticFile.join("MusicD LMS Remote — diagnostic log\nline\n\n", "2026-11-28 13:00:00.000 UTC  WARN   [NET] token=sekrit from owner@example.com\nsecond", "Pixel 9")
        assertEquals("MusicD LMS Remote — diagnostic log\nline\n\n===== Mallard on Pixel 9: its recent lines =====\n" +
            "2026-11-28 13:00:00.000 UTC  WARN   [NET] token=[…] from [email]\nsecond\n", f)
        assertFalse(f.contains("sekrit"))
        assertTrue(f.endsWith("\n"))
    }
}
