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
        assertEquals("Queue", QueueMenu.heading(false, 0))
        assertEquals("Tap tracks to select them", QueueMenu.heading(true, 0))
        assertEquals("1 track selected", QueueMenu.heading(true, 1))
        assertEquals("4 tracks selected", QueueMenu.heading(true, 4))
        assertEquals(mapOf("select" to "Select tracks", "clear" to "Clear upcoming tracks", "play-now" to "Play now", "play-next" to "Play next",
            "move-end" to "Move to end", "remove" to "Remove from queue", "select-all" to "Select all", "done" to "Done"), QueueMenu.LABELS)
    }
}
