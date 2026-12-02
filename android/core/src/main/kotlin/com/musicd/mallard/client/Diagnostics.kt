package com.musicd.mallard.client

import org.json.JSONObject

/*
 * The diagnostic log (the server's lib/diagnostics.js; owner request: logging "off by default, a user turns it on if they
 * feel they are having trouble", "accessed via the Mallard android app and able to download to the phone"): the server's
 * switch, the app's lines sent to its one log while it is on (AppLog through LogSend), and the log itself to save.
 */

/** Whether diagnostic logging is on (the server's switch, shared with the web app's). */
fun ServerClient.diagnostics(): Boolean = getJson("/api/diagnostics").optBoolean("enabled")

/** The switch set; what the server says it is now. */
fun ServerClient.setDiagnostics(on: Boolean): Boolean = post("/api/diagnostics", JSONObject().put("enabled", on)).optBoolean("enabled")

/** The app's waiting lines ([text], a line each, LogSend's) to the server's log, as "[app <device>]". */
fun ServerClient.sendLog(device: String, text: String) {
    post("/api/diagnostics/app", JSONObject().put("device", device).put("text", text), 20_000)
}

/**
 * The diagnostic log: the LIVE log file (with the app's and the page's lines) and the newest of Lyrion's own logs, as one
 * text; or [file] 1-10, one older log file alone (item 111, owner: files of 8 MB each, ten and the live one).
 */
fun ServerClient.diagnosticLog(file: Int = 0): ByteArray = bytes("/api/diagnostics/log" + (if (file > 0) "?file=$file" else ""), 90_000)

/** The log files there are: the live one (0) first, then the older ones (GET /api/diagnostics/files). */
fun ServerClient.diagnosticFiles(): List<LogFileInfo> {
    val a = getJson("/api/diagnostics/files").optJSONArray("files") ?: return emptyList()
    return (0 until a.length()).mapNotNull { a.optJSONObject(it)?.let(LogFileInfo::parse) }
}

/** One log file on the server: [file] 0 is the live one, 1-10 the older ones, [modified] in ms. */
data class LogFileInfo(val file: Int, val name: String, val size: Long, val modified: Long) {
    /** "Older log 3 · 7.9 MB". */
    val label: String get() = (if (file == 0) "Live log" else "Older log $file") + " \u00b7 " + DiagnosticFile.sizeWord(size)
    companion object {
        fun parse(j: JSONObject) = LogFileInfo(j.optInt("file", 0), j.optString("name", ""), j.optLong("size", 0L), j.optLong("modified", 0L))
    }
}

object DiagnosticFile {
    /** The saved file's name for [savedAtMs]: "mallard-log-202611281407.txt"; an older log's ends "-3". */
    fun name(savedAtMs: Long, file: Int = 0): String {
        val f = java.text.SimpleDateFormat("yyyyMMddHHmm", java.util.Locale.UK)
        return "mallard-log-" + f.format(java.util.Date(savedAtMs)) + (if (file > 0) "-$file" else "") + ".txt"
    }

    /** A file's size in words: "512 KB", "7.9 MB". */
    fun sizeWord(bytes: Long): String = if (bytes < 1024L * 1024L) "${(bytes + 1023) / 1024} KB"
        else String.format(java.util.Locale.UK, "%.1f MB", bytes / (1024.0 * 1024.0))

    /** The file: the server's log, then this phone's own recent lines (already without what is the owner's alone). */
    fun join(server: String, phone: String, device: String): String =
        server.trimEnd() + "\n\n===== Mallard on $device: its recent lines =====\n" + phone.lines().joinToString("\n") { LogRedact.line(it) }.trimEnd() + "\n"
}
