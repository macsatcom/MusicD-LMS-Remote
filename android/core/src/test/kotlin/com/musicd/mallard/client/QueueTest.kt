package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class QueueTest {
    // /api/queue's answer: two to come (the first playing), two played (item 253: Lyrion's own rows, oldest first).
    private val view = QueueView.parse(JSONObject(
        """{"items": [{"queue_item_id": 2, "title": "Song 2", "subtitle": "Artist A", "album": "Album One", "image_key": "al-1", "length": 183},
                      {"queue_item_id": 3, "title": "Song 3", "subtitle": "Artist A", "album": "Album One", "image_key": null, "length": null}],
            "played": [{"queue_item_id": 0, "title": "Song 0", "subtitle": "Artist B", "album": "Other", "image_key": null, "length": 61},
                       {"queue_item_id": 1, "title": "Song 1", "subtitle": "Artist A", "album": "Album One", "image_key": "al-1", "length": 200, "tracknum": 4}],
            "cur_index": 2}"""
    ))

    @Test fun `the queue read as the page reads it`() {
        assertEquals(listOf(2L, 3L), view.items.map { it.id })
        assertEquals(listOf("al-1", null), view.items.map { it.imageKey })
        assertEquals(listOf(183, null), view.items.map { it.lengthSeconds })
        assertEquals("2 tracks · 3:03 remaining", view.summary)
        assertEquals("2 played earlier", view.playedText)
        assertEquals("oldest first, the latest against Now playing", listOf("Song 0", "Song 1"), view.played.map { it.title })
        assertEquals("each by its place in Lyrion's list", listOf(0L, 1L), view.played.map { it.id })
        assertEquals(listOf(null, 4), view.played.map { it.trackNum }); assertEquals(listOf(61, 200), view.played.map { it.lengthSeconds })
        assertEquals(4, view.count)
        assertFalse(view.empty)
        assertTrue(QueueView(emptyList(), emptyList()).empty)
        assertFalse("played tracks alone aren't an empty queue", QueueView(emptyList(), view.played).empty)
        assertEquals("Nothing more queued", QueueView(emptyList(), view.played).summary)
        assertEquals("1 track · 1:00 remaining", QueueView(listOf(QueueItem(1, "a", "", "", null, 60)), emptyList()).summary)
    }

    @Test fun `played from here, the tracks above it move to played at once`() {
        val v = view.playedFrom(1)
        assertEquals(listOf("Song 3"), v.items.map { it.title })
        assertEquals(listOf("Song 0", "Song 1", "Song 2"), v.played.map { it.title })
        assertEquals("the same list, its place moved on", 4, v.count)
        assertEquals("nothing to move for the one playing", view, view.playedFrom(0))
        val three = QueueView(listOf("a", "b", "c").mapIndexed { i, t -> QueueItem(i.toLong(), t, "", "", null, 1) }, emptyList())
        assertEquals("oldest first, as the server sends them", listOf("a", "b"), three.playedFrom(2).played.map { it.title })
    }

    @Test fun `the questions asked first, in the page's words`() {
        assertEquals("Play from \"Song 3\"?", QueueView.askPlayFrom("Song 3"))
        assertEquals("Play from \"this track\"?", QueueView.askPlayFrom(""))
        assertEquals("Play \"Song 1\" next?", QueueView.askPlayNext("Song 1"))
        assertEquals("Remove \"Song 3\" from the queue?", QueueView.askRemove(listOf("Song 3")))
        assertEquals("Remove 2 tracks from the queue?", QueueView.askRemove(listOf("a", "b")))
        assertEquals("Clear the queue? Playback stops.", QueueView.ASK_CLEAR)
    }
}
