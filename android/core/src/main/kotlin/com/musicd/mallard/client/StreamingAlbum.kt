package com.musicd.mallard.client

import org.json.JSONObject
import java.net.URLEncoder
import java.util.Locale

/*
 * EVERY VERSION'S PAGE SAYS THE SAME (owner, 3 Dec, bug-list item 137: "All must display release date, format, album
 * time, genre"): a Qobuz or TIDAL album's facts as the library album page shows a library album's — GET
 * /api/streaming/album (the plugin's ApiStreamingAlbum.pm), named as its service library is (ServiceLibraryRef.app). What
 * the service doesn't say (TIDAL names no genre) is the library's copy's; [offset] that copy. The web's app-album.js reads
 * the same answer.
 */
data class StreamingTrack(val title: String, val duration: Double?)

data class StreamingAlbum(val released: String?, val year: Int?, val quality: String?, val hires: Boolean, val length: Int?, val genre: String?,
                          val offset: Long?, val tracks: List<StreamingTrack>) {
    /** Its release date as the library page writes one ("27 August 1991"), else its year. */
    fun date(locale: Locale = Locale.getDefault()): String = ReleaseDate.format(released, locale).ifEmpty { year?.toString().orEmpty() }
    /** Its length as the page writes it: 47:01, or 1:02:15 past the hour. */
    val lengthText: String get() = length?.takeIf { it > 0 }?.let { NowPlayingView.clock(it.toDouble()) }.orEmpty()

    companion object {
        fun parse(j: JSONObject): StreamingAlbum {
            val t = j.optJSONArray("tracks")
            val tracks = if (t == null) emptyList() else (0 until t.length()).mapNotNull { i ->
                t.optJSONObject(i)?.let { o -> StreamingTrack(o.optString("title"), o.optDouble("duration").takeIf { !it.isNaN() && it > 0 }) }
            }
            fun str(k: String) = j.optString(k, "").takeIf { !j.isNull(k) && it.isNotEmpty() }
            return StreamingAlbum(str("released"), j.optInt("year", 0).takeIf { it > 0 }, str("quality"), j.optBoolean("hires", false),
                j.optInt("length", 0).takeIf { it > 0 }, str("genre"), if (j.has("offset") && !j.isNull("offset")) j.optLong("offset") else null, tracks)
        }
    }
}

/** The facts of the Qobuz or TIDAL album [ref] names (ServiceLibraryRef.app). */
fun ServerClient.streamingAlbum(ref: Map<String, String>): StreamingAlbum =
    StreamingAlbum.parse(getJson("/api/streaming/album?" + ServiceLibraryRef.query(ref), 40_000))

/** The versions of the Qobuz or TIDAL album [ref] names, the one it is Viewing (the plugin's album/versions by names). */
fun ServerClient.albumVersions(ref: Map<String, String>, year: Int?, zone: String): List<AlbumVersion> =
    AlbumVersion.list(getJson("/api/album/versions?" + ServiceLibraryRef.query(ref) + (year?.let { "&year=$it" } ?: "") + "&zone=" + URLEncoder.encode(zone, "UTF-8"), 45_000))
