package com.musicd.mallard.client

/**
 * The bottom row and the mini player side by side (owner, 6 Dec, item 258: "Tablet webpage and android app - 50/50 split,
 * once the bottom bar is moved the combined bottom button bar and mini transport bar will drop to the bottom of the
 * screen"; "The height will match the mini transport bars height which needs to increase by 15%"; "add back and skip
 * buttons to all the landscape mini transport bars"), as the web page's dock.css: held landscape on a tablet (never a
 * phone, whose shorter side is under [ScreenSize.TABLET_DP]), and never on split screen's left side, which has no mini
 * player. Docked, the row takes the left half and the mini player the right, both [HEIGHT_DP] tall — the docked bar's 97
 * grown by 15% — the cover [COVER_DP], and ⏮ ⏯ ⏭ in Now playing's style; otherwise the mini player over the row, as ever.
 */
object Dock {
    /** The mini player stacked over the row: 97 (hairline 1, meter 9 + 4, 7, cover 64, 12). */
    const val STACKED_DP = 97

    /** Docked, both the row and the mini player: 97 grown by 15%, as the page's --dock-h. */
    const val HEIGHT_DP = 112

    /** The docked mini player's cover, as the page's .mt-art there. */
    const val COVER_DP = 74

    /** The row's share of the foot on a tablet (the page's --dock-nav: a quarter on a computer, which Mallard isn't). */
    const val NAV_SHARE = 0.5f

    /** Whether a screen [widthDp] × [heightDp] (shorter side [smallestWidthDp]) docks; [splitLeft]: split screen's left side. */
    fun docked(widthDp: Int, heightDp: Int, smallestWidthDp: Int, splitLeft: Boolean): Boolean =
        !splitLeft && widthDp > heightDp && !ScreenSize.portraitOnly(smallestWidthDp)

    /** The docked mini player's row of padding around its cover: 1 + 9 + 4 + [ROW_TOP] + cover + [ROW_BOTTOM] = [HEIGHT_DP]. */
    const val ROW_TOP = 10
    const val ROW_BOTTOM = 14
}
