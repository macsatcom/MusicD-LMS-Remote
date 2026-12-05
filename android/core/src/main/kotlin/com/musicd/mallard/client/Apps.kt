package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/*
 * LMS plugins ("apps": Qobuz, Tidal, Spotty, BBC Sounds, Podcasts, TuneIn… every one) as MusicD LMS Remote serves them
 * (lib/apps.js): the list, and any of their menus as rows. Every action is an opaque token the server made from the
 * plugin's own menu; the app never holds an LMS command. Tokens expire (30 minutes): a 410 means "open it again".
 */

private fun JSONObject.str(k: String): String? = if (!has(k) || isNull(k)) null else optString(k).ifEmpty { null }
private fun JSONArray?.objs(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

/** A plugin on the list: its tag ("qobuz"), [kind] app or radio, its name and icon, and its root menu's token. */
data class AppEntry(val tag: String, val kind: String, val name: String, val imageKey: String?, val imagePath: String?, val go: String,
                    /** Its picture is the plugin's own icon: drawn in brass (core Glyph). */
                    val glyph: Boolean = false) {
    companion object {
        fun parse(j: JSONObject) = AppEntry(j.optString("tag"), j.optString("kind", "app"), j.optString("name"), j.str("image_key"), j.str("image_path"), j.optString("go"),
            j.optBoolean("glyph", false))
    }
}

/** The plugins LMS offers this player: its apps, and its radio. */
data class AppList(val apps: List<AppEntry>, val radio: List<AppEntry>) {
    /** The app whose LMS tag is [tag], if this player has it. */
    fun app(tag: String): AppEntry? = apps.firstOrNull { it.tag == tag }

    companion object {
        /** SimonArnold002's Pitchfork Reviews: with it, the menu's Pitchfork row opens it instead of the built-in screen. */
        const val PITCHFORK_REVIEWS = "pitchforkreviews"
        /** Listening History (its LMS plugin): the side menu's row while LMS has it (item 39). */
        const val LISTENING_HISTORY = "listeninghistory"
        fun parse(j: JSONObject) = AppList(
            j.optJSONArray("apps").objs().map(AppEntry::parse).filter { it.go.isNotEmpty() },
            j.optJSONArray("radio").objs().map(AppEntry::parse).filter { it.go.isNotEmpty() })
    }
}

/**
 * One row of a plugin's menu. [kind]: node (opens [go]), playable ([play], [add], [insert], [more]; [tapPlays] when a tap
 * plays it, else a tap opens [go]), search (asks for a term for [search]), choice (a radio button or checkbox, [selected],
 * set by [doToken]), link (a web page, [weblink]), text (nothing to do).
 */
data class AppRow(
    val kind: String, val title: String, val subtitle: String?, val imageKey: String?, val imagePath: String?,
    val go: String? = null, val play: String? = null, val add: String? = null, val insert: String? = null, val more: String? = null,
    val doToken: String? = null, val search: String? = null, val prompt: String? = null, val tapPlays: Boolean = false,
    val choice: String? = null, val selected: Boolean = false, val weblink: String? = null, val url: String? = null, val textkey: String? = null, val service: String? = null,
    /** The library album this row is, when the server's MPP recognised it (Listen Later's saved albums): a tap opens Mallard's album page. */
    val albumOffset: Long? = null,
    /** An app icon by name (the MPP's: Listen Later's folders "later", "wishlist", "played", its "settings"), drawn in Mallard's colours in place of a picture. */
    val symbol: String? = null,
    /** Its picture is the plugin's own icon (not a cover): drawn in brass through core's Glyph. */
    val glyph: Boolean = false,
    /** An album or playlist: opens as Mallard's album page, filled from the plugin (AppAlbumPage), with its [year]. */
    val albumPage: Boolean = false,
    val year: Int? = null,
    /** In an album grid, not an album (a plugin's "View: Genre (tap to change)", Refresh): drawn as a line above the grid. */
    val line: Boolean = false,
    /** A playlist's first four albums' covers (ListenBrainz's Created for You, item 75): its picture, a 2 × 2, in the list and as its page's sleeve. */
    val covers: List<String> = emptyList(),
    /** A release with its streaming matches on its page (ListenBrainz Fresh Releases', item 192): a tap reads the page and
     *  opens its [firstMatch] as the album page, the page itself only when it has none. */
    val release: Boolean = false
) {
    val hasPicture: Boolean get() = imageKey != null || imagePath != null
    /** The artist an album page's About is looked up by (/api/album/extras, as a library album's): the subtitle before
        what a plugin adds to it (Pitchfork Reviews' " · 9.0", ListenBrainz Fresh Releases' " · EP"); null without one (a
        playlist), and then no About. The web's app-album.js aboutArtist is the same rule. */
    val aboutArtist: String? get() = if (covers.size > 1) null   // a playlist with its albums' covers: its second line isn't an artist
        else subtitle?.substringBefore(" \u00b7 ")?.trim()?.takeIf { it.isNotEmpty() }
    /** A Qobuz or TIDAL album (owner, 2 Dec, item 102): its plugin's own More (album info, a second Add to favourites, the artist)
     *  isn't offered — Mallard's ⊕ and its artist link do the same. The web's apps-browser.js streamingAlbum is the same rule. */
    val streamingAlbum: Boolean get() = albumPage && (service == "qobuz" || service == "tidal" || Regex("^(tidal|wimp|qobuz)://", RegexOption.IGNORE_CASE).containsMatchIn(url.orEmpty()))
    /** The service a plugin's album is from, for the mark on its cover (owner, 5 Dec, item 206: an album only in a service
     *  wears its logo too): "qobuz" or "tidal" by the row's service or its url, else null. The web's source-badge.js rowSource is the same rule. */
    val source: String? get() = service?.takeIf { it == "qobuz" || it == "tidal" }
        ?: Regex("^(tidal|wimp|qobuz)://", RegexOption.IGNORE_CASE).find(url.orEmpty())?.groupValues?.get(1)?.lowercase()?.let { if (it == "qobuz") "qobuz" else "tidal" }
    /** What a tap does: "album" (Mallard's own album page), "play", "open", "search", "choose", "link", or nothing. */
    val tap: String? get() = if (albumOffset != null) "album" else if (albumPage && go != null) "album-page" else if (release && go != null) "release" else when (kind) {
        "node" -> "open"
        "playable" -> if (tapPlays && play != null) "play" else if (go != null) "open" else if (play != null) "play" else null
        "search" -> "search"
        "choice", "do" -> if (doToken != null) "choose" else null   // do: a context menu's command (Listen Later's Move, Remove)
        "link" -> "link"
        else -> null
    }

    companion object {
        /** A release page's first streaming match (item 192): the first album on it, the library's or an album page — the
         *  plugin orders them by its own service priority. The web's app-album.js __openRelease is the same rule. */
        fun firstMatch(rows: List<AppRow>): AppRow? = rows.firstOrNull { !it.line && (it.albumOffset != null || (it.albumPage && it.go != null)) }

        fun parse(j: JSONObject) = AppRow(
            kind = j.optString("kind", "text"), title = j.optString("title"), subtitle = j.str("subtitle"),
            imageKey = j.str("image_key"), imagePath = j.str("image_path"),
            go = j.str("go"), play = j.str("play"), add = j.str("add"), insert = j.str("insert"), more = j.str("more"),
            doToken = j.str("do"), search = j.str("search"), prompt = j.str("prompt"), tapPlays = j.optBoolean("tap_plays", false),
            choice = j.str("choice"), selected = j.optBoolean("selected", false), weblink = j.str("weblink"), url = j.str("url"), textkey = j.str("textkey"), service = j.str("service"),
            albumOffset = if (j.has("album_offset")) j.optLong("album_offset") else null, symbol = j.str("symbol"),
            glyph = j.optBoolean("glyph", false), albumPage = j.optBoolean("album_page", false), year = if (j.has("year")) j.optInt("year") else null,
            line = j.optBoolean("line", false), release = j.optBoolean("release", false),
            covers = j.optJSONArray("covers")?.let { a -> (0 until a.length()).mapNotNull { i -> a.optString(i).takeIf { it.isNotEmpty() } }.take(4) }.orEmpty())
    }
}

/** One of a plugin's menus: its rows from [offset] of [total]; [notice] a sign-in prompt or error; [layout] grid or list. */
data class AppMenu(val title: String, val total: Int, val offset: Int, val layout: String, val notice: String?, val rows: List<AppRow>,
                   /** Whose menu it is (the app's tag): its Search row opens the one search with this app first (item 55). */
                   val tag: String? = null) {
    val grid: Boolean get() = layout == "grid"
    /** An album grid, as the Library's (Listen Later's folders): the wall's own tiles and columns. */
    val albums: Boolean get() = layout == "albums" || layout == "grid"

    companion object {
        fun parse(j: JSONObject) = AppMenu(j.optString("title"), j.optInt("total", 0), j.optInt("offset", 0), j.optString("layout", "list"),
            j.str("notice"), j.optJSONArray("rows").objs().map(AppRow::parse), j.str("tag"))
    }
}

/** What running an action came to: a menu to show (a context menu), or done, with where to go next and what to say. */
data class AppAct(val menu: AppMenu?, val nextWindow: String?, val message: String?) {
    companion object {
        fun parse(j: JSONObject) = AppAct(j.optJSONObject("menu")?.let(AppMenu::parse), j.str("next_window"), j.str("message"))
    }
}
