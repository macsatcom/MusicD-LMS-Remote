package com.musicd.mallard.client

/*
 * THE SERVICE'S MARK ON A COVER OF ANY SIZE (owner, 4 Dec, item 202: "The Qobuz and Tidal logos also need to show in the
 * same position on the now playing screens cover art and keep the size ratio to album art. Same for the mini transport
 * bar and bookmark tiles"): an album tile's chip (TileSource: 22 of a ~120 cover, 6 in from its top right corner, a 13
 * glyph, 6 round) as fractions of the cover's side, so Now playing's, the mini player's, the Shelf bar's and each cell of
 * a bookmark's 2 × 2 wear it in the tile's proportion. The page's public/cover-mark.css holds the same four (18.33 %, 5 %,
 * 10.83 %, 5 %; lib/covermark.test.js).
 * An ALBUM PAGE'S cover wears its own, smaller (owner, 5 Dec, item 206: at its top right, "to match everywhere else"): the
 * page's badge as it was, a 28 chip 8 in, a 16 glyph, 8 round, on the phone's 275 sleeve — PAGE_* (cover-mark.css too).
 * Now playing's cover and the share card's wear that size too (owner, 5 Dec, item 209: "Reduce the size of the streaming
 * service logo on the now playing screen and share card"): the card's 47, 14, 27, 13 of its 464 are PAGE_*.
 */
object CoverMark {
    const val CHIP = 22f / 120
    const val INSET = 6f / 120
    const val GLYPH = 13f / 120
    const val ROUND = 6f / 120
    const val PAGE_CHIP = 28f / 275
    const val PAGE_INSET = 8f / 275
    const val PAGE_GLYPH = 16f / 275
    const val PAGE_ROUND = 8f / 275

    /** The mark [source] wears: Qobuz's, TIDAL's, Spotify's, YouSee's or Telmore's; a file of the library (or anything else) none. */
    fun of(source: String?): String? = source?.takeIf { it in SOURCES }

    val SOURCES = setOf("qobuz", "tidal", "spotify", "yousee", "telmore")
}
