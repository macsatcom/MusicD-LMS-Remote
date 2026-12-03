package com.musicd.mallard.client

import org.json.JSONObject
import java.net.URLEncoder

/**
 * An artist's albums on the streaming services that the library hasn't (owner, bug-list item 32; the web's
 * artist-disc.js; GET /api/artist-discography, lib/discography.js): each the plugin's album row (its tokens, its page),
 * marked with its [AppRow.service], under [heading] ("More on Qobuz and TIDAL"). None while no service has them.
 */
data class ArtistDiscography(val heading: String, val albums: List<AppRow>) {
    companion object {
        fun parse(j: JSONObject): ArtistDiscography {
            val a = j.optJSONArray("albums")
            val rows = if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it)?.let(AppRow::parse) }
            return ArtistDiscography(j.optString("heading"), rows)
        }
    }
}

/**
 * One of an album's versions (owner, bug-list item 33; the web's album-versions.js; GET /api/album/versions): the
 * library's ([album]; [current] the one open) or a service's the library hasn't ([row]), with its [label] (its edition,
 * or "1998 release") and [source] ("library" for its own files, "qobuz", "tidal"…).
 */
data class AlbumVersion(val label: String, val source: String, val current: Boolean, val album: AlbumSummary?, val row: AppRow?, val main: Boolean = false,
    private val said: Boolean? = null) {
    /** Where it is from, in words: "Your files", "Qobuz", "TIDAL". */
    val from: String get() = FROM[source] ?: source
    /** Its year, where it is known. */
    val year: Int? get() = album?.year ?: row?.year
    /** What its ＋ / − names to the server (item 30): a service's album by its row, one added from a service by its offset; none for the library's own files. */
    val ref: Map<String, String>? get() = row?.let { ServiceLibraryRef.app(it) } ?: album?.takeIf { source == "qobuz" || source == "tidal" }?.let { ServiceLibraryRef.library(it.offset) }
    /** In its service's library: as the service says (`in_service`, item 140: added here, not yet in Lyrion's library), else
     *  the library's (it was added from there), not a service's the library hasn't. */
    val inService: Boolean get() = said ?: (row == null)

    companion object {
        private val FROM = mapOf("library" to "Your files", "qobuz" to "Qobuz", "tidal" to "TIDAL", "deezer" to "Deezer", "spotty" to "Spotify")
        fun parse(j: JSONObject) = AlbumVersion(j.optString("label"), j.optString("source", "library"), j.optBoolean("current", false),
            j.optJSONObject("album")?.let(AlbumSummary::parse), j.optJSONObject("row")?.let(AppRow::parse), j.optBoolean("main", false),
            if (j.has("in_service") && !j.isNull("in_service")) j.optBoolean("in_service") else null)
        fun list(j: JSONObject): List<AlbumVersion> { val a = j.optJSONArray("versions") ?: return emptyList(); return (0 until a.length()).mapNotNull { a.optJSONObject(it)?.let(::parse) } }
    }
}

private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

/** [artist]'s albums on the services the library hasn't, for the room [zone]'s player. */
fun ServerClient.artistDiscography(artist: String, zone: String): ArtistDiscography =
    ArtistDiscography.parse(getJson("/api/artist-discography?artist=" + enc(artist) + "&zone=" + enc(zone), 45_000))

/** The library album at [offset]'s versions: the library's, then the services'. */
fun ServerClient.albumVersions(offset: Long, zone: String): List<AlbumVersion> =
    AlbumVersion.list(getJson("/api/album/versions?offset=$offset&zone=" + enc(zone), 45_000))

/** Make the library album at [offset] its album's main version, the copy the Library shows (item 64; POST /api/album/main). */
fun ServerClient.makeMainVersion(offset: Long) { post("/api/album/main", org.json.JSONObject().put("offset", offset)) }
