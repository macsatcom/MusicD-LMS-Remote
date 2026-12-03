package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/**
 * Tags from the music files (owner, bug-list item 157: "we need to adopt support for all tags"): the Mallard Plugin
 * reads these fields from the files (ROONALBUMTAG, STYLE at the album; ROONTRACKTAG, MOOD, GROUPING, TAGS at the
 * track; and any of the owner's own) and the album or track wears each value as a tag. The plugin's
 * /api/settings/file-tags; the web app's file-tags.js says the same words (FileTagsTest holds them).
 */
data class FileTagsSetting(val on: Boolean, val album: List<String>, val track: List<String>, val defaultAlbum: List<String>, val defaultTrack: List<String>,
    val files: Int, val read: Int, val albums: Int, val tracks: Int, val busy: Boolean, val at: Long?) {

    /** What the last look found, in the web app's words. */
    val said: String get() = when {
        !on -> "Off: no tags are read from your files."
        busy -> "Reading your files… " + "%,d".format(read) + " read so far."
        at == null -> "Your files are read a minute after Lyrion starts, and after every scan."
        else -> n(albums, "album") + " and " + n(tracks, "track") + " tagged from " + n(files, "file") + "."
    }

    companion object {
        const val PATH = "/api/settings/file-tags"
        const val TITLE = "Tags from your music files"
        const val INFO = "The Mallard Plugin reads these fields from your music files and tags the album or track with each value, as Roon does with ROONALBUMTAG and ROONTRACKTAG. Several values in one field are split at ;. Nothing is written to your files. A tag from a file shows ticked in Tags…; change it in the file and Mallard follows after Lyrion's next scan."
        const val ALBUM = "Album tags from"
        const val TRACK = "Track tags from"

        private fun n(x: Int, one: String) = "%,d".format(x) + " " + one + (if (x == 1) "" else "s")
        private fun strings(a: JSONArray?) = if (a == null) emptyList() else (0 until a.length()).map { a.optString(it) }.filter { it.isNotEmpty() }

        fun parse(j: JSONObject): FileTagsSetting {
            val s = j.optJSONObject("status") ?: JSONObject()
            val d = j.optJSONObject("defaults") ?: JSONObject()
            return FileTagsSetting(j.optBoolean("on", true), strings(j.optJSONArray("album")), strings(j.optJSONArray("track")),
                strings(d.optJSONArray("album")), strings(d.optJSONArray("track")), s.optInt("files"), s.optInt("read"), s.optInt("albums"), s.optInt("tracks"),
                s.optBoolean("busy"), if (s.isNull("at") || !s.has("at")) null else s.optLong("at"))
        }

        /** A typed list of fields as sent (the plugin reads it as the web's text: commas, semicolons or spaces). */
        fun words(fields: List<String>) = fields.joinToString(", ")
        fun body(on: Boolean? = null, album: String? = null, track: String? = null): JSONObject = JSONObject().apply {
            if (on != null) put("on", on)
            if (album != null) put("album", album)
            if (track != null) put("track", track)
        }
    }
}
