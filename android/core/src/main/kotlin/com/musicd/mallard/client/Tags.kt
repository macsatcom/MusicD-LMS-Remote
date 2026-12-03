package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/*
 * Mallard's own TAGS on albums (owner, 2 Dec, bug-list item 83: Roon's — Lyrion has none). The server keeps them
 * (/api/tags; lib/tags.js, the plugin's ApiTags.pm); the page's public/tags.js draws the same three sheets — an album's,
 * a selection's and the list — and says counts the same way (albums: TagsTest and lib/tagsui.test.js hold one table).
 * The Library's Focus has a Tags group (LibraryView.FACET_IDS "tag").
 */

/** A tag and how many albums wear it. */
data class Tag(val name: String, val count: Int)

/** An album's tags ([mine]) and every tag ([all]). */
data class AlbumTags(val mine: List<String>, val all: List<Tag>)

object Tags {
    const val TITLE = "Tags"
    const val NAME_MAX = 40
    const val NEW = "New tag"
    const val EMPTY_ALBUM = "No tags yet. Type one above to tag this album — your tags become a group in the Library's Focus."
    const val EMPTY_SELECTION = "No tags yet. Type one above to tag every album here."
    const val EMPTY_LIST = "No tags yet. Tag an album from its ⋯ menu, or several at once from a selection's menu."

    /** How many albums, as the page says it: "1 album", "1,234 albums". */
    fun albums(n: Int): String = if (n == 1) "1 album" else String.format(java.util.Locale.UK, "%,d albums", n)

    /** A typed name as the server keeps it (lib/tags.js clean): its spaces tidied, at most 40 characters. */
    fun clean(s: String): String = s.replace(Regex("\\s+"), " ").trim().take(NAME_MAX).trim()

    /** The list a sheet shows: [all] with every name it has shown kept in it (count 0 once no album wears it), so unticking
     *  a tag's last album never takes the row away before it can be ticked again; [seen] grows with what is shown. */
    fun keep(seen: MutableList<String>, all: List<Tag>): List<Tag> {
        val out = all.toMutableList()
        for (n in seen) if (out.none { it.name.equals(n, ignoreCase = true) }) out += Tag(n, 0)
        for (t in out) if (seen.none { it.equals(t.name, ignoreCase = true) }) seen += t.name
        return out.sortedBy { it.name.lowercase() }
    }

    fun parseList(a: JSONArray?): List<Tag> = if (a == null) emptyList() else (0 until a.length()).mapNotNull { i ->
        val t = a.optJSONObject(i) ?: return@mapNotNull null
        val name = t.optString("name").takeIf { it.isNotEmpty() } ?: return@mapNotNull null
        Tag(name, t.optInt("count"))
    }
    fun parseAlbum(j: JSONObject): AlbumTags {
        val m = j.optJSONArray("tags")
        return AlbumTags(if (m == null) emptyList() else (0 until m.length()).map { m.optString(it) }.filter { it.isNotEmpty() }, parseList(j.optJSONArray("all")))
    }

    /** What Set sends: [add] put on and [remove] taken off every album of [offsets], or of the Library [view] (every
     *  album it shows, loaded or not: an album grid's ⋯, item 155). */
    fun body(offsets: List<Long>, add: List<String>, remove: List<String>, view: JSONObject? = null): JSONObject =
        (if (view != null) JSONObject().put("view", view) else JSONObject().put("offsets", JSONArray(offsets))).put("add", JSONArray(add)).put("remove", JSONArray(remove))

    /** Whose albums a sheet tags: the ones chosen, or a whole page's. */
    fun forChosen(n: Int) = "For the " + albums(n) + " you chose"
    fun forPage(n: Int) = "For all " + albums(n) + " on this page"

    /** The Library on one tag, in album order. */
    fun view(name: String): LibraryView = LibraryView(facets = mapOf("tag" to listOf(name)))
}

fun ServerClient.tags(): List<Tag> = Tags.parseList(getJson("/api/tags", 30_000).optJSONArray("tags"))
fun ServerClient.albumTags(offset: Long): AlbumTags = Tags.parseAlbum(getJson("/api/tags/album?offset=$offset", 30_000))
fun ServerClient.setTags(offsets: List<Long>, add: List<String>, remove: List<String>, view: JSONObject? = null): JSONObject = post("/api/tags/set", Tags.body(offsets, add, remove, view), 30_000)
fun ServerClient.renameTag(from: String, to: String): JSONObject = post("/api/tags/rename", JSONObject().put("from", from).put("to", to), 30_000)
fun ServerClient.deleteTag(name: String): JSONObject = post("/api/tags/delete", JSONObject().put("name", name), 30_000)
