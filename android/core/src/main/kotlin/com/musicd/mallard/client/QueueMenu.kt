package com.musicd.mallard.client

/**
 * The Queue's ⋯ menu (owner, 4 Dec, item 193: "add an overflow menu and add select tracks to it … similar options to
 * what Roon has … Add these same options to the mobile app version"): what it offers for what is chosen. The web page's
 * public/queue-edit.js QueueMenu is the same table (lib/queueedit.test.js = QueueMenuTest). Change one, change both.
 */
object QueueMenu {
    val LABELS: Map<String, String> = linkedMapOf(
        "select" to "Select tracks", "clear" to "Clear upcoming tracks", "play-now" to "Play now", "play-next" to "Play next",
        "move-end" to "Move to end", "remove" to "Remove from queue", "select-all" to "Select all", "done" to "Done",
    )

    /** The rows: [upcoming] is the count of tracks after the playing one, [picked] how many are chosen. */
    fun rows(selecting: Boolean, picked: Int, upcoming: Int): List<String> {
        if (!selecting) return if (upcoming > 0) listOf("select", "clear") else emptyList()
        val all = if (picked < upcoming) listOf("select-all") else emptyList()
        return if (picked > 0) listOf("play-now", "play-next", "move-end", "remove") + all + "done" else all + "done"
    }

    /** The menu's heading. */
    fun heading(selecting: Boolean, picked: Int): String = when {
        !selecting -> "Queue"
        picked == 0 -> "Tap tracks to select them"
        else -> "$picked track${if (picked == 1) "" else "s"} selected"
    }

    /** What is said once it is done ([n] tracks), as the page says it; null: nothing. */
    fun done(id: String, n: Int): String? = when (id) {
        "play-next" -> if (n == 1) "Playing next" else "$n tracks playing next"
        "move-end" -> "Moved to the end"
        "clear" -> "Upcoming tracks cleared"
        else -> null
    }

    /** Asked before the upcoming tracks go. */
    const val ASK_CLEAR = "Clear the upcoming tracks? The playing track carries on."
}
