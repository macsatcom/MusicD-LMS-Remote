package com.musicd.mallard.client

import org.junit.Test
import org.junit.Assert.assertEquals

/** The Queue's ⋯ (item 193): lib/queueedit.test.js's table, the web page's QueueMenu. Change one, change both. */
class QueueMenuTest {
    @Test fun offersWhatTheSelectionAllows() {
        val rows = listOf(
            Triple(false, 0, 0) to emptyList(),
            Triple(false, 0, 3) to listOf("select", "clear"),
            Triple(true, 0, 3) to listOf("select-all", "done"),
            Triple(true, 0, 0) to listOf("done"),
            Triple(true, 1, 3) to listOf("play-now", "play-next", "move-end", "remove", "select-all", "done"),
            Triple(true, 3, 3) to listOf("play-now", "play-next", "move-end", "remove", "done"),
        )
        for ((a, want) in rows) assertEquals("$a", want, QueueMenu.rows(a.first, a.second, a.third))
        // item 253: [selecting, picked, upcoming, played, among the played] → rows
        val played = listOf(
            listOf(false, 0, 3, 2, false) to listOf("select", "select-played", "clear"),
            listOf(false, 0, 0, 2, false) to listOf("select-played"),
            listOf(true, 0, 3, 2, true) to listOf("select-all", "done"),
            listOf(true, 1, 3, 2, true) to listOf("again-next", "again-from", "again-end", "select-all", "done"),
            listOf(true, 2, 0, 2, true) to listOf("again-next", "again-end", "done"),
            listOf(true, 1, 3, 2, false) to listOf("play-now", "play-next", "move-end", "remove", "select-all", "done"),
        )
        for ((a, want) in played) assertEquals("$a", want, QueueMenu.rows(a[0] as Boolean, a[1] as Int, a[2] as Int, a[3] as Int, a[4] as Boolean))
        assertEquals(listOf("again-next", "again-from", "again-end"), QueueMenu.ONE)
        assertEquals(listOf("Playing next", "3 tracks playing next", "Added to the queue", "2 tracks added to the queue", null),
            listOf(QueueMenu.done("again-next", 1), QueueMenu.done("again-next", 3), QueueMenu.done("again-end", 1), QueueMenu.done("again-end", 2), QueueMenu.done("again-from", 1)))
        assertEquals("Queue", QueueMenu.heading(false, 0))
        assertEquals("Tap tracks to select them", QueueMenu.heading(true, 0))
        assertEquals("1 track selected", QueueMenu.heading(true, 1))
        assertEquals("4 tracks selected", QueueMenu.heading(true, 4))
        assertEquals(mapOf("select" to "Select tracks", "clear" to "Clear upcoming tracks", "play-now" to "Play now", "play-next" to "Play next",
            "move-end" to "Move to end", "remove" to "Remove from queue", "select-all" to "Select all", "done" to "Done",
            "select-played" to "Select played tracks", "again-next" to "Play next", "again-from" to "Play from here", "again-end" to "Add to queue",
            "live-from" to "Play from here"), QueueMenu.LABELS)
        // item 255: an upcoming track's own options
        assertEquals(listOf("live-from", "play-next", "move-end", "remove"), QueueMenu.LIVE)
        assertEquals(listOf("Play from here", "Play next", "Move to end", "Remove"), QueueMenu.LIVE.map(QueueMenu::word))
        assertEquals(listOf("Play next", "Play from here", "Add to queue"), QueueMenu.ONE.map(QueueMenu::word))
    }
}
