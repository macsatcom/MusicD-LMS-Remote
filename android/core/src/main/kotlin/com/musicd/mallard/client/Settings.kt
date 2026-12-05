package com.musicd.mallard.client

import org.json.JSONObject

/*
 * Settings' lists: MusicD LMS Remote's own Settings, section for section in the server page's order (public/index.html,
 * the settings-nav list), each with the line under its name — but Playback and Player settings are one page, Audio
 * Devices, as Mandarin's (owner request). Mallard draws them in Mandarin's colours; the layout is the
 * server page's, which is the owner's choice.
 */

/** A section of the Settings list: its pane, its name, and the line under it. */
data class SettingsRow(val pane: String, val title: String, val desc: String = "")

object SettingsLists {
    /** The Settings list, in the server page's order, then Mallard's own (the server it talks to). */
    val HOME = listOf(
        SettingsRow("playback", "Audio Devices", "Every player: power, radio & Lyrion's settings"),
        SettingsRow("downloads", "Downloads & Local", "Albums kept on this phone"),
        SettingsRow("labels", "Labels", "Record labels on Home and in search"),
        SettingsRow("homescreen", "Home Screen", "Which rows show, and in what order"),
        SettingsRow("smartpicks", "Smart Picks", "Daily discoveries & schedule"),
        SettingsRow("lms", "LMS server", "Server settings, plugins & rescan"),
        SettingsRow("away", "Away from home", "Tailscale built in: your music anywhere"),
        SettingsRow("display", "Wall Display & Shelf", "Always-on now playing screen & the album Shelf"),
        SettingsRow("appearance", "Appearance", "Text, grids, tiles & the share card"),
        SettingsRow("backup", "Backup & restore", "Back up, schedule & restore"),
        SettingsRow("system", "System", "Lyrion's address, updates & version"))

    /** The panes that are all the server's: offline they say Offline (item 174). The rest keep what is the phone's own. */
    val NEEDS_SERVER = setOf("labels", "homescreen", "smartpicks", "lms", "plugins", "display", "backup")

    /** Pane [id]'s name in the list. */
    fun title(id: String): String = HOME.firstOrNull { it.pane == id }?.title ?: if (id == "plugins") "Plugins" else id

    const val REPO = "https://github.com/meltface-80/MusicD-LMS-Remote"

    /** LMS's rescan choices, as the server page offers them (its value, its words): Lyrion's own Settings → Basic list. */
    val RESCAN_MODES = listOf("" to "Look for new and changed media files", "full" to "Clear library and rescan everything",
        "playlists" to "Only rescan playlists", "onlinelibrary" to "Only rescan online music library")

    /** What the one rescan does (item 160: the side menu's and Import now went; index.html says the same). */
    const val RESCAN_INFO = "Lyrion rescans its library; playback keeps working. Look for new and changed media files is the everyday scan: " +
        "new and changed files, playlists, and your Qobuz and TIDAL favourites. Clear library and rescan everything empties " +
        "Lyrion's library first and builds it again from nothing. Only rescan playlists reads the playlists alone. Only rescan " +
        "online music library fetches your Qobuz and TIDAL favourites alone."

    /** Asked before "Clear library and rescan everything" (index.html asks the same). */
    const val CLEAR_ASK = "Clear Lyrion's library and rescan everything? The library is empty while it is built again, which can take a long time."

    /** Asked before a removed service's albums are cleared from Lyrion's library (item 159; web online-clear.js asks the same). */
    fun clearAsk(name: String, n: Int): String =
        "Take the $n $name album" + (if (n == 1) "" else "s") + " out of Lyrion\u2019s library? Your own files and your $name account aren\u2019t touched."

    /** The ⓘ of Streaming albums in your library (index.html's says the same). */
    const val ONLINE_INFO = "Lyrion's Online Music Library copies the albums you've favourited in Qobuz or TIDAL into your library, where " +
        "Mallard lists them beside your own files. Albums you only browse in the Qobuz plugin aren't in the library. To fetch " +
        "your favourites now, rescan with Only rescan online music library."

    /**
     * The version at the list's foot, from /api/update/status: "Mallard server v1.0.85", or "Mallard Plugin v1.4.55"
     * when the plugin answers (its update comes through Lyrion: `via` "lyrion"); null when there is none to say.
     */
    fun version(j: JSONObject?): String? {
        val current = j?.optString("current").orEmpty().takeIf { it.isNotEmpty() && !j!!.isNull("current") } ?: return null
        return (if (j!!.optString("via") == "lyrion") "Mallard Plugin v" else "Mallard server v") + current
    }
}
