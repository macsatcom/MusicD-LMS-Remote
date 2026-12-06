package com.musicd.mallard.client

/**
 * SPLIT SCREEN MODE (owner, 5 Dec, bug-list item 218: "the Searching and building the Music Queue on one Screen", as LMS's
 * web control had it): the phone's page on the left, without its mini player, a hairline, and Now playing with its Queue
 * tab on the right. Switched on in Settings → Appearance, per device; it applies only IN LANDSCAPE (owner, 5 Dec: "for
 * portrait it automatically switches to the single screen UI": wider than tall) and where there is room for both:
 *   - an opened FOLD held sideways ([Kind.FOLD]): wider than tall but no more than 4:3, 600 to 999 wide. Half and half.
 *     (A Pixel Pro Fold's inner screen is nearly square and a little taller than wide held upright: single there.)
 *   - a TABLET held sideways ([Kind.TABLET]): 1000 wide or more. Half and half too (owner, 6 Dec, item 263: "Tablet
 *     webpage and android app split screen view set to 50/50 split"; it was a phone's width, [PHONE]).
 *   - a DESKTOP ([Kind.DESKTOP], the web page only: a fine pointer): 1000 wide or more, the divider moved by the person,
 *     [PHONE] until it is, kept between [MIN_LEFT] and the width less [MIN_RIGHT].
 * Anything else (a phone, any screen upright — a 12.9" iPad upright is 1024 across, a desktop window taller than wide)
 * keeps the ordinary page. The web page's
 * public/split-layout.js holds the same rule; lib/splitlayout.test.js and SplitScreenTest run one table.
 */
object SplitScreen {
    enum class Kind { NONE, FOLD, TABLET, DESKTOP }

    /** The left side on a desktop until the divider is moved: a phone held upright. */
    const val PHONE = 430
    const val MIN_LEFT = 360
    const val MIN_RIGHT = 400
    /** Shorter than this, no room for Now playing beside anything. */
    const val MIN_HEIGHT = 500

    /** What a screen [w] by [h] is for split screen; [fine] a mouse's pointer (the web page on a computer). */
    fun kind(w: Int, h: Int, fine: Boolean = false): Kind = when {
        h < MIN_HEIGHT || w <= h -> Kind.NONE   // landscape only
        w >= 1000 -> if (fine) Kind.DESKTOP else Kind.TABLET
        w >= 600 && 3 * w <= 4 * h -> Kind.FOLD
        else -> Kind.NONE
    }

    /** The left side's width on a screen [w] wide of [kind]; [chosen] where the divider was left (0: never moved). */
    fun left(kind: Kind, w: Int, chosen: Int = 0): Int = when (kind) {
        Kind.NONE -> w
        Kind.FOLD, Kind.TABLET -> w / 2
        Kind.DESKTOP -> (if (chosen > 0) chosen else PHONE).coerceIn(MIN_LEFT, maxOf(MIN_LEFT, w - MIN_RIGHT))
    }

    /** Whether the switch can do anything on this device at all: its SHORTER side at least 600, a tablet's or an opened fold's (a phone's setting is greyed out). */
    fun possible(shortestDp: Int): Boolean = shortestDp >= 600

    const val NAME = "Split Screen Mode"
    const val NOTE = "In landscape only: a tablet or an opened fold held sideways, or a computer."
    const val NOTE_PHONE = "Needs a wider screen than this: a tablet or an opened fold held sideways, or a computer."
    const val INFO = "Search and build the queue at once: the page as on a phone on the left, without its mini player, and Now playing with its Queue tab on the right, always there. On a tablet or an opened fold held sideways the screen is shared half and half, and on a computer the line between them can be dragged. In portrait the ordinary page comes back by itself."
}
