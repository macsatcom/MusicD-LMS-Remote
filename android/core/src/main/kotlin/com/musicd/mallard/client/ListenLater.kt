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
 * The albums on Listen Later's [list] ("later" or "wishlist") that the library holds, for Home's rows of the same names
 * (GET /api/listenlater/albums; the web's home-later.js): none while LMS has no plugin.
 */
fun ServerClient.listenLaterAlbums(list: String): List<AlbumSummary> {
    val a = getJson("/api/listenlater/albums?list=" + list).optJSONArray("albums") ?: return emptyList()
    return (0 until a.length()).mapNotNull { a.optJSONObject(it)?.let { o -> runCatching { AlbumSummary.parse(o) }.getOrNull() } }
}
