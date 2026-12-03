package com.musicd.mallard.client

/**
 * A classical album's Tracks list as works and movements (owner, 3 Dec, bug-list item 131; the web page's
 * public/album-works.js lays it out the same): the album's discs heading the list when its works span two or more;
 * each named work's row over its movements, each movement a track row named as a movement; a one-track work its row
 * alone; a plain track as it is. Track rows are numbered by their place on their disc (a one-track work's track still
 * counts), as the page's counter numbers them. The app draws these lines (AlbumWorks.kt).
 */
object AlbumWorks {
    sealed class Line {
        data class Disc(val n: Long) : Line()
        /** A named work: [tracks] its movements' places, played together. */
        data class Head(val work: Work, val tracks: List<Int>) : Line()
        /** A track's row: [i] its place, [title] its name (as a movement where [movement]), [number] its place on its disc. */
        data class Row(val i: Int, val title: String, val movement: Boolean, val number: Int) : Line()
    }

    /** [a]'s list as works, or null when it has none (the plain list). */
    fun lines(a: Album): List<Line>? {
        if (!a.classical) return null
        val discOf = AlbumDiscs.of(a.tracks.map { it.disc })
        val number = IntArray(a.tracks.size).also { n -> var last = -1; var c = 0
            discOf.forEachIndexed { i, d -> if (d != last) { last = d; c = 0 }; n[i] = ++c } }
        val discs = a.works.mapNotNull { it.disc }.distinct().size > 1
        val out = mutableListOf<Line>()
        var disc: Long? = null
        for (w in a.works) {
            val ms = w.movements.filter { it.track in a.tracks.indices }
            if (ms.isEmpty()) continue
            val d = w.disc
            if (discs && d != null && d != disc) { disc = d; out += Line.Disc(d) }
            if (w.title == null) { val i = ms[0].track; out += Line.Row(i, a.tracks[i].title, false, number[i]); continue }
            out += Line.Head(w, ms.map { it.track })
            if (ms.size > 1) for (m in ms) out += Line.Row(m.track, m.title, true, number[m.track])
        }
        return out
    }

    /**
     * The line under the composers: who performs it, then the conductor named as such. With no performer named, the
     * album's artist (the orchestra, mostly) leads, unless it is a composer or the conductor (the web page's same rule).
     */
    fun performers(a: Album): List<String> {
        val same = { x: String, y: String? -> y != null && x.trim().equals(y.trim(), ignoreCase = true) }
        val artist = a.album.subtitle.takeIf { s -> s.isNotBlank() && a.composers.none { same(s, it) } && !same(s, a.conductor) }
        return a.performers.ifEmpty { listOfNotNull(artist) } + listOfNotNull(a.conductor?.let { "$it, conductor" })
    }

    /** Whether a work's rows name its composer: only where the album has several. */
    fun severalComposers(a: Album): Boolean = a.works.mapNotNull { it.composer }.distinct().size > 1
}
