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
        "select-played" to "Select played tracks", "again-next" to "Play next", "again-from" to "Play from here", "again-end" to "Add to queue",
        "live-from" to "Play from here",
    )

    /** A played track's own options (item 253: tapped, in the zone picker's look): Play next, Play from here, Add to queue. */
    val ONE: List<String> = listOf("again-next", "again-from", "again-end")

    /** An upcoming track's own options (item 255: tapped, the same look): Play from here, Play next, Move to end, Remove. */
    val LIVE: List<String> = listOf("live-from", "play-next", "move-end", "remove")

    /** A button's word in a track's options: its label, Remove short. */
    fun word(id: String): String = if (id == "remove") "Remove" else LABELS.getValue(id)

    /**
     * The rows: [upcoming] is the count of tracks after the playing one, [played] of those before it (item 253), [picked]
     * how many are chosen — among the played ones while [inPlayed] (they are put in again: Play next, Play from here for
     * one, Add to queue), else among the upcoming.
     */
    fun rows(selecting: Boolean, picked: Int, upcoming: Int, played: Int = 0, inPlayed: Boolean = false): List<String> {
        if (!selecting) return (if (upcoming > 0) listOf("select") else emptyList()) + (if (played > 0) listOf("select-played") else emptyList()) +
            (if (upcoming > 0) listOf("clear") else emptyList())
        if (inPlayed) {
            val all = if (picked < played) listOf("select-all") else emptyList()
            return if (picked > 0) listOf("again-next") + (if (picked == 1) listOf("again-from") else emptyList()) + "again-end" + all + "done" else all + "done"
        }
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
        "play-next", "again-next" -> if (n == 1) "Playing next" else "$n tracks playing next"
        "again-end" -> if (n == 1) "Added to the queue" else "$n tracks added to the queue"
        "move-end" -> "Moved to the end"
        "clear" -> "Upcoming tracks cleared"
        else -> null
    }

    /** Asked before the upcoming tracks go. */
    const val ASK_CLEAR = "Clear the upcoming tracks? The playing track carries on."
}
