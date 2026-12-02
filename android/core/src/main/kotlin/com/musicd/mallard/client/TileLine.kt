package com.musicd.mallard.client

/**
 * THE LINE UNDER AN ALBUM TILE (owner, 2 Dec, bug-list item 77): Settings → Appearance → Under album tiles — "Artist" (as
 * it always was), "Artist · Year" or "Artist · Year · Quality", each only what is known. The web page's tile-line.js says
 * the same words (TileLineTest and lib/tileline.test.js run one table): change one, change both.
 */
object TileLine {
    val MODES = setOf("artist", "year", "quality")

    /** The line: [artist], then [year] (year, quality) and [quality] (quality) when known, " · " between. */
    fun of(artist: String?, year: Int?, quality: String?, under: String): String {
        val parts = ArrayList<String>()
        artist?.trim()?.takeIf { it.isNotEmpty() }?.let { parts += it }
        if ((under == "year" || under == "quality") && year != null && year > 0) parts += year.toString()
        if (under == "quality") quality?.trim()?.takeIf { it.isNotEmpty() }?.let { parts += it }
        return parts.joinToString(" · ")
    }

    /** [a]'s line as [prefs] asks. */
    fun of(a: AlbumSummary, prefs: WallPrefs): String = of(a.subtitle, a.year, a.quality, prefs.under)
}
