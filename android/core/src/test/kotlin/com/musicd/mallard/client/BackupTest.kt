package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Backup and restore (bug-list item 41) as the server answers it and Settings → System says it. */
class BackupTest {
    @Test fun theListSaysWhenHowAndHowBig() {
        val b = Backups.parse(JSONObject("""{"backups":[
            {"id":"mallard-backup-20261130-150000-manual","kind":"manual","at":"2026-11-30T15:00:00","bytes":1310720},
            {"id":"mallard-backup-20261129-030000-scheduled","kind":"scheduled","at":"2026-11-29T03:00:00","bytes":2000}],
            "schedule":{"on":true,"hour":2,"days":[1,3]}}"""))
        assertEquals("30 Nov 2026, 15:00", b.backups[0].whenWords)
        assertEquals("By hand · 1.3 MB", b.backups[0].sub)
        assertEquals("Scheduled · 2 KB", b.backups[1].sub)
        assertEquals("mallard-backup-20261130-150000-manual.json", b.backups[0].fileName)
        assertEquals(BackupSchedule(true, 2, setOf(1, 3)), b.schedule)
    }

    @Test fun theScheduleIsOffEveryDayAtThreeUntilSetAndSavesAsTheServerReadsIt() {
        val s = BackupSchedule.parse(null)
        assertFalse(s.on); assertEquals(3, s.hour); assertEquals((0..6).toSet(), s.days)
        val t = s.copy(on = true).toggled(0).toggled(6)
        val j = t.json()
        assertTrue(j.getBoolean("on")); assertEquals(3, j.getInt("hour")); assertEquals("[1,2,3,4,5]", j.getJSONArray("days").toString())
        assertTrue(1 in t.toggled(0).days && 0 in t.toggled(0).days)
    }
}
