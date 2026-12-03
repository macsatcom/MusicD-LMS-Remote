package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/*
 * Music on device (owner, bug-list item 47: "exactly as Mandarin does it"; Mandarin's PhoneShelf): the music in the
 * folder chosen on this phone, as the app's lists and album page read an album — a tile ([summary], its cover
 * "phone-<key>", its badge), and its page ([view]: no offset of the server's, each track numbered by its place).
 */

/** An album of the phone's own music (its [key], its [hasArt] cover), and its tracks. */
data class PhoneAlbum(val key: String, val title: String, val artist: String, val year: Int?, val hasArt: Boolean, val tracks: List<PhoneTrack>)

/** One of its tracks: what its tags say, its length in seconds, its file's type, rate and depth. */
data class PhoneTrack(val title: String, val artist: String, val duration: Double, val ext: String, val rate: Int, val bits: Int)

object PhoneMusic {
    /** The tile for album [a] at place [i] of a list: an offset of its own below the server's (-1, -2, …), "local" its source. */
    fun summary(a: PhoneAlbum, i: Int): AlbumSummary =
        AlbumSummary(-1L - i, a.title, a.artist, if (a.hasArt) "phone-${a.key}" else null, quality(a), a.year, null, "local", hires = hires(a))

    /** The key a tile's place stands for ([summary]'s offset), in [albums]. */
    fun keyOf(albums: List<PhoneAlbum>, offset: Long): String? = albums.getOrNull((-1L - offset).toInt())?.key

    /** Its page as the album page reads one: no offset of the server's (-1), each track its place (-1, -2, …). */
    fun view(a: PhoneAlbum): Album {
        val tracks = JSONArray()
        a.tracks.forEachIndexed { i, t ->
            tracks.put(JSONObject().put("title", t.title).put("subtitle", t.artist).put("length", t.duration.toInt())
                .put("track_id", -(i + 1)).put("quality", depth(t) ?: JSONObject.NULL))
        }
        val album = JSONObject().put("offset", -1).put("title", a.title).put("subtitle", a.artist)
            .put("image_key", if (a.hasArt) "phone-${a.key}" else JSONObject.NULL).put("source", "local")
            .put("year", a.year ?: JSONObject.NULL).put("quality", quality(a) ?: JSONObject.NULL).put("hires", hires(a))
        // ⋯'s Play next, as the server's album answer offers it (item 171: the page the same as the server's)
        val actions = JSONArray().put(JSONObject().put("kind", "play_next").put("title", "Play next"))
        return Album.parse(JSONObject().put("album", album).put("tracks", tracks).put("artists", JSONArray().put(a.artist)).put("actions", actions))
    }

    /** The tile's badge: "24/96" for a lossless file whose depth and rate are known, the format for a lossy one. */
    fun quality(a: PhoneAlbum): String? {
        val t = a.tracks.firstOrNull() ?: return null
        if (t.ext !in LOSSLESS) return t.ext.uppercase()
        return depth(t)
    }

    /** Marked hi-res: over 48 kHz or 16 bits. */
    fun hires(a: PhoneAlbum): Boolean = a.tracks.firstOrNull()?.let { it.rate > 48000 || it.bits > 16 } ?: false

    private val LOSSLESS = setOf("flac", "wav", "aif", "aiff", "alac", "wv", "ape")
    private fun depth(t: PhoneTrack): String? {
        if (t.rate <= 0 || t.bits <= 0) return null
        val khz = if (t.rate % 1000 == 0) (t.rate / 1000).toString() else String.format(java.util.Locale.ROOT, "%.1f", t.rate / 1000.0)
        return "${t.bits}/$khz"
    }
}

/** The phone's own folder of music (the app's LocalMusic), as Settings → Downloads & Local shows it. */
data class LocalFolder(val name: String, val albums: Int, val tracks: Int, val scanning: Boolean, val scannedAt: Long, val available: Boolean, val error: String?) {
    companion object {
        /** What is said of the folder under its name ([at]: a moment, milliseconds, as the phone writes it). */
        fun state(l: LocalFolder, at: (Long) -> String): String = when {
            l.scanning -> "Reading the folder…"
            !l.available -> "Not reachable right now — its card may be out"
            else -> "${l.albums} album" + (if (l.albums == 1) "" else "s") + " · ${l.tracks} track" + (if (l.tracks == 1) "" else "s") + " · read " + (if (l.scannedAt > 0) at(l.scannedAt) else "never")
        }
        const val INFO = "Music already on this phone (a Qobuz purchase, say) in a folder of your choosing. Mallard reads its tags and covers, shows it on Home as “Music on Phone”, its albums as the server's are shown,, and plays it here, on this phone (through the USB DAC too). The folder is read again by itself when it changes, when the app comes back, and every few minutes. Forget stops Mallard reading it; nothing in it is touched, and the server never sees it."
        const val NONE_NOTE = "Music already on the phone, in a folder you choose."
        const val FORGET_QUESTION = "Forget this folder? Mallard stops reading it. Nothing in it is deleted."
    }
}
