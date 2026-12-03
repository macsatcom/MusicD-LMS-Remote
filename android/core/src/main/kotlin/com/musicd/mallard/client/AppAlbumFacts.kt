package com.musicd.mallard.client

/*
 * A plugin album page's rows, split (owner, 2 Dec, item 113): Qobuz's album menu ends with what it knows of the album —
 * "Version: 2022 Remaster", "Genre: Alternative & Indie", "Duration: 1:56:03", "Released at: 10/29/2002" — as text rows,
 * and the page listed them as numbered tracks. They are the album's facts, and belong under About; only what plays is a
 * numbered track. The web app's app-album.js holds the same rule (FACT): change one, change both.
 */
object AppAlbumFacts {
    /** "Label: value", the label short and on one line. */
    private val FACT = Regex("^([^:\\n]{1,40}):\\s+(\\S.*)$")

    /** A row that is a fact about the album: text, nothing to play, "Label: value". */
    fun isFact(r: AppRow): Boolean = r.kind == "text" && r.play == null && r.add == null && FACT.matches(r.title.trim())

    /** The rows the track list shows: what plays, and any other text row (a disc's heading). */
    fun tracks(rows: List<AppRow>): List<AppRow> = rows.filter { it.kind == "playable" || (it.kind == "text" && !isFact(it)) }

    /** The facts, label and value, in the plugin's order. */
    fun facts(rows: List<AppRow>): List<Pair<String, String>> = rows.filter(::isFact).mapNotNull { r ->
        FACT.find(r.title.trim())?.let { m -> m.groupValues[1].trim() to m.groupValues[2].trim() }
    }

    /** Each row's number in the track list: what plays is counted, a heading isn't (null). */
    fun numbers(rows: List<AppRow>): List<Int?> {
        var n = 0
        return rows.map { if (it.kind == "playable") ++n else null }
    }

    /** A name as compared: lower case, its plugin marks (" (Hi-Res)", " [E]") and any "(Year)" off, letters and digits only. */
    private fun fold(s: String): String = s.lowercase().replace(Regex("\\s*(\\(hi-?res\\)|\\[(e|ai)]|\\((19|20)\\d\\d\\))", RegexOption.IGNORE_CASE), "")
        .replace(Regex("[^\\p{L}\\p{N}]+"), "")

    /**
     * The line under a track (owner, 3 Dec, item 137): its artist where it isn't the album's, never the album's own name —
     * Qobuz writes every track "Artist - Album", and the library page shows neither. The web's app-album.js trackLine is
     * the same rule.
     */
    fun trackLine(t: AppRow, album: AppRow): String? {
        var s = t.subtitle?.trim().orEmpty()
        val cut = Regex("\\s+[-\u2013\u2014]\\s+").findAll(s).lastOrNull()
        if (cut != null && fold(s.substring(cut.range.last + 1)) == fold(album.title)) s = s.substring(0, cut.range.first).trim()
        if (s.isEmpty() || fold(s) == fold(album.aboutArtist ?: album.subtitle.orEmpty())) return null
        return s
    }

    /** Each row's length ("4:05"), from the service's own tracks: by place when both list as many, else by title; null where unknown. */
    fun lengths(rows: List<AppRow>, tracks: List<StreamingTrack>): List<String?> {
        val playing = rows.count { it.kind == "playable" }
        val byTitle = tracks.groupBy { fold(it.title) }.mapValues { it.value.toMutableList() }
        var n = 0
        return rows.map { r ->
            if (r.kind != "playable") return@map null
            val t = if (playing == tracks.size) tracks[n] else byTitle[fold(r.title)]?.removeFirstOrNull()
            n++
            t?.duration?.let { NowPlayingView.clock(it) }
        }
    }
}
