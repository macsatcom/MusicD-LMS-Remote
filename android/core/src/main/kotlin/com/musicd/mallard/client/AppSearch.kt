package com.musicd.mallard.client

import org.json.JSONObject
import java.net.URLEncoder

/*
 * One search for everything (owner, 30 Nov, bug-list item 55: "Search … must be a global search. Searches all
 * apps/plugins like Qobuz and Tidal"; the page's app-search.js): after the library's own results, every app LMS offers
 * this room's player is searched with its OWN search, which the server finds and runs (/api/search/apps,
 * /api/search/app; lib/appsearch.js). Each app is a section: the albums it found, as tiles, then its other folders.
 */

/** An app that may be searched: its tag and its name. */
data class SearchableApp(val tag: String, val name: String)

/**
 * One app's answer to a search: [artists] first (the server's `artists`, lib/appsearch.js artistsOf; owner, 2 Dec, item 99,
 * as Mandarin's: round photos in a row), then [albums] as tiles (its album folder, peeked by the server, or its own album
 * rows), then [folders] as rows — the artists' folder not again (its strip is drawn).
 */
data class AppSearchHit(val tag: String, val name: String, val albums: List<AppRow>, val folders: List<AppRow>, val albumsTitle: String?, val albumsGo: String?,
                        val artists: List<AppRow> = emptyList()) {
    val empty: Boolean get() = albums.isEmpty() && folders.isEmpty() && artists.isEmpty()

    companion object {
        /** An album: the engine's album page, or a library album the MPP knows (lib/appsearch.js isAlbum). */
        fun isAlbum(r: AppRow) = !r.line && (r.albumPage || r.albumOffset != null)

        /** /api/search/app's answer, or null when the app has no search (or found nothing to show). */
        fun parse(j: JSONObject): AppSearchHit? {
            if (j.optBoolean("none", false)) return null
            val menu = j.optJSONObject("menu")?.let(AppMenu::parse) ?: return null
            val rows = menu.rows.filter { !it.line && (it.kind != "text" || menu.rows.size == 1) }
            val peeked = j.optJSONObject("albums")
            val albums = peeked?.let { p -> AppMenu.parse(JSONObject().put("rows", p.optJSONArray("rows"))).rows.filter(::isAlbum) } ?: rows.filter(::isAlbum)
            val found = j.optJSONObject("artists")
            val artists = found?.let { p -> AppMenu.parse(JSONObject().put("rows", p.optJSONArray("rows"))).rows.filter { it.go != null } }.orEmpty()
            val shown = setOfNotNull(found?.optString("go")?.ifEmpty { null })   // the artists' folder: its strip is above (the albums' stays: all of them)
            val hit = AppSearchHit(j.optString("tag"), j.optString("name", j.optString("tag")), albums.take(12), rows.filter { !isAlbum(it) && it.go !in shown },
                peeked?.optString("title")?.ifEmpty { null }, peeked?.optString("go")?.ifEmpty { null }, artists.take(12))
            return hit.takeIf { !it.empty }
        }

        /** The apps in the order searched: [first] (a plugin's own Search row opened it) ahead of the rest. */
        fun order(apps: List<SearchableApp>, first: String?): List<SearchableApp> = if (first == null) apps else apps.sortedBy { if (it.tag == first) 0 else 1 }
    }
}

private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

/** The apps that may be searched for this room's player. */
fun ServerClient.searchApps(zone: String): List<SearchableApp> {
    val a = getJson("/api/search/apps?zone=" + enc(zone)).optJSONArray("apps") ?: return emptyList()
    return (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map { SearchableApp(it.optString("tag"), it.optString("name", it.optString("tag"))) }.filter { it.tag.isNotEmpty() }
}

/** [q] in app [tag]'s own search; null when it has none or found nothing. */
fun ServerClient.searchApp(tag: String, q: String, zone: String): AppSearchHit? =
    AppSearchHit.parse(getJson("/api/search/app?tag=" + enc(tag) + "&q=" + enc(q) + "&zone=" + enc(zone), 20_000))
