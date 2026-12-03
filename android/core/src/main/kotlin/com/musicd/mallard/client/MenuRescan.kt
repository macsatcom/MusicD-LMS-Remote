package com.musicd.mallard.client

import org.json.JSONObject

/**
 * The side menu's Rescan library (owner, 3 Dec, bug-list item 162: back above Settings, under the line): Lyrion's own
 * everyday scan first (`POST /api/lms/rescan`, "Look for new and changed media files"), then Mallard's library, which
 * the Mallard Plugin builds again by itself once Lyrion says the scan is done. The phone follows both and says when the
 * library is up to date. The web page's menu-rescan.js says the same words (lib/rescan.test.js holds them).
 */
object MenuRescan {
    const val STARTED = "Lyrion is rescanning. Mallard’s library follows when it finishes."
    const val DONE = "Rescan finished: Mallard’s library is up to date."
    const val FAILED = "Couldn’t start the rescan"
    /** How often the two are looked at, and for how long at most (a large library's first scan takes hours). */
    const val POLL_MS = 3_000L
    const val MAX_MS = 6 * 60 * 60 * 1000L
    /** Mallard's index is built again 2 s after Lyrion's scan ends: looked at once that has begun. */
    const val SETTLE_MS = 3_000L

    /** `/api/lms/settings-info`'s answer: Lyrion still scanning (true), done (false), or not known (null). */
    fun scanning(info: JSONObject?): Boolean? = info?.takeIf { it.has("scanning") }?.optBoolean("scanning")

    /** `/api/search-status`'s answer: Mallard's library ready and not being built. */
    fun ready(status: JSONObject?): Boolean = status != null && status.optBoolean("ready") && !status.optBoolean("building")
}
