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
}
