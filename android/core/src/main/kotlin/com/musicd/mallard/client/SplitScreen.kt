package com.musicd.mallard.client

/**
 * SPLIT SCREEN MODE (owner, 5 Dec, bug-list item 218: "the Searching and building the Music Queue on one Screen", as LMS's
 * web control had it): the phone's page on the left, without its mini player, a hairline, and Now playing with its Queue
 * tab on the right. Switched on in Settings → Appearance, per device; it applies only where there is room for both:
 *   - an opened FOLD ([Kind.FOLD]): nearly square (between 3:4 and 4:3) and 600 to 999 wide — a Pixel Pro Fold's inner
 *     screen is about 690 to 790 across. Half and half.
 *   - a TABLET held sideways ([Kind.TABLET]): 1000 wide or more. The left side a phone's width, [PHONE].
 *   - a DESKTOP ([Kind.DESKTOP], the web page only: a fine pointer): 1000 wide or more, the divider moved by the person,
 *     [PHONE] until it is, kept between [MIN_LEFT] and the width less [MIN_RIGHT].
 * Anything else (a phone, a tablet upright: an iPad is 820 across) keeps the ordinary page. The web page's
 * public/split-layout.js holds the same rule; lib/splitlayout.test.js and SplitScreenTest run one table.
 */
object SplitScreen {
    enum class Kind { NONE, FOLD, TABLET, DESKTOP }

    /** The left side on a tablet, and on a desktop until the divider is moved: a phone held upright. */
    const val PHONE = 430
    const val MIN_LEFT = 360
    const val MIN_RIGHT = 400
    /** Shorter than this, no room for Now playing beside anything. */
    const val MIN_HEIGHT = 500

    /** What a screen [w] by [h] is for split screen; [fine] a mouse's pointer (the web page on a computer). */
    fun kind(w: Int, h: Int, fine: Boolean = false): Kind = when {
        h < MIN_HEIGHT -> Kind.NONE
        w >= 1000 -> if (fine) Kind.DESKTOP else Kind.TABLET
        w >= 600 && 4 * w >= 3 * h && 3 * w <= 4 * h -> Kind.FOLD
        else -> Kind.NONE
    }

    /** The left side's width on a screen [w] wide of [kind]; [chosen] where the divider was left (0: never moved). */
    fun left(kind: Kind, w: Int, chosen: Int = 0): Int = when (kind) {
        Kind.NONE -> w
        Kind.FOLD -> w / 2
        Kind.TABLET -> PHONE
        Kind.DESKTOP -> (if (chosen > 0) chosen else PHONE).coerceIn(MIN_LEFT, maxOf(MIN_LEFT, w - MIN_RIGHT))
    }

    /** Whether the switch can do anything on this device at all: its SHORTER side at least 600, a tablet's or an opened fold's (a phone's setting is greyed out). */
    fun possible(shortestDp: Int): Boolean = shortestDp >= 600

    const val NAME = "Split Screen Mode"
    const val NOTE = "Needs a wide screen: a tablet held sideways, a fold opened or a computer."
    const val NOTE_PHONE = "Needs a wider screen than this: a tablet held sideways, a fold opened or a computer."
    const val INFO = "Search and build the queue at once: the page as on a phone on the left, without its mini player, and Now playing with its Queue tab on the right, always there. On a tablet held sideways the left side is a phone's width, on a fold opened the screen is shared half and half, and on a computer the line between them can be dragged. A tablet upright keeps the ordinary page."
}
