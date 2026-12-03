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

    /** A row that is a fact about the album: text, nothing to play, "Label: value" — AFTER the last track (item 138: a
     *  classical album's "Composer: Work" headings come before its movements, and are no facts). */
    private fun factAt(rows: List<AppRow>): List<Boolean> {
        val last = trackFlags(rows).lastIndexOf(true)
        return rows.mapIndexed { i, r -> i > last && r.kind == "text" && r.play == null && r.add == null && FACT.matches(r.title.trim()) }
    }

    /** The rows the track list shows: what plays, and any other text row (a disc's heading, a work's). */
    fun tracks(rows: List<AppRow>): List<AppRow> { val f = factAt(rows); return rows.filterIndexed { i, r -> r.kind == "playable" || (r.kind == "text" && !f[i]) } }

    /** The facts, label and value, in the plugin's order. */
    fun facts(rows: List<AppRow>): List<Pair<String, String>> { val f = factAt(rows); return rows.filterIndexed { i, _ -> f[i] }.mapNotNull { r ->
        FACT.find(r.title.trim())?.let { m -> m.groupValues[1].trim() to m.groupValues[2].trim() }
    } }

    /** Which rows are tracks: what plays on a tap (a work's or a disc's own row doesn't), else every playable row. */
    fun trackFlags(rows: List<AppRow>): List<Boolean> {
        val any = rows.any { it.kind == "playable" && it.tapPlays }
        return rows.map { it.kind == "playable" && (it.tapPlays || !any) }
    }

    /** Each row's number in the track list: a track is counted, a heading isn't (null). */
    fun numbers(rows: List<AppRow>): List<Int?> {
        var n = 0
        return trackFlags(rows).map { if (it) ++n else null }
    }

    /** A name as compared: lower case, its plugin marks (" (Hi-Res)", " [E]") and any "(Year)" off, letters and digits only. */
    internal fun fold(s: String): String = s.lowercase().replace(Regex("\\s*(\\(hi-?res\\)|\\[(e|ai)]|\\((19|20)\\d\\d\\))", RegexOption.IGNORE_CASE), "")
        .replace(Regex("[^\\p{L}\\p{N}]+"), "")

    /** A list of names as its parts: "A, B & C" → A, B, C (folded). */
    private fun parts(s: String?): Set<String> = s.orEmpty().split(Regex("\\s*(?:,|&|/|;)\\s*")).map(::fold).filter { it.isNotEmpty() }.toSet()

    /**
     * The line under a track (owner, 3 Dec, item 137): its artist where it isn't the album's, never the album's own name —
     * Qobuz writes every track "Artist - Album" (a classical one "Artists - Album - Work": [work], item 138), and the
     * library page shows neither; the album's own artists are taken off a list. The web's app-album-rules.js trackLine is
     * the same rule.
     */
    fun trackLine(t: AppRow, album: AppRow, work: String? = null): String? {
        var s = t.subtitle?.trim().orEmpty()
        for (name in listOf(work, album.title)) {
            if (name == null) continue
            val cut = Regex("\\s+[-\u2013\u2014]\\s+").findAll(s).lastOrNull()
            if (cut != null && fold(s.substring(cut.range.last + 1)) == fold(name)) s = s.substring(0, cut.range.first).trim()
        }
        val artist = album.aboutArtist ?: album.subtitle.orEmpty()
        if (s.isEmpty() || fold(s) == fold(artist)) return null
        val own = parts(artist)
        return s.split(Regex("\\s*,\\s*")).filter { it.isNotEmpty() && fold(it) !in own }.joinToString(", ").ifEmpty { null }
    }

    /** Each track's length in seconds, from the service's own tracks: by place when both list as many, else by title; null where unknown. */
    fun seconds(rows: List<AppRow>, tracks: List<StreamingTrack>): List<Double?> {
        val flags = trackFlags(rows)
        val playing = flags.count { it }
        val byTitle = tracks.groupBy { fold(it.title) }.mapValues { it.value.toMutableList() }
        var n = 0
        return rows.mapIndexed { i, r ->
            if (!flags[i]) return@mapIndexed null
            val t = if (playing == tracks.size) tracks[n] else byTitle[fold(r.title)]?.removeFirstOrNull()
            n++
            t?.duration?.takeIf { it > 0 }
        }
    }

    /** Each row's length ("4:05"); null where unknown. */
    fun lengths(rows: List<AppRow>, tracks: List<StreamingTrack>): List<String?> = seconds(rows, tracks).map { d -> d?.let { NowPlayingView.clock(it) } }
}
