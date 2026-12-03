package com.musicd.mallard.client

import org.json.JSONObject

/**
 * The page's UI Settings as a wall of albums is drawn to them (public/app/ui-settings.js, bug list item 51):
 * the grid's layout (Auto, 3 or 2 columns, or a list), the tile size (Auto's columns are the screen's own
 * divided by it) and the text sizes, each a multiplier. The page hands them to the app as JSON when it
 * opens the native Library wall ([ShellRoute.library]); what it doesn't say is the default.
 */
data class WallPrefs(val layout: String = "auto", val tile: Double = 1.0, val text: Double = 1.0, val title: Double = 1.0,
                     /** Home's greeting, its Random Album tile and its Album of the Day (item 236), each shown or not (Settings → Home Screen; item 57). */
                     val greeting: Boolean = true, val random: Boolean = true, val aotd: Boolean = true,
                     /** The side menu's size (UI Settings' Menu size; item 67): its insides zoomed by it, its width not. */
                     val menu: Double = 1.0,
                     /** What the line under a tile says (Appearance → Under album tiles, item 77): "artist", "year" or "quality" (TileLine). */
                     val under: String = "artist") {
    /** The albums as rows (UI Settings' List), not tiles. */
    val list: Boolean get() = layout == "list"

    /**
     * How many columns a screen [widthDp] by [heightDp] has: the page's own breakpoints (style.css, .album-grid: 3 on
     * a phone, 5 or 7 on a tablet by its orientation, 9 from 1200 wide), fixed by "3" or "2", else divided by the tile
     * size, one at least.
     */
    fun cols(widthDp: Int, heightDp: Int): Int {
        if (layout == "3" || layout == "2") return layout.toInt()
        val base = when { widthDp >= 1200 -> 9; widthDp >= 768 -> if (heightDp >= widthDp) 5 else 7; else -> 3 }
        return maxOf(1, Math.round(base / tile).toInt())
    }

    /**
     * The Random albums wall (owner, 3 Dec, item 133; the page's wall-tablet.js): a tablet's is seven columns sideways and
     * five upright, unless the grid is fixed at 3 or 2; a phone's as [cols].
     */
    fun randomCols(widthDp: Int, heightDp: Int): Int =
        if (tablet(widthDp, heightDp) && layout != "3" && layout != "2") (if (widthDp > heightDp) 7 else 5) else cols(widthDp, heightDp)

    /**
     * A tablet's Random albums cover, in dp: ONE size both ways round — the smaller of a seventh of the long side and a
     * fifth of the short one — so the covers keep their size as the tablet turns. Null on a phone or a fixed grid.
     */
    fun randomCover(widthDp: Int, heightDp: Int): Int? {
        if (!tablet(widthDp, heightDp) || layout == "3" || layout == "2") return null
        val long = maxOf(widthDp, heightDp); val short = minOf(widthDp, heightDp)
        return minOf((long - SIDES - 6 * GAP) / 7, (short - SIDES - 4 * GAP) / 5)
    }

    /**
     * How many albums the Random albums wall asks for: a tablet's seven by four sideways; upright five across, five rows
     * when the fifth row's names stay on the screen, else four (owner, 3 Dec); a phone three screens' worth.
     */
    fun randomCount(widthDp: Int, heightDp: Int): Int {
        if (!tablet(widthDp, heightDp)) return 24
        if (widthDp > heightDp) return 28
        val cover = randomCover(widthDp, heightDp) ?: ((minOf(widthDp, heightDp) - SIDES - 4 * GAP) / 5)
        return if (5 * (cover + UNDER) + 4 * ROW_GAP <= heightDp - ROOM_OFF) 25 else 20
    }

    /** A tablet: its smaller side 600 dp or more (Android's own tablet line). */
    private fun tablet(widthDp: Int, heightDp: Int) = minOf(widthDp, heightDp) >= 600

    companion object {
        // The wall's measures (app WallGrid: WALL_PADDING, the grid's gaps, AlbumTile's words, the wall's heading).
        private const val SIDES = 28          // 14 each side
        private const val GAP = 8             // between columns
        private const val ROW_GAP = 12
        private const val UNDER = 70          // under a cover: 11, two lines of title and the artist line
        private const val ROOM_OFF = 78 + 164 + 48   // the bar above, the player and bottom row below, the heading
        private val LAYOUTS = setOf("auto", "3", "2", "list")
        private val TILES = setOf(0.5, 0.75, 0.9, 1.0, 1.1, 1.25, 1.5)
        private val TEXTS = setOf(1.0, 1.1, 1.25, 1.5, 1.75, 2.0)

        /** The page's JSON ({"layout","tile","text","title"}, each as its select's value); null or broken: the defaults. */
        fun parse(json: String?): WallPrefs {
            val j = runCatching { JSONObject(json ?: return WallPrefs()) }.getOrNull() ?: return WallPrefs()
            fun num(key: String, allowed: Set<Double>): Double = j.optString(key, "").toDoubleOrNull()?.takeIf { it in allowed } ?: 1.0
            return WallPrefs(
                layout = j.optString("layout", "auto").takeIf { it in LAYOUTS } ?: "auto",
                tile = num("tile", TILES), text = num("text", TEXTS), title = num("title", TEXTS),
                greeting = j.optString("greeting", "on") != "off", random = j.optString("random", "on") != "off", aotd = j.optString("aotd", "on") != "off", menu = num("menu", TEXTS),
                under = j.optString("under", "artist").takeIf { it in TileLine.MODES } ?: "artist"
            )
        }
    }
}
