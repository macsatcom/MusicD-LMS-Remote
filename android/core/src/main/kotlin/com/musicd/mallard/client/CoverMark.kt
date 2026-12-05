package com.musicd.mallard.client

/*
 * THE SERVICE'S MARK ON A COVER OF ANY SIZE (owner, 4 Dec, item 202: "The Qobuz and Tidal logos also need to show in the
 * same position on the now playing screens cover art and keep the size ratio to album art. Same for the mini transport
 * bar and bookmark tiles"): an album tile's chip (TileSource: 22 of a ~120 cover, 6 in from its top right corner, a 13
 * glyph, 6 round) as fractions of the cover's side, so Now playing's, the mini player's, the Shelf bar's and each cell of
 * a bookmark's 2 × 2 wear it in the tile's proportion. The page's public/cover-mark.css holds the same four (18.33 %, 5 %,
 * 10.83 %, 5 %; lib/covermark.test.js), and the share card's 85, 23, 50, 23 of its 464 are them.
 */
object CoverMark {
    const val CHIP = 22f / 120
    const val INSET = 6f / 120
    const val GLYPH = 13f / 120
    const val ROUND = 6f / 120

    /** The mark [source] wears: Qobuz's or TIDAL's; a file of the library (or anything else) none. */
    fun of(source: String?): String? = source?.takeIf { it == "qobuz" || it == "tidal" }
}
