package com.musicd.mallard.client

/**
 * A classical Qobuz album as works and movements (owner, 3 Dec, bug-list item 138: "not showing movement and works"):
 * Qobuz's plugin sends one playable row per work ahead of the tracks, then a text heading "Composer: Work" over each
 * work's movements, "--------" after one. Set out as the library page's works (AlbumWorks): the work's row plays it with
 * its own row's tokens. The web's app-album-rules.js `works` is the same rule (lib/appalbumworks.test.js and
 * AppAlbumWorksTest run one table): change one, change both.
 */
object AppAlbumWorks {
    /** A work: its name, its composer (off "Composer: Work"), the tokens of its own row. */
    data class Work(val title: String, val composer: String?, val play: String?, val add: String?, val insert: String?)

    sealed class Line {
        data class Disc(val n: Int) : Line()
        /** A work's row over its movements, [tracks] their places in the rows. */
        data class Head(val work: Work, val tracks: List<Int>) : Line()
        /** Row [i] as a track ([movement]: under a work). */
        data class Row(val i: Int, val movement: Boolean) : Line()
    }

    private val SEPARATOR = Regex("^\\s*-{3,}\\s*$")
    private val DISC = Regex("^(?:disc|cd)\\s*([0-9]{1,3})$", RegexOption.IGNORE_CASE)
    private val COMPOSER = Regex("^([^:0-9]{2,60}):\\s+(.+)$")

    /**
     * [rows] (the page's, facts taken out: AppAlbumFacts.tracks) as works, or null where none: a heading row (text, or a
     * work's own playable row) straight over a track starts a work and the tracks after it are its movements until the next
     * heading or a "--------"; a work's own row ahead of or after the tracks, matched to its heading by name (else by order),
     * is hidden and lends the heading its play; "Disc N" is a disc's heading. Any other row stays as it is.
     */
    fun lines(rows: List<AppRow>): List<Line>? {
        val flags = AppAlbumFacts.trackFlags(rows)
        if (rows.none { it.kind == "playable" && it.tapPlays }) return null
        val first = flags.indexOf(true); val last = flags.lastIndexOf(true)
        val heads = rows.mapIndexed { i, r -> !flags[i] && i + 1 < rows.size && flags[i + 1] && !SEPARATOR.matches(r.title) && (r.kind == "text" || r.kind == "playable") }
        if (heads.indices.none { heads[it] && !DISC.matches(rows[it].title.trim()) }) return null
        val own = rows.indices.filter { i -> rows[i].kind == "playable" && !flags[i] && !heads[i] && (i < first || i > last) }
        val headIdx = heads.indices.filter { heads[it] }
        val lends = LinkedHashMap<Int, Int>()   // own row → its heading
        for (h in headIdx) own.firstOrNull { o -> o !in lends && AppAlbumFacts.fold(rows[o].title) == AppAlbumFacts.fold(rows[h].title) }?.let { lends[it] = h }
        if (lends.isEmpty() && own.size == headIdx.size) own.forEachIndexed { n, o -> lends[o] = headIdx[n] }
        val tokens = lends.entries.associate { (o, h) -> h to rows[o] }
        val out = mutableListOf<Line>()
        var work: Pair<Work, MutableList<Int>>? = null
        fun close() { work?.let { (w, t) -> out[out.indexOfFirst { it is Line.Head && it.work === w }] = Line.Head(w, t.toList()) }; work = null }
        for ((i, r) in rows.withIndex()) {
            if (i in lends) continue
            val title = r.title.trim()
            if (heads[i]) {
                close()
                DISC.matchEntire(title)?.let { out += Line.Disc(it.groupValues[1].toInt()) } ?: run {
                    val by = if (r.kind == "playable") r else tokens[i]
                    val w = Work(title, null, by?.play, by?.add, by?.insert)
                    work = w to mutableListOf(); out += Line.Head(w, emptyList())
                }
                continue
            }
            if (SEPARATOR.matches(title) && !flags[i]) { close(); continue }
            val cur = work
            if (flags[i] && cur != null) { cur.second += i; out += Line.Row(i, true); continue }
            out += Line.Row(i, false)
        }
        close()
        return out.map { l -> if (l is Line.Head) Line.Head(named(l.work, l.tracks.map { rows[it] }), l.tracks) else l }
    }

    /** "Composer: Work" — the composer off where a movement's line ends with the work's own name, else a name before ": ". */
    private fun named(w: Work, movements: List<AppRow>): Work {
        val t = w.title
        val tail = movements.map { (it.subtitle ?: "").split(Regex("\\s+[-\u2013\u2014]\\s+")).last() }.firstOrNull { x ->
            x.isNotEmpty() && t.length > x.length + 2 && AppAlbumFacts.fold(t.takeLast(x.length)) == AppAlbumFacts.fold(x) && Regex(":\\s*$").containsMatchIn(t.dropLast(x.length))
        }
        if (tail != null) return w.copy(composer = t.dropLast(tail.length).replace(Regex(":\\s*$"), "").trim(), title = tail.trim())
        val m = COMPOSER.matchEntire(t) ?: return w
        return w.copy(composer = m.groupValues[1].trim(), title = m.groupValues[2].trim())
    }

    /** Whether the works' rows name their composer: only where the album has several. */
    fun severalComposers(lines: List<Line>): Boolean = lines.mapNotNull { (it as? Line.Head)?.work?.composer }.distinct().size > 1
}
