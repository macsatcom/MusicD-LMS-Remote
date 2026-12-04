package com.musicd.mallard.client

import org.json.JSONObject

/*
 * The Library's BOOKMARKS (owner, 2 Dec, bug-list item 82: Roon's — a bookmark saves the Library's Focus + sort under a
 * name and reopens it in a tap). The server keeps them (/api/bookmarks; lib/bookmarks.js, the plugin's ApiBookmarks.pm);
 * the page's public/bookmarks.js draws the same sheet and says each view the same way (summary: BookmarksTest and
 * lib/bookmarksui.test.js hold one table).
 */

/** A bookmark: its [name] and the Library [view] it opens. */
data class Bookmark(val id: String, val name: String, val view: LibraryView)

object Bookmarks {
    const val TITLE = "Bookmarks"
    const val ADD = "Bookmark this view"
    const val EMPTY = "No bookmarks yet. Set the Library's Focus and Sort, then bookmark it here to come back to it in one tap."

    /** The server's list, in the order they were made. */
    fun parse(j: JSONObject): List<Bookmark> {
        val a = j.optJSONArray("bookmarks") ?: return emptyList()
        return (0 until a.length()).mapNotNull { i ->
            val b = a.optJSONObject(i) ?: return@mapNotNull null
            val name = b.optString("name").trim().takeIf { it.isNotEmpty() } ?: return@mapNotNull null
            Bookmark(b.optString("id"), name, LibraryView.ofJson(b.optJSONObject("view") ?: JSONObject()))
        }
    }

    /** What a view says in a line, as the page says it: its sort and way, and how many Focus choices it holds. */
    fun summary(v: LibraryView): String {
        val sort = LibraryView.SORTS.firstOrNull { it.id == v.sort }?.label ?: "Album name"
        val way = if (v.sort == "random") "" else if (v.dir == "desc") " ↓" else " ↑"
        val n = v.focusCount
        return sort + way + if (n > 0) " · $n in Focus" else ""
    }

    /**
     * A Home tile's name (owner, 4 Dec, item 183: "the bookmarks title underneath including the ascending or descending
     * arrow"): the bookmark's name and its way, ↑ or ↓ (none for a random one, nor when the name already says it).
     */
    fun tile(b: Bookmark): String {
        val name = b.name.trim()
        return if (b.view.sort == "random" || name.contains('↑') || name.contains('↓')) name else name + if (b.view.dir == "desc") " ↓" else " ↑"
    }

    /** What Save sends: [id] renames that one in place; a name that exists is saved over. */
    fun body(name: String, view: LibraryView, id: String? = null): JSONObject =
        JSONObject().put("name", name).put("view", view.copy(prefix = "").json()).apply { if (id != null) put("id", id) }
}

fun ServerClient.bookmarks(): List<Bookmark> = Bookmarks.parse(getJson("/api/bookmarks", 30_000))
fun ServerClient.saveBookmark(body: JSONObject): JSONObject = post("/api/bookmarks", body, 30_000)
fun ServerClient.deleteBookmark(id: String): JSONObject = post("/api/bookmarks/delete", JSONObject().put("id", id), 30_000)
