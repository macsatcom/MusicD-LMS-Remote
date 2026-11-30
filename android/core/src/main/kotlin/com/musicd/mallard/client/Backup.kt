package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Backup and restore (owner, bug-list item 41; the server's lib/backup.js, the web's settings-backup.js): the backups the
 * server keeps in its data folder (ten, newest first; one kept just before a restore apart), made by hand or on a
 * schedule ([BackupSchedule]: its hour and weekdays), each one file that can be saved to this phone and brought back.
 */
data class BackupEntry(val id: String, val kind: String, val at: String, val bytes: Long) {
    /** When it was made, as the list says it: "30 Nov 2026, 15:00". */
    val whenWords: String get() = runCatching { LocalDateTime.parse(at).format(DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", Locale.UK)) }.getOrDefault(at)
    /** How it was made and its size: "By hand · 1.2 MB". */
    val sub: String get() = (KINDS[kind] ?: kind) + " · " + if (bytes >= 1_048_576) String.format(Locale.UK, "%.1f MB", bytes / 1_048_576.0) else "${maxOf(1, Math.round(bytes / 1024.0))} KB"
    /** The file's name on this phone. */
    val fileName: String get() = "$id.json"

    companion object {
        val KINDS = mapOf("manual" to "By hand", "scheduled" to "Scheduled", "uploaded" to "From a file", "before" to "Before a restore")
        fun parse(j: JSONObject) = BackupEntry(j.optString("id"), j.optString("kind"), j.optString("at"), j.optLong("bytes", 0))
    }
}

/** The schedule: [on], at [hour], on [days] (0 Sunday … 6 Saturday). */
data class BackupSchedule(val on: Boolean, val hour: Int, val days: Set<Int>) {
    fun json(): JSONObject = JSONObject().put("on", on).put("hour", hour).put("days", JSONArray(days.sorted()))
    /** [day] in or out. */
    fun toggled(day: Int): BackupSchedule = copy(days = if (day in days) days - day else days + day)

    companion object {
        /** The weekdays as the row of chips says them, Sunday first (as JavaScript's getDay). */
        val DAYS = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
        fun parse(j: JSONObject?) = BackupSchedule(j?.optBoolean("on", false) ?: false, j?.optInt("hour", 3) ?: 3,
            j?.optJSONArray("days")?.let { a -> (0 until a.length()).map { a.optInt(it) }.filter { it in 0..6 }.toSet() } ?: (0..6).toSet())
    }
}

data class Backups(val backups: List<BackupEntry>, val schedule: BackupSchedule) {
    companion object {
        fun parse(j: JSONObject): Backups {
            val a = j.optJSONArray("backups")
            return Backups(if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it)?.let(BackupEntry::parse) }, BackupSchedule.parse(j.optJSONObject("schedule")))
        }
    }
}

private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

fun ServerClient.backups(): Backups = Backups.parse(getJson("/api/backups"))
fun ServerClient.backupNow(): BackupEntry = BackupEntry.parse(post("/api/backups", JSONObject(), 120_000).getJSONObject("backup"))
/** A backup's file, to save on this phone. */
fun ServerClient.backupFile(id: String): ByteArray = bytes("/api/backups/" + enc(id) + "/download", 120_000)
fun ServerClient.deleteBackup(id: String): JSONObject = delete("/api/backups/" + enc(id))
/** Backup [id] put back; the server restarts after. */
fun ServerClient.restoreBackup(id: String): JSONObject = post("/api/backups/" + enc(id) + "/restore", JSONObject(), 120_000)
/** A backup file from this phone, kept on the server ("From a file"), ready to restore. */
fun ServerClient.uploadBackup(bytes: ByteArray): BackupEntry = BackupEntry.parse(upload("/api/backups/upload", bytes, "application/octet-stream", 120_000).getJSONObject("backup"))
fun ServerClient.setBackupSchedule(s: BackupSchedule): BackupSchedule = BackupSchedule.parse(post("/api/settings/backup", s.json()).optJSONObject("schedule"))
