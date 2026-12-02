package com.musicd.mallard.client

import org.json.JSONObject

/*
 * Listen Later (SimonArnold002's LMS plugin, owner request: its user functions natively): the album page's menu offers
 * "Add to Listen Later" and "Add to Wish List" while LMS has the plugin. The server (lib/listenlater.js) knows whether
 * it is there and sends the plugin's own `listenlater add`; the web app's listen-later.js offers the same two rows.
 * The lists themselves are the plugin's own menus, in Apps.
 */
object ListenLater {
    /** The two lists an album can be added to: the server's word, and the menu's words. */
    val LISTS = listOf("later" to "Add to Listen Later", "wishlist" to "Add to Wish List")

    /** Whether LMS has the plugin, as last asked; false until then. */
    @Volatile var installed: Boolean = false
}

/** Whether LMS has the Listen Later plugin (GET /api/listenlater); remembered in [ListenLater.installed]. */
fun ServerClient.listenLaterInstalled(): Boolean =
    getJson("/api/listenlater").optBoolean("installed", false).also { ListenLater.installed = it }

/** The album at [offset] added to [list] ("later" or "wishlist"); what to say of it. Refused: a ServerException. */
fun ServerClient.listenLaterAdd(offset: Long, list: String): String =
    post("/api/listenlater/add", JSONObject().put("offset", offset).put("list", list)).optString("said", "Added")

/**
 * What saves an album an app's row names (a search's, a plugin's album page; owner, 2 Dec) onto [list]: its title and
 * artist, its service (lib/appalbums.js withService) and url (tidal://album:<id>), its year — POST /api/listenlater/add-album,
 * where the server saves the library's copy when it has one, else the album on its service. Null: nothing to name it by.
 */
fun ListenLater.albumBody(row: AppRow, list: String): JSONObject? {
    val artist = row.aboutArtist?.takeIf { it.isNotBlank() } ?: return null
    if (row.title.isBlank()) return null
    return JSONObject().put("artist", artist).put("album", row.title).put("list", list)
        .apply { row.service?.let { put("service", it) }; row.url?.let { put("url", it) }; row.year?.let { put("year", it) } }
        // its picture, which the plugin keeps and its rows then wear (item 110: without one, the tile was blank)
        .apply { row.imageKey?.let { put("image_key", it) }; row.imagePath?.let { put("image_path", it) } }
}

/** [row]'s album onto [list] ("later" or "wishlist"); what to say of it. Refused: a ServerException. */
fun ServerClient.listenLaterAddAlbum(row: AppRow, list: String): String {
    val body = ListenLater.albumBody(row, list) ?: throw IllegalArgumentException("Listen Later can't save this album")
    return post("/api/listenlater/add-album", body).optString("said", "Added")
}

/**
 * The albums on Listen Later's [list] ("later" or "wishlist") that the library holds, for Home's rows of the same names
 * (GET /api/listenlater/albums; the web's home-later.js): none while LMS has no plugin.
 */
fun ServerClient.listenLaterAlbums(list: String): List<AlbumSummary> = listenLaterRow(list).albums

/**
 * A Listen Later list for Home: its saved albums in the plugin's order, and its page in Apps ("title\ntoken", for the
 * row's title; bug-list item 43). An album the library hasn't (owner, 2 Dec: a release not imported) is drawn with the
 * plugin's own artwork under a stand-in offset ([APP_BASE] down, never a library's nor Music on device's) and opens the
 * plugin's page for it: [apps] maps that offset to "title\ntoken".
 */
data class ListenLaterRow(val albums: List<AlbumSummary>, val page: String?, val apps: Map<Long, String> = emptyMap()) {
    companion object {
        /** Where the stand-in offsets start (Music on device's are -1, -2…). */
        const val APP_BASE = -1_000_000_000L
    }
}

/** The row for [list], as /api/listenlater/albums answers it. */
fun ServerClient.listenLaterRow(list: String): ListenLaterRow = ListenLaterRow.parse(getJson("/api/listenlater/albums?list=" + list))

/** [j] as the row: the saved albums (the library's, and the plugin's own for the rest), and the list's page when the server could name it. */
fun ListenLaterRow.Companion.parse(j: JSONObject): ListenLaterRow {
    val a = j.optJSONArray("albums")
    val albums = mutableListOf<AlbumSummary>()
    val apps = mutableMapOf<Long, String>()
    if (a != null) for (i in 0 until a.length()) {
        val o = a.optJSONObject(i) ?: continue
        val app = o.optJSONObject("app")
        val go = app?.optString("go").orEmpty()
        if (app != null) {
            if (go.isEmpty()) continue
            val at = APP_BASE - i
            val title = o.optString("title", "")
            albums += AlbumSummary(at, title, o.optString("subtitle", ""), o.optString("image_key").takeIf { it.isNotEmpty() && !o.isNull("image_key") }, null, null, null, null)
            apps[at] = app.optString("title").ifEmpty { title } + "\n" + go
        } else runCatching { AlbumSummary.parse(o) }.getOrNull()?.let { albums += it }
    }
    val p = j.optJSONObject("page")
    val page = p?.optString("go")?.takeIf { it.isNotEmpty() }?.let { (p.optString("title").ifEmpty { "Listen Later" }) + "\n" + it }
    return ListenLaterRow(albums, page, apps)
}
