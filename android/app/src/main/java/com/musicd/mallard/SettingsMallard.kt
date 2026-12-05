package com.musicd.mallard

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.musicd.mallard.client.Choice
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.SplitScreen
import com.musicd.mallard.client.SetupSettings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/*
 * Settings' panes, MusicD LMS Remote's own (public/index.html, the settings panes), each laid out as the server page
 * lays it out, in Mandarin's colours (SettingsWidgets.kt). What is kept on the server is read from it and saved to it;
 * the text and tile sizes are this phone's.
 */

/** A pane of Settings by its name, with the ⓘ's help along the foot while it is read. */
@Composable
internal fun SettingsPane(pane: String, client: () -> ServerClient?, onBack: () -> Unit) {
    var info by remember { mutableStateOf<String?>(null) }
    // The help shown long enough to read: four seconds and a fifth of one a word, 25 at most.
    LaunchedEffect(info) { val t = info ?: return@LaunchedEffect; delay(minOf(25_000L, 4_000L + t.split(Regex("\\s+")).size * 220L)); info = null }
    val showInfo = { t: String -> info = t }
    Box(Modifier.fillMaxSize()) {
        when {
            // offline (item 174): a pane that is all the server's says so; the rest keep what is the phone's own
            OfflineMode.on.value && pane in com.musicd.mallard.client.SettingsLists.NEEDS_SERVER -> SettingsFrame {
                PaneHead(com.musicd.mallard.client.SettingsLists.title(pane), onBack); OfflineNote(Modifier.height(240.dp))
            }
            else -> when (pane) {
                "playback" -> AudioDevicesPane(client, onBack, showInfo)   // SettingsAudio.kt: Audio Devices, as Mandarin's
                "downloads" -> DownloadsLocalPane(onBack, showInfo)   // SettingsDownloads.kt (item 171)
                "labels" -> LabelsPane(client, onBack, showInfo)
                "homescreen" -> HomeScreenPane(client, onBack)
                "smartpicks" -> PicksPane(client, onBack, showInfo)
                "lms" -> LmsPane(client, onBack, showInfo)
                "plugins" -> PluginsPane(client, onBack)   // straight from Home's plugin-update notice (item 181)
                "display" -> DisplayPane(client, onBack, showInfo)
                "away" -> AwayPane(client, onBack, showInfo)   // SettingsAway.kt
                "appearance" -> AppearancePane(client, onBack, showInfo)
                "backup" -> BackupPane(client, onBack, showInfo)   // SettingsBackup.kt (item 158)
                else -> SystemPane(client, onBack, showInfo)   // "system"; the server's address is here too (owner: Mallard's own pane folded in)
            }
        }
        info?.let { InfoTip(it, Modifier) }
    }
}

/** A pane's head: Back in the brass disc, its name in the serif. */
@Composable
internal fun PaneHead(title: String, onBack: () -> Unit) {
    SettingsHead(Modifier.clip(CircleShape).clickable(onClick = onBack), R.drawable.np_back, title, Modifier)
}

// ---- Smart Picks -------------------------------------------------------------------------------------------------

@Composable
private fun PicksPane(client: () -> ServerClient?, onBack: () -> Unit, info: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val kept = remember { keptSetting("smart-picks") }
    var on by remember { mutableStateOf(kept?.optBoolean("enabled") ?: false) }
    var hour by remember { mutableStateOf(kept?.optInt("hour", 4) ?: 4) }
    var auto by remember { mutableStateOf(kept?.let { addToOf(it) } ?: "off") }
    var later by remember { mutableStateOf(kept?.optBoolean("later_installed") ?: false) }
    var ready by remember { mutableStateOf(kept?.optBoolean("service_ready") ?: true) }
    var known by remember { mutableStateOf(kept != null) }
    var rebuilding by remember { mutableStateOf(false) }
    var tuning by remember { mutableStateOf(false) }
    if (tuning) TuneSheet(client) { tuning = false }
    LaunchedEffect(Unit) { readSetting(client, "smart-picks")?.let { on = it.optBoolean("enabled"); hour = it.optInt("hour", hour); auto = addToOf(it); later = it.optBoolean("later_installed"); ready = it.optBoolean("service_ready", true); known = true } }
    fun save(patch: JSONObject, said: String, undo: () -> Unit) = saveSetting(scope, context, client, "smart-picks", patch, said, undo)
    SettingsFrame {
        PaneHead("Smart Picks", onBack)
        Block {
            SetupRow("Smart Picks", Modifier, Modifier.clickable { info("Off by default. When on, the server analyses your library once a day and asks ListenBrainz and MusicBrainz for albums by artists you don't own, then looks them up in your server's Qobuz plugin. When off it does nothing at all — no daily build, no timer, no requests to anybody.") }) {
                Toggle(on, Modifier.clickable { val was = on; on = !on; save(JSONObject().put("enabled", on), SetupSettings.picksSaid(on)) { on = was } }, known)
            }
            SetupNote("Off by default. Everything below applies only while this is on.", Modifier)
        }
        Block {
            SetupRow("Build the day's picks at", Modifier, Modifier.clickable { info("The hour the daily build runs, in the server's local time. Early morning keeps it away from anything you are listening to. If the server is off at that hour, the build runs the next time it starts.") }) {
                SelectBox(SetupSettings.HOURS[hour.coerceIn(0, 23)].words, SetupSettings.HOURS, null, Modifier.clickable {
                    pickChoice(context, SetupSettings.HOURS, hour.toString()) { v -> val was = hour; hour = v.toInt(); save(JSONObject().put("hour", hour), SetupSettings.hourSaid(hour)) { hour = was } }
                })
            }
        }
        Block {
            SetupRow("Add the genre picks", Modifier, Modifier.clickable { info("What happens to the five genre-based picks as soon as they are chosen. Add to library saves each one in its service's library (Qobuz or TIDAL, wherever it was found); a scan then brings it into this library. Add to Listen Later puts each on the Listen Later plugin's list (only while that plugin is installed in LMS). The stretch pick is never added automatically. Every card can still go on Listen Later by hand. Off by default.") }) {
                val choices = SetupSettings.addTo(later, auto)
                SelectBox(choices.firstOrNull { it.value == auto }?.words ?: "Off", choices, null, Modifier.clickable {
                    pickChoice(context, choices, auto) { v -> val was = auto; auto = v; save(JSONObject().put("add_to", v), SetupSettings.addToSaid(v)) { auto = was } }
                })
            }
            if (!ready) SetupNote("Neither Qobuz nor TIDAL is usable on your server right now, so picks can't be found or played.", Modifier)
        }
        Block {
            SetupRow("Tune", Modifier, Modifier.clickable { info("Where Smart Picks starts from, and how far it goes: how far back your listening counts (Listening window), how far from it the picks stray (Adventure), the genres and decades it starts from, and artists to start from more or never. Saving rebuilds today's picks. Left as it is, Smart Picks works as it always has.") }) {
                SetupButton("Tune", false, Modifier.clickable { tuning = true })
            }
            SetupNote("Your listening window, how adventurous the picks are, and the genres, decades and artists they start from.", Modifier)
        }
        Block {
            SetupRow("Rebuild today's picks now", Modifier, null) {
                SetupButton(if (rebuilding) "…" else "Rebuild", rebuilding, Modifier.clickable(enabled = !rebuilding) {
                    val c = client() ?: return@clickable
                    rebuilding = true
                    scope.launch {
                        val r = withContext(Dispatchers.IO) { runCatching { c.rebuildPicks() } }
                        rebuilding = false
                        setupToast(context, r.fold({ "Rebuilding today's picks — check back in a few minutes" }, { "Couldn't rebuild: " + Failure.said(it, "no answer") }))
                    }
                })
            }
        }
    }
}

// ---- Wall display ------------------------------------------------------------------------------------------------

@Composable
private fun DisplayPane(client: () -> ServerClient?, onBack: () -> Unit, info: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val kept = remember { keptSetting("display") }
    var on by remember { mutableStateOf(kept?.optBoolean("enabled") ?: false) }
    var seconds by remember { mutableStateOf(kept?.optInt("seconds", 10) ?: 10) }
    var known by remember { mutableStateOf(kept != null) }
    LaunchedEffect(Unit) { readSetting(client, "display")?.let { on = it.optBoolean("enabled"); seconds = it.optInt("seconds", seconds); known = true } }
    fun save() = saveSetting(scope, context, client, "display", JSONObject().put("enabled", on).put("seconds", seconds), null, undo = {}) { j ->
        if (!j.optBoolean("ok")) setupToast(context, "Display settings didn't persist — check the data volume")
    }
    SettingsFrame {
        PaneHead("Wall Display & Shelf", onBack)
        Block {
            SetupRow("Wall display", Modifier, Modifier.clickable { info("An always-on now-playing screen for a spare tablet or TV, at /display on the server. It shows the cover, the track, the album's details and, where one is found, the track's video.") }) {
                Toggle(on, Modifier.clickable { on = !on; save() }, known)
            }
            SetupRow("Rotate every ${seconds}s", Modifier, null) {
                val choices = listOf(5, 10, 15, 20, 30, 45, 60).map { Choice("$it", "$it s") }
                SelectBox("$seconds s", choices, Modifier, Modifier.clickable { pickChoice(context, choices, "$seconds") { seconds = it.toInt(); save() } })
            }
            SetupNote("Open it on the screen: " + (client()?.address?.baseUrl ?: "the server") + "/display", Modifier)
        }
        ShelfBlock(client, info)   // SettingsShelf.kt
    }
}

// ---- Appearance --------------------------------------------------------------------------------------------------

private val UI_NAMES = listOf("Album & artist text", "Grid screen title", "Menu & Home Screen text", "Grid layout", "Tile size", "Under album tiles")
private val UI_INFO = listOf(
    "The size of the album name and artist name under every tile.",
    "The size of the title at the top of a grid screen.",
    "The size of the side menu, Home's greeting and row headings.",
    "How album grids are laid out. Auto fits as many columns as the screen suits; 3 or 2 columns fixes the count; List shows one row per album.",
    "The size of album tiles on every screen.",
    "What the line under each album's title says on every album grid: its artist, the artist and the year, or the artist, the year and the sample rate.")

@Composable
private fun AppearancePane(client: () -> ServerClient?, onBack: () -> Unit, info: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var prefs by remember { mutableStateOf(pagePrefs(context)) }
    var review by remember { mutableStateOf(true) }
    var genres by remember { mutableStateOf(false) }
    var known by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { readSetting(client, "share-card")?.let { review = it.optBoolean("review", true); genres = it.optBoolean("genres", false); known = true } }
    SettingsFrame {
        PaneHead("Appearance", onBack)
        for ((i, key) in listOf("text", "title", "menu", "layout", "tile", "under").withIndex()) {
            val choices = when (key) { "layout" -> SetupSettings.LAYOUT; "tile" -> SetupSettings.TILE; "under" -> SetupSettings.UNDER; else -> SetupSettings.TEXT }
            val value = SetupSettings.uiValue(prefs, key)
            Block {
                SetupRow(UI_NAMES[i], Modifier, Modifier.clickable { info(UI_INFO[i]) }) {
                    SelectBox(choiceWords(choices, value), choices, Modifier, Modifier.clickable {
                        pickChoice(context, choices, value) { v -> prefs = setPagePref(context, key, v) }
                    })
                }
            }
        }
        var opening by remember { mutableStateOf(Store.splash(context)) }
        Block {   // the opening animation (item 97): the mark made while the app finds Lyrion
            SetupRow("Opening animation", Modifier, Modifier.clickable { info("The Mallard mark being made — Lyrion's waveform and the brass duck meeting — for two and a half seconds when the app opens, and when it comes back after ten minutes or more away, while it finds Lyrion behind it.") }) {
                Toggle(opening, Modifier.clickable { opening = !opening; Store.setSplash(context, opening) })
            }
        }
        // split screen (item 218, SplitShell.kt): greyed out on a phone, which has no room for it (the real screen, not the left side's)
        val roomy = SplitScreen.possible(context.resources.configuration.smallestScreenWidthDp)
        Block {
            SetupRow(SplitScreen.NAME, Modifier.alpha(if (roomy) 1f else 0.45f), Modifier.clickable { info(SplitScreen.INFO) }) {
                Toggle(Split.on.value && roomy, Modifier.alpha(if (roomy) 1f else 0.45f).clickable(enabled = roomy) { Split.set(context, !Split.on.value) })
            }
            SetupNote(if (roomy) SplitScreen.NOTE else SplitScreen.NOTE_PHONE, Modifier)
        }
        SetupNote("Both saved on this device only.", Modifier.padding(bottom = 12.dp))
        SettingsDivider()
        Block {   // the share card's review on or off (bug-list item 35; the page's share-card-prefs.js), here since Artwork & metadata went (owner, 2 Dec)
            SetupRow("Review on the share card", Modifier, Modifier.clickable { info("The album's review, from the Music & Artist Information plugin, printed on the share card. Its reviews are sometimes for the wrong album: switched off, the card carries the title, artist, release and Pitchfork score only. The album page's About still shows the review.") }) {
                Toggle(review, Modifier.clickable { val was = review; review = !review; saveSetting(scope, context, client, "share-card", JSONObject().put("review", review), SetupSettings.shareReviewSaid(review), undo = { review = was }) }, known)
            }
            SetupNote("On by default. Both apps draw the same card.", Modifier)
        }
        Block {   // the share card's genre line (item 199; the page's share-card-prefs.js)
            SetupRow("Genres on the share card", Modifier, Modifier.clickable { info("The album's genres on a line along the foot of the share card, centred: its main genre first, then up to three more, as many as fit across the card. The card grows at the bottom to hold the line; nothing else on it moves.") }) {
                Toggle(genres, Modifier.clickable { val was = genres; genres = !genres; saveSetting(scope, context, client, "share-card", JSONObject().put("genres", genres), SetupSettings.shareGenresSaid(genres), undo = { genres = was }) }, known)
            }
            SetupNote("Off by default.", Modifier)
        }
    }
}

/** Smart Picks' auto-add as the server says it: add_to, else the older yes/no auto_add (yes: library). */
private fun addToOf(j: JSONObject): String = j.optString("add_to").ifEmpty { if (j.optBoolean("auto_add")) "library" else "off" }
