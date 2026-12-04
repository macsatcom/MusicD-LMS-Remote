package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/*
 * Downloads (owner, 3 Dec, item 172: "download music from the server. Local files only. Never streaming services. Option
 * to download on opus 256kbps at 24bit 48khz. And as they are in original format … Downloads will use the same folder as
 * local music. Albums downloaded are to look no different to music on the server"): a library album's tracks fetched
 * from the plugin (/api/phone/file, PhoneStream.filePath: each track by its Lyrion id: the file itself, or Opus 256 kb/s made at 48 kHz from
 * float) into "Mallard Downloads" inside Music on Phone's folder, an album a folder: its tracks, cover.jpg and album.json
 * (this, with the server's own album page kept whole, so its page is the server's). Music on Phone leaves that folder out.
 * Here the pure half: what is kept, the names, the tiles, the page and the words; the app fetches and writes.
 */

/** One track of a downloaded album: its [place] on the server's page, its Lyrion [id], its [file]'s name and document, and whether it is whole. */
data class DownloadTrack(val place: Int, val id: String, val file: String? = null, val doc: String? = null, val size: Long = 0, val done: Boolean = false) {
    fun json(): JSONObject = JSONObject().put("place", place).put("id", id).put("file", file ?: JSONObject.NULL).put("doc", doc ?: JSONObject.NULL)
        .put("size", size).put("done", done)
    companion object {
        fun parse(j: JSONObject) = DownloadTrack(j.optInt("place"), j.optString("id"), j.optString("file", "").ifEmpty { null }.takeIf { !j.isNull("file") },
            j.optString("doc", "").ifEmpty { null }.takeIf { !j.isNull("doc") }, j.optLong("size"), j.optBoolean("done"))
    }
}

/**
 * A downloaded album (or one on its way): its [id] (from its title and artist, so it survives a rescan), the [offset] it
 * was downloaded from, its [form] ("original" or "opus"), its [state] ("queued", "downloading", "done", "failed") and
 * what went wrong, when it was asked for, its [folder]'s document, the server's own album [page], and its tracks.
 */
data class DownloadAlbum(
    val id: String, val offset: Long, val title: String, val artist: String, val form: String, val state: String,
    val error: String? = null, val addedAt: Long = 0, val folder: String? = null, val hasCover: Boolean = false,
    val page: JSONObject? = null, val tracks: List<DownloadTrack> = emptyList(),
) {
    val done get() = tracks.count { it.done }
    val bytes get() = tracks.sumOf { if (it.done) it.size else 0L }
    val whole get() = state == Downloads.DONE

    fun json(): JSONObject = JSONObject().put("id", id).put("offset", offset).put("title", title).put("artist", artist).put("form", form)
        .put("state", state).put("error", error ?: JSONObject.NULL).put("added_at", addedAt).put("folder", folder ?: JSONObject.NULL)
        .put("cover", hasCover).put("page", page ?: JSONObject.NULL).put("tracks", JSONArray().apply { tracks.forEach { put(it.json()) } })

    companion object {
        fun parse(j: JSONObject): DownloadAlbum? {
            val id = j.optString("id", "").takeIf { it.matches(Regex("[0-9a-f]{16}")) } ?: return null
            val ts = j.optJSONArray("tracks") ?: JSONArray()
            return DownloadAlbum(id, j.optLong("offset", -1), j.optString("title"), j.optString("artist"),
                if (j.optString("form") == Downloads.OPUS) Downloads.OPUS else Downloads.ORIGINAL,
                j.optString("state", "").takeIf { it in Downloads.STATES } ?: Downloads.QUEUED,
                j.optString("error", "").ifEmpty { null }.takeIf { !j.isNull("error") }, j.optLong("added_at"),
                j.optString("folder", "").ifEmpty { null }.takeIf { !j.isNull("folder") }, j.optBoolean("cover"),
                j.optJSONObject("page"), (0 until ts.length()).mapNotNull { ts.optJSONObject(it)?.let(DownloadTrack::parse) })
        }
    }
}

object Downloads {
    const val ORIGINAL = "original"
    const val OPUS = "opus"
    const val QUEUED = "queued"
    const val DOWNLOADING = "downloading"
    const val DONE = "done"
    const val FAILED = "failed"
    val STATES = setOf(QUEUED, DOWNLOADING, DONE, FAILED)
    /** The folder inside Music on Phone's that holds them (Music on Phone leaves it out). */
    const val DIR = "Mallard Downloads"
    /** Where their tiles' stand-in offsets start: below Music on Phone's (-1, -2…), above Listen Later's (ListenLaterRow.APP_BASE). */
    const val BASE = -500_000L

    /** An album's id: its title and artist's favourite key, hashed (a rescan moves its offset, never these). */
    fun idOf(title: String, artist: String): String = PhoneAlbumKeys.hash(FavouriteKey.of(title, artist) ?: "${title.lowercase()}|${artist.lowercase()}")

    /** Why album [a] can't be downloaded, or null when it can: only the library's own files, never a streaming service's. */
    fun why(a: AlbumSummary): String? = when {
        a.offset < 0 -> "Only the server's albums can be downloaded"
        a.source != null -> "Only albums of files on the server can be downloaded — never a streaming service's"
        else -> null
    }

    /** Each track's Lyrion id, in the page's order, from the plugin's list of the album ([items]); null unless every one of the page's [count] is a file. */
    fun ids(count: Int, items: List<PhoneItem>): List<String>? =
        if (count > 0 && items.size == count && items.all { it.id.matches(Regex("[0-9]+")) }) items.map { it.id } else null

    private val BAD = Regex("[\\\\/:*?\"<>|\\x00-\\x1f]")
    /** A name safe in any of the phone's folders (no / \ : * ? " < > |, no leading or trailing dot or space), at most [max] long. */
    fun safe(s: String, max: Int = 80): String = BAD.replace(s, "_").trim().trim('.', ' ').take(max).trim().ifEmpty { "_" }

    /** An album's folder: "Artist - Title". */
    fun folderName(artist: String, title: String): String = safe(if (artist.isBlank()) title else "$artist - $title", 120)

    /** A track's file: "07 Title.flac", or "2-07 Title.flac" on a set of discs. */
    fun fileName(number: Int, disc: Int?, title: String, ext: String): String = stem(number, disc, title) + "." + ext

    /** Its name before the kind of file is known: "07 Title", "2-07 Title". */
    fun stem(number: Int, disc: Int?, title: String): String =
        (if (disc != null) "$disc-" else "") + String.format(java.util.Locale.ROOT, "%02d", number) + " " + safe(title)

    /** The file's extension, from what the plugin said it is ([type], its Content-Type); Opus is always .opus. */
    fun extOf(type: String?, opus: Boolean): String {
        if (opus) return "opus"
        return when (type?.substringBefore(';')?.trim()?.lowercase()) {
            "audio/flac", "audio/x-flac" -> "flac"; "audio/mpeg" -> "mp3"; "audio/mp4", "audio/m4a", "audio/x-m4a" -> "m4a"; "audio/aac" -> "aac"
            "audio/wav", "audio/x-wav", "audio/wave" -> "wav"; "audio/aiff", "audio/x-aiff" -> "aif"; "audio/ogg" -> "ogg"
            "audio/x-wavpack" -> "wv"; "audio/x-dsf", "audio/dsf" -> "dsf"; "audio/x-dff", "audio/dff" -> "dff"; "audio/x-ape", "audio/ape" -> "ape"
            else -> "audio"
        }
    }

    /** The tile for downloaded album [a] at place [i]: its stand-in offset, its cover "dl-<id>", its form's badge (Opus said as such). */
    fun summary(a: DownloadAlbum, i: Int): AlbumSummary {
        val al = a.page?.optJSONObject("album")
        val year = al?.optInt("year", 0)?.takeIf { it > 0 }
        val quality = if (a.form == OPUS) "Opus" else al?.optString("quality", "")?.ifEmpty { null }?.takeIf { !al.isNull("quality") }
        return AlbumSummary(BASE - i, a.title, a.artist, if (a.hasCover) "dl-${a.id}" else null, quality, year, null, null,
            hires = a.form != OPUS && al?.optBoolean("hires") == true)
    }

    /** The id a tile's stand-in offset stands for, in [list]. */
    fun idAt(list: List<DownloadAlbum>, offset: Long): String? = if (offset > BASE || offset <= ListenLaterRow.APP_BASE) null else list.getOrNull((BASE - offset).toInt())?.id

    /**
     * Its page, as the album page reads one: the server's own, kept at the download (its genres, its tabs, its facts), with
     * no offset of the server's (-1: it plays on this phone) and its own cover; ⋯'s Play next as the server offers it.
     */
    fun view(a: DownloadAlbum): Album {
        val page = JSONObject((a.page ?: JSONObject()).toString())
        val al = page.optJSONObject("album") ?: JSONObject().put("title", a.title).put("subtitle", a.artist)
        al.put("offset", -1).put("image_key", if (a.hasCover) "dl-${a.id}" else JSONObject.NULL).put("source", JSONObject.NULL)
        if (a.form == OPUS) al.put("quality", "Opus").put("hires", false)
        page.put("album", al).put("actions", JSONArray().put(JSONObject().put("kind", "play_next").put("title", "Play next")))
        page.remove("versions")
        if (!page.has("tracks")) page.put("tracks", JSONArray())
        return Album.parse(page)
    }

    /** ⋯'s words for an album downloaded as [a] (null: not downloaded). */
    fun menuWords(a: DownloadAlbum?): String = when (a?.state) {
        null -> "Download"
        DONE -> "Remove download"
        FAILED -> "Download again"
        else -> "Downloading… ${a.done}/${a.tracks.size.coerceAtLeast(1)}"
    }

    /** A tile's badge while it isn't whole: "↓ 3/12", "Waiting", "Failed"; none once done. */
    fun badge(a: DownloadAlbum): String? = when (a.state) {
        DONE -> null
        FAILED -> "Failed"
        QUEUED -> "Waiting"
        else -> "↓ ${a.done}/${a.tracks.size.coerceAtLeast(1)}"
    }

    /** Settings' line: "3 albums · 1.2 GB · 1 on the way", or that nothing is. */
    fun line(list: List<DownloadAlbum>): String {
        if (list.isEmpty()) return "Nothing downloaded yet — on an album, ⋯ → Download."
        val whole = list.count { it.whole }
        val going = list.count { it.state == QUEUED || it.state == DOWNLOADING }
        val failed = list.count { it.state == FAILED }
        return listOfNotNull("$whole album" + (if (whole == 1) "" else "s"), size(list.sumOf { it.bytes }),
            if (going > 0) "$going on the way" else null, if (failed > 0) "$failed failed" else null).joinToString(" · ")
    }

    /** A size as a person reads it: "820 MB", "1.2 GB". */
    fun size(bytes: Long): String = if (bytes >= 1_000_000_000L) String.format(java.util.Locale.ROOT, "%.1f GB", bytes / 1e9)
        else "${(bytes + 500_000) / 1_000_000} MB"

    /** The format choice: its value and its words. */
    val FORMS = listOf(ORIGINAL to "Original", OPUS to "Opus 256 kbps")

    /** What the format chosen means, under the choice. */
    fun formNote(form: String): String = if (form == OPUS) "Opus 256 kbps, 24-bit at 48 kHz: a fraction of the size, for a phone that is short of room."
        else "The files exactly as they are on the server (FLAC stays FLAC, hi-res stays hi-res)."

    const val INFO = "Albums of your library downloaded to this phone, to play here with no server: from an album's ⋯ → Download. " +
        "Original keeps the files exactly as they are on the server; Opus 256 kbps is made by Mallard in Lyrion at 48 kHz from " +
        "24-bit float, a fraction of the size. Only albums of files: never Qobuz's or TIDAL's. They go into “Mallard Downloads” in " +
        "Music on Phone's folder, show on Home as Downloads, and look and play as the server's albums do."
    const val NO_FOLDER = "Choose a folder under Music on Phone first: downloads go into it."
    const val NOT_WRITABLE = "Mallard may read this folder but not save into it. Choose it again to allow downloads."
    const val REMOVE_QUESTION = "Remove this download from the phone? It stays in your library on the server."
}
