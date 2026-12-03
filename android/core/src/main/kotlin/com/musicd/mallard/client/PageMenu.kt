package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/*
 * An album grid's ⋯, ALWAYS there (owner, 3 Dec, bug-list item 155, Roon's way: every page has its ⋯ and Tags in it).
 * On the Library, a genre or random wall, Not played, a label and an artist's page it acts on the whole page: Play all,
 * Add all to queue, Tags… (every album here), Select albums; an artist's page adds Tag this artist… (item 156). The Library's page is its VIEW, not the albums loaded so
 * far: Tags… names the view and the server tags every album it shows; Play and Queue are left out there.
 * The Artists wall's ⋯ (item 163, ArtistsWall.page): Tags… for every artist shown, Select artists.
 * The page's public/page-menu.js decides the same (lib/pagemenu.test.js and PageMenuTest hold one table).
 */

/** What a page's ⋯ offers: [count] albums, either [offsets] (the albums shown) or [view] (a Library view), [rows] ids. */
data class Page(val count: Int, val offsets: List<Long>?, val view: JSONObject?, val rows: List<String>, val artist: String? = null,
                val noun: String = "album")

object PageMenu {
    val LABELS = mapOf("play" to "Play all", "queue" to "Add all to queue", "tags" to "Tags…", "artist" to "Tag this artist…", "select" to "Select albums",
        "artistsTags" to "Tags…", "artistsSelect" to "Select artists")
    private val ONE = setOf("sort", "dir", "seed", "played", "prefix")

    /** A Library view's query string → the view the server reads: sort, way, seed, listening and name filter one value
     *  each, every facet a list (the page's viewOf). */
    fun viewOf(query: String?): JSONObject {
        val v = JSONObject()
        for (part in (query ?: "").split('&')) {
            if (part.isEmpty()) continue
            val i = part.indexOf('=')
            val k = dec(if (i < 0) part else part.substring(0, i))
            val x = if (i < 0) "" else dec(part.substring(i + 1))
            if (k in ONE) v.put(k, x) else v.put(k, (v.optJSONArray(k) ?: JSONArray()).put(x))
        }
        return v
    }
    private fun dec(s: String) = java.net.URLDecoder.decode(s, "UTF-8")

    /** [libTotal]/[libQuery] the Library's while it is the page, else null; [offsets] the albums the grid shows (the
     *  server's: a phone's own, negative, are left out), each once; [artist] the artist whose page it is (item 156: Tag this
     *  artist…, even with none of their albums shown). Null: no menu. */
    fun of(libTotal: Int?, libQuery: String?, offsets: List<Long>, artist: String? = null): Page? {
        if (libTotal != null) return Page(libTotal, null, viewOf(libQuery), if (libTotal > 0) listOf("tags", "select") else emptyList())
        val list = offsets.filter { it >= 0 }.distinct()
        val name = artist?.trim().orEmpty().ifEmpty { null }
        if (list.isEmpty()) return if (name != null) Page(0, null, null, listOf("artist"), name) else null
        return Page(list.size, list, null, if (name != null) listOf("play", "queue", "tags", "artist", "select") else listOf("play", "queue", "tags", "select"), name)
    }

    /** The menu's heading: how many albums (or [noun]s: the Artists wall's "artist", item 163) the page holds. */
    fun heading(n: Int, noun: String = "album"): String =
        (if (n == 1) "1 $noun" else String.format(java.util.Locale.UK, "%,d", n) + " ${noun}s") + " on this page"
}
