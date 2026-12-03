package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/*
 * Mallard's own TAGS on albums (owner, 2 Dec, bug-list item 83: Roon's — Lyrion has none). The server keeps them
 * (/api/tags; lib/tags.js, the plugin's ApiTags.pm); the page's public/tags.js draws the same three sheets — an album's,
 * a selection's and the list — and says counts the same way (albums: TagsTest and lib/tagsui.test.js hold one table).
 * The Library's Focus has a Tags group (LibraryView.FACET_IDS "tag").
 * ARTISTS AND TRACKS TOO (item 156, Roon's): an artist's page ⋯ → Tag this artist…, a track row's Tags… and a track
 * selection's menu → Tags…; a tag's PAGE (TagPageScreen) shows its albums, artists and tracks (GET /api/tags/page).
 */

/** A tag and how many albums, artists and tracks wear it. */
data class Tag(val name: String, val count: Int, val artists: Int = 0, val tracks: Int = 0)

/** A tag's page: its albums (the first [albums], [albumCount] in all), its artists, its tracks, and how many tagged tracks
 *  the library hasn't now ([missing]). */
data class TagPage(val name: String, val albums: List<AlbumSummary>, val albumCount: Int, val artists: List<TagArtist>, val tracks: List<TagTrack>, val missing: Int)
data class TagArtist(val name: String, val albumCount: Int, val imageKey: String?)
/** A tagged track: its album's [offset] and its place there ([index]). */
data class TagTrack(val offset: Long, val index: Int, val title: String, val artist: String, val album: String, val imageKey: String?, val length: Double)
/** One of a tag page's tabs: its id, its word, how many. */
data class TagTab(val id: String, val label: String, val count: Int)

/** An album's tags ([mine]) and every tag ([all]); [file] those its music files carry (item 157: ticked, fixed). */
data class AlbumTags(val mine: List<String>, val all: List<Tag>, val file: List<String> = emptyList())

object Tags {
    const val TITLE = "Tags"
    const val NAME_MAX = 40
    const val NEW = "New tag"
    const val EMPTY_ALBUM = "No tags yet. Type one above to tag this album — your tags become a group in the Library's Focus."
    const val EMPTY_SELECTION = "No tags yet. Type one above to tag every album here."
    const val EMPTY_LIST = "No tags yet. Tag an album, an artist or a track from its ⋯ menu or its Tags…, or several at once from a selection's menu."
    const val EMPTY_ARTIST = "No tags yet. Type one above to tag this artist."
    const val EMPTY_TRACK = "No tags yet. Type one above to tag this track."
    const val NOTHING = "Nothing wears this tag now."
    /** A tag the music file carries (item 157): changed only in the file. */
    const val FROM_FILE = "From the music file"

    /** How many albums, as the page says it: "1 album", "1,234 albums". */
    fun albums(n: Int): String = if (n == 1) "1 album" else String.format(java.util.Locale.UK, "%,d albums", n)

    /** What a tag is on, the kinds it is on only: "3 albums · 1 artist · 12 tracks" (the page's counts). */
    fun counts(t: Tag): String {
        fun say(n: Int, one: String) = if (n == 1) "1 $one" else String.format(java.util.Locale.UK, "%,d %ss", n, one)
        val out = listOfNotNull(if (t.count > 0) say(t.count, "album") else null, if (t.artists > 0) say(t.artists, "artist") else null,
            if (t.tracks > 0) say(t.tracks, "track") else null)
        return if (out.isEmpty()) "Nothing yet" else out.joinToString(" · ")
    }
    /** How many tracks: "1 track", "12 tracks". */
    fun tracks(n: Int): String = if (n == 1) "1 track" else String.format(java.util.Locale.UK, "%,d tracks", n)
    fun forTracks(n: Int) = "For the " + (if (n == 1) "track" else "$n tracks") + " you chose"

    /** A tag page's tabs: the kinds it is on, Albums, Artists, Tracks (the page's tabsOf). */
    fun tabs(p: TagPage?): List<TagTab> = if (p == null) emptyList() else listOf(TagTab("albums", "Albums", p.albumCount),
        TagTab("artists", "Artists", p.artists.size), TagTab("tracks", "Tracks", p.tracks.size)).filter { it.count > 0 }
    /** A track's length as m:ss (h:mm:ss past an hour); "" for none (the page's clock). */
    fun clock(seconds: Double): String {
        val s = Math.round(if (seconds.isNaN()) 0.0 else seconds).toInt()
        if (s <= 0) return ""
        val h = s / 3600; val m = (s % 3600) / 60; val x = "%02d".format(s % 60)
        return if (h > 0) "$h:" + "%02d".format(m) + ":$x" else "$m:$x"
    }
    /** "1 tagged track isn't in the library now." */
    fun missing(n: Int): String = if (n == 1) "1 tagged track isn't in the library now." else "$n tagged tracks aren't in the library now."

    /** A typed name as the server keeps it (lib/tags.js clean): its spaces tidied, at most 40 characters. */
    fun clean(s: String): String = s.replace(Regex("\\s+"), " ").trim().take(NAME_MAX).trim()

    /** The list a sheet shows: [all] with every name it has shown kept in it (count 0 once no album wears it), so unticking
     *  a tag's last album never takes the row away before it can be ticked again; [seen] grows with what is shown. */
    fun keep(seen: MutableList<String>, all: List<Tag>): List<Tag> {
        val out = all.toMutableList()
        for (n in seen) if (out.none { it.name.equals(n, ignoreCase = true) }) out += Tag(n, 0, 0, 0)
        for (t in out) if (seen.none { it.equals(t.name, ignoreCase = true) }) seen += t.name
        return out.sortedBy { it.name.lowercase() }
    }

    fun parseList(a: JSONArray?): List<Tag> = if (a == null) emptyList() else (0 until a.length()).mapNotNull { i ->
        val t = a.optJSONObject(i) ?: return@mapNotNull null
        val name = t.optString("name").takeIf { it.isNotEmpty() } ?: return@mapNotNull null
        Tag(name, t.optInt("count"), t.optInt("artists"), t.optInt("tracks"))
    }
    private fun strings(a: JSONArray?) = if (a == null) emptyList() else (0 until a.length()).map { a.optString(it) }.filter { it.isNotEmpty() }
    /** An artist's tags (GET /api/tags/artist). */
    fun parseArtist(j: JSONObject) = AlbumTags(strings(j.optJSONArray("tags")), parseList(j.optJSONArray("all")))
    /** One track's tags, from its album's (GET /api/tags/tracks: a list per place). */
    fun parseTrack(j: JSONObject, index: Int) = AlbumTags(strings(j.optJSONArray("tracks")?.optJSONArray(index)), parseList(j.optJSONArray("all")),
        strings(j.optJSONArray("file")?.optJSONArray(index)))
    fun parsePage(j: JSONObject): TagPage {
        val al = j.optJSONArray("albums") ?: JSONArray()
        val ar = j.optJSONArray("artists") ?: JSONArray()
        val tr = j.optJSONArray("tracks") ?: JSONArray()
        fun key(o: JSONObject) = o.optString("image_key").takeIf { it.isNotEmpty() && it != "null" }
        return TagPage(j.optString("name"), (0 until al.length()).mapNotNull { al.optJSONObject(it)?.let(AlbumSummary::parse) }, j.optInt("album_count", al.length()),
            (0 until ar.length()).mapNotNull { i -> ar.optJSONObject(i)?.let { TagArtist(it.optString("name"), it.optInt("albumCount"), key(it)) } }.filter { it.name.isNotEmpty() },
            (0 until tr.length()).mapNotNull { i -> tr.optJSONObject(i)?.let { TagTrack(it.optLong("offset"), it.optInt("index"), it.optString("title"), it.optString("artist"), it.optString("album"), key(it), it.optDouble("length", 0.0)) } },
            j.optInt("missing"))
    }
    /** The pills an album or an artist wears (item 165; the page's tag-pills.js pillsOf): [mine] then [file], each once
     *  whatever its case, blanks left out. */
    fun pillsOf(mine: List<String>, file: List<String>): List<String> {
        val seen = HashSet<String>()
        return (mine + file).map { it.trim() }.filter { it.isNotEmpty() && seen.add(it.lowercase()) }
    }
    /** What Set sends for an artist, or for tracks of one album by their places. */
    fun bodyArtist(name: String, add: List<String>, remove: List<String>): JSONObject =
        JSONObject().put("artists", JSONArray().put(name)).put("add", JSONArray(add)).put("remove", JSONArray(remove))
    /** …or for several artists at once (item 163, the Artists wall). */
    fun bodyArtists(names: List<String>, add: List<String>, remove: List<String>): JSONObject =
        JSONObject().put("artists", JSONArray(names)).put("add", JSONArray(add)).put("remove", JSONArray(remove))
    fun bodyTracks(offset: Long, places: List<Int>, add: List<String>, remove: List<String>): JSONObject =
        JSONObject().put("tracks", JSONArray(places.map { JSONObject().put("offset", offset).put("index", it) })).put("add", JSONArray(add)).put("remove", JSONArray(remove))
    /** The tag's tracks played from [from] (POST /api/tags/play). */
    fun bodyPlay(name: String, from: Int, kind: String, zone: String): JSONObject =
        JSONObject().put("name", name).put("from", from).put("kind", kind).put("zone_or_output_id", zone)
    fun pagePath(name: String) = "/api/tags/page?name=" + java.net.URLEncoder.encode(name, "UTF-8").replace("+", "%20")
    fun parseAlbum(j: JSONObject): AlbumTags {
        val m = j.optJSONArray("tags")
        return AlbumTags(if (m == null) emptyList() else (0 until m.length()).map { m.optString(it) }.filter { it.isNotEmpty() }, parseList(j.optJSONArray("all")),
            strings(j.optJSONArray("file")))
    }

    /** What Set sends: [add] put on and [remove] taken off every album of [offsets], or of the Library [view] (every
     *  album it shows, loaded or not: an album grid's ⋯, item 155). */
    fun body(offsets: List<Long>, add: List<String>, remove: List<String>, view: JSONObject? = null): JSONObject =
        (if (view != null) JSONObject().put("view", view) else JSONObject().put("offsets", JSONArray(offsets))).put("add", JSONArray(add)).put("remove", JSONArray(remove))

    /** Whose albums a sheet tags: the ones chosen, or a whole page's. */
    /** A row's second line: where the tag comes from, then its counts. */
    fun rowWords(t: Tag, fromFile: Boolean) = if (fromFile) FROM_FILE + " · " + counts(t) else counts(t)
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
fun ServerClient.artistTags(name: String): AlbumTags = Tags.parseArtist(getJson("/api/tags/artist?name=" + java.net.URLEncoder.encode(name, "UTF-8").replace("+", "%20"), 30_000))
fun ServerClient.trackTags(offset: Long, index: Int): AlbumTags = Tags.parseTrack(getJson("/api/tags/tracks?offset=$offset", 30_000), index)
fun ServerClient.setArtistTags(name: String, add: List<String>, remove: List<String>): JSONObject = post("/api/tags/set", Tags.bodyArtist(name, add, remove), 30_000)
fun ServerClient.setArtistsTags(names: List<String>, add: List<String>, remove: List<String>): JSONObject = post("/api/tags/set", Tags.bodyArtists(names, add, remove), 30_000)
fun ServerClient.setTrackTags(offset: Long, places: List<Int>, add: List<String>, remove: List<String>): JSONObject = post("/api/tags/set", Tags.bodyTracks(offset, places, add, remove), 30_000)
fun ServerClient.tagPage(name: String): TagPage = Tags.parsePage(getJson(Tags.pagePath(name), 30_000))
fun ServerClient.playTag(name: String, from: Int, kind: String, zone: String): JSONObject = post("/api/tags/play", Tags.bodyPlay(name, from, kind, zone), 30_000)
