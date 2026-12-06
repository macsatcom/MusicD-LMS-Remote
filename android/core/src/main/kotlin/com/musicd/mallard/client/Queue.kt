package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/** A track to come in a room's queue; the first is the one playing. [trackNum]: its number on its album (issue #345). */
data class QueueItem(
    val id: Long, val title: String, val subtitle: String, val album: String, val imageKey: String?, val lengthSeconds: Int?,
    val trackNum: Int? = null,
)

/**
 * A room's queue as the Queue tab shows it (the page's public/queue-edit.js):
 * what is to come, the one playing first, and what has played (item 253: Lyrion's own played tracks, still in its list,
 * oldest first, each by its place — the server keeps the latest 100). Its words are the page's, so the two say the same.
 */
data class QueueView(val items: List<QueueItem>, val played: List<QueueItem> = emptyList(), val cur: Int? = null) {
    /** The queue's length as Lyrion holds it (the played ones too), when the playing track's place is known: a move says it (item 193). */
    val count: Int? get() = cur?.let { it + items.size }

    /** Nothing either side of "Now playing": the empty queue. */
    val empty: Boolean get() = items.isEmpty() && played.isEmpty()

    /** The bar over it: "2 tracks · 0:06 remaining", or that nothing more is queued. */
    val summary: String get() =
        if (items.isEmpty()) "Nothing more queued"
        else "${items.size} track${if (items.size == 1) "" else "s"} · ${NowPlayingView.clock(items.sumOf { it.lengthSeconds ?: 0 }.toDouble())} remaining"

    /** "1 played earlier", the fold-out's words. */
    val playedText: String get() = "${played.size} played earlier"

    /** As it will be once the [k]th track plays from here: those above it played, it "Now playing". */
    fun playedFrom(k: Int): QueueView {
        if (k <= 0 || k >= items.size) return this
        return QueueView(items.drop(k), played + items.take(k), cur?.plus(k))
    }

    companion object {
        /** /api/queue's answer. */
        fun parse(j: JSONObject): QueueView {
            return QueueView(rows(j.optJSONArray("items")).map(::item), rows(j.optJSONArray("played")).map(::item),
                if (j.isNull("cur_index")) null else j.optInt("cur_index", -1).takeIf { it >= 0 })
        }

        private fun item(it: JSONObject) = QueueItem(it.optLong("queue_item_id"), it.optString("title", ""), it.optString("subtitle", ""),
            it.optString("album", ""), it.str("image_key"), if (it.isNull("length")) null else it.optInt("length"), it.optInt("tracknum", 0).takeIf { n -> n > 0 })

        private fun rows(a: JSONArray?) = if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it) }
        private fun JSONObject.str(k: String) = optString(k, "").takeIf { it.isNotEmpty() && !isNull(k) }

        /** The questions the Queue asks before it acts, in the page's words. */
        fun askPlayFrom(title: String) = "Play from \"${title.ifEmpty { "this track" }}\"?"
        fun askPlayNext(track: String) = "Play \"${track.ifEmpty { "this track" }}\" next?"
        fun askRemove(titles: List<String>) = "Remove ${what(titles)} from the queue?"
        const val ASK_CLEAR = "Clear the queue? Playback stops."

        /** "Song 1" in quotes for one, "3 tracks" for more. */
        fun what(titles: List<String>) = if (titles.size == 1) "\"${titles[0].ifEmpty { "this track" }}\"" else "${titles.size} tracks"
    }
}
