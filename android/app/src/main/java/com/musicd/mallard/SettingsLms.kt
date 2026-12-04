package com.musicd.mallard

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Choice
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.SettingsLists
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/*
 * Settings → LMS server (public/index.html's LMS server pane): the connection, LMS's own settings pages, its plugins
 * (PluginsPane.kt), a rescan, and the streaming albums in the library. Out of SettingsMallard.kt, which only shrinks.
 */

// ---- LMS server --------------------------------------------------------------------------------------------------

@Composable
internal fun LmsPane(client: () -> ServerClient?, onBack: () -> Unit, info: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var status by remember { mutableStateOf("…") }
    var mode by remember { mutableStateOf("") }
    var clearing by remember { mutableStateOf(false) }   // "Clear library and rescan everything" waiting for its yes
    var plugins by remember { mutableStateOf(false) }
    var settingsOpen by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        val c = client() ?: return@LaunchedEffect
        val j = withContext(Dispatchers.IO) { runCatching { c.lmsConnection() }.getOrNull() }
        status = if (j == null) "Couldn't ask the server" else {
            val where = j.optString("host") + ":" + j.optInt("port", 9000)
            val name = j.optJSONObject("server")?.let { s -> listOf(s.optString("name"), s.optString("version")).filter { it.isNotEmpty() }.joinToString(" ") }.orEmpty()
            if (j.optBoolean("connected")) "Connected to $where" + (if (name.isNotEmpty()) " · $name" else "")
            else "Not connected to $where" + (j.optString("lastError").takeIf { it.isNotEmpty() && !j.isNull("lastError") }?.let { " — $it" } ?: "")
        }
    }
    if (plugins) { PluginsPane(client) { plugins = false }; return }
    if (settingsOpen) { LmsPage(null, "Server settings", client) { settingsOpen = false }; return }
    SettingsFrame {
        PaneHead("LMS server", onBack)
        Block {
            SetupRow("Server", Modifier, null) {}
            SetupNote(status, Modifier)
        }
        SettingsDivider()
        Block {
            SetupRow("Server settings", Modifier, Modifier.clickable { info("The full Lyrion server settings (library, plugins, players, advanced…), opened here in Mallard. Uses Material Skin's pages when that plugin is installed.") }) {
                SetupButton("Open", false, Modifier.clickable { settingsOpen = true })
            }
            SetupNote("Opens Lyrion's own settings pages here in Mallard.", Modifier)
        }
        SettingsDivider()
        Block {
            SetupRow("Plugins", Modifier, Modifier.clickable { info("Install, update and remove LMS plugins — Qobuz, TIDAL, Spotty, radio apps and more — from your server's own plugin list. LMS applies changes when it restarts, which you can do from here too.") }) {
                SetupButton("Open", false, Modifier.clickable { plugins = true })
            }
        }
        SettingsDivider()
        Block {
            val choices = SettingsLists.RESCAN_MODES.map { Choice(it.first, it.second) }
            // The one rescan (item 160): Lyrion's own four, as its Settings → Basic offers them; clearing asks first.
            fun start() {
                val c = client() ?: return
                scope.launch {
                    val r = withContext(Dispatchers.IO) { runCatching { c.post("/api/lms/rescan", JSONObject().put("mode", mode.ifEmpty { JSONObject.NULL }), 20_000) } }
                    setupToast(context, r.fold({ "Rescan started — the library updates when LMS finishes" }, { Failure.said(it, "Rescan failed") }))
                }
            }
            SetupRow("Rescan media library", Modifier, Modifier.clickable { info(SettingsLists.RESCAN_INFO) }) {
                SetupButton("Rescan", false, Modifier.clickable { if (mode == "full") clearing = true else start() })
            }
            if (clearing) ConfirmDialog(SettingsLists.CLEAR_ASK) { yes -> clearing = false; if (yes) start() }
            SelectBox(choiceWords(choices, mode), choices, Modifier, Modifier.padding(top = 8.dp).clickable { pickChoice(context, choices, mode) { mode = it } }, width = 300.dp)
        }
        SettingsDivider()
        OnlineLibraryBlock(client, info)
        FileTagsBlock(client, info)   // item 157
    }
}

/**
 * Streaming albums in the library (LMS's Online Music Library import of Qobuz / TIDAL favourites): how many, or why
 * none, in the server's own words (/api/library/online), so the web app and Mallard say the same. Importing them again
 * is the rescan's "Only rescan online music library" (item 160: one way to rescan).
 */
@Composable
private fun OnlineLibraryBlock(client: () -> ServerClient?, info: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var lines by remember { mutableStateOf<List<OnlineLine>?>(null) }
    var asking by remember { mutableStateOf<OnlineLine?>(null) }   // a Clear waiting for its yes (item 159)
    var reads by remember { mutableStateOf(0) }
    LaunchedEffect(reads) {
        val c = client() ?: return@LaunchedEffect
        val j = withContext(Dispatchers.IO) { runCatching { c.getJson("/api/library/online", 15_000) }.getOrNull() }
        val a = j?.optJSONArray("services")
        lines = if (j == null) listOf(OnlineLine("Couldn't ask the server.", true))
            else if (a == null || a.length() == 0) listOf(OnlineLine("No streaming plugin is installed on your server.", false))
            else (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map {
                OnlineLine(it.optString("say"), it.optBoolean("problem"), it.optString("tag").takeIf { _ -> it.optBoolean("clear") }, it.optString("name"), it.optInt("albums"))
            }
    }
    Block {
        SetupRow("Streaming albums in your library", Modifier, Modifier.clickable { info(SettingsLists.ONLINE_INFO) }) {}
        for (l in lines.orEmpty()) {
            Text(l.say, Modifier.padding(top = 6.dp), color = if (l.problem) paletteColor(Palette.DANGER) else paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, lineHeight = 17.4.sp)
            // A service whose plugin is gone with its albums still in Lyrion's library: Clear takes them out (the plugin's own route).
            if (l.clear != null) Box(Modifier.padding(top = 8.dp)) { SetupButton("Clear ${l.name} albums", false, Modifier.clickable { asking = l }) }
        }
        if (lines == null) SetupNote("…", Modifier)
        asking?.let { l ->
            ConfirmDialog(SettingsLists.clearAsk(l.name, l.albums)) { yes ->
                asking = null
                val c = client()
                if (yes && c != null) scope.launch {
                    val r = withContext(Dispatchers.IO) { runCatching { c.post("/api/library/online/clear", JSONObject().put("tag", l.clear), 120_000) } }
                    setupToast(context, r.fold({ "${l.name} albums cleared from Lyrion\u2019s library" }, { Failure.said(it, "Couldn't clear them") }))
                    reads++
                }
            }
        }
        OnlineRescanRow(client)
    }
}

/** One service's line under Streaming albums in your library; [clear] is its tag when its albums can be cleared. */
private data class OnlineLine(val say: String, val problem: Boolean, val clear: String? = null, val name: String = "", val albums: Int = 0)

/** The four choices, worded as the web app's (index.html #online-rescan-select). */
private val RESCAN_CHOICES = listOf(Choice("0", "Off"), Choice("1", "Once a day"), Choice("3", "3 times a day"), Choice("6", "6 times a day"))

/**
 * How many times a day the Mallard Plugin has Lyrion import the albums favourited in Qobuz or TIDAL (item 147;
 * /api/settings/online-rescan, the web app's online-rescan.js), besides a minute after each add or remove made in
 * Mallard and a change in the Qobuz or TIDAL app looked for every 10 minutes (item 188). Not shown where nothing answers (a Lyrion without the Mallard Plugin).
 */
@Composable
private fun OnlineRescanRow(client: () -> ServerClient?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var perDay by remember { mutableStateOf<String?>(null) }
    var usable by remember { mutableStateOf(true) }
    LaunchedEffect(Unit) {
        val c = client() ?: return@LaunchedEffect
        val j = withContext(Dispatchers.IO) { runCatching { c.getJson("/api/settings/online-rescan", 15_000) }.getOrNull() } ?: return@LaunchedEffect
        perDay = j.optInt("per_day", 3).toString()
        usable = j.optBoolean("usable", true)
    }
    val now = perDay ?: return
    SetupRow("Check for new favourites", Modifier, null) {
        SelectBox(choiceWords(RESCAN_CHOICES, now), RESCAN_CHOICES, Modifier, Modifier.clickable {
            pickChoice(context, RESCAN_CHOICES, now) { v ->
                val c = client() ?: return@pickChoice
                val was = perDay
                perDay = v
                scope.launch {
                    val r = withContext(Dispatchers.IO) { runCatching { c.post("/api/settings/online-rescan", JSONObject().put("per_day", v.toInt()), 15_000) } }
                    r.exceptionOrNull()?.let { perDay = was; setupToast(context, Failure.said(it, "Couldn't save that")) }
                }
            }
        })
    }
    SetupNote(if (usable) "Mallard also looks for albums added in the Qobuz and TIDAL apps every 10 minutes, and has Lyrion check a minute after you add or remove an album in Mallard."
        else "Lyrion's Online Music Library is off, or has neither Qobuz nor TIDAL switched on, so there is nothing to check.", Modifier)
}
