package com.musicd.mallard.client

/**
 * Moving tracks in a queue by their grab pads (item 193) = lib/queuemove.js + lib/queue-routes.js movePlan (the server's)
 * and QueueMove.pm (the plugin's), for the phone's own list (ExoPlayer's moveMediaItem takes the track out at <from> and
 * puts it back at <to> of what is left, as Lyrion's `playlist move` does). QueueMovesTest runs the server's cases.
 */
object QueueMoves {
    /** The old index at each new place after [picked] move together, in their own order, to [to] among the others. */
    fun orderAfter(n: Int, picked: List<Int>, to: Int?): List<Int> {
        val set = picked.filter { it in 0 until n }.toSet()
        val group = (0 until n).filter { it in set }
        val rest = (0 until n).filter { it !in set }
        val at = (to ?: rest.size).coerceIn(0, rest.size)
        return rest.take(at) + group + rest.drop(at)
    }

    /** The [from, to] steps that make [want], planned from the top and from the bottom, the shorter taken. */
    fun movesFor(want: List<Int>): List<Pair<Int, Int>> {
        fun plan(down: Boolean): List<Pair<Int, Int>> {
            val cur = want.indices.toMutableList()
            val moves = ArrayList<Pair<Int, Int>>()
            for (k in want.indices) {
                val p = if (down) want.size - 1 - k else k
                if (cur[p] == want[p]) continue
                val q = cur.indexOf(want[p])
                cur.add(p, cur.removeAt(q))
                moves.add(q to p)
            }
            return moves
        }
        val a = plan(false); val b = plan(true)
        return if (b.size < a.size) b else a
    }

    /** A move's plan: the steps and where the lowest chosen track lands ([first]), or [error]. */
    data class Plan(val want: List<Int> = emptyList(), val moves: List<Pair<Int, Int>> = emptyList(), val first: Int = -1, val error: String? = null)

    /**
     * [ids] (places in a queue of [n] whose playing track is [cur]) put before [before], or [place] "next" / "end";
     * only tracks after the playing one move and none lands above it (movePlan's rules).
     */
    fun plan(n: Int, cur: Int, ids: List<Int>, before: Int?, place: String?): Plan {
        if (ids.isEmpty() || ids.any { it <= cur || it >= n }) return Plan(error = "Only tracks after the playing one move")
        val picked = ids.toSet()
        val rest = (0 until n).filter { it !in picked }
        val b = when (place) {
            "next" -> rest.firstOrNull { it > cur }
            "end" -> null
            else -> before?.also { if (it <= cur || it >= n || it in picked) return Plan(error = "Tracks can't go there") }
        }
        val want = orderAfter(n, ids, if (b == null) rest.size else rest.indexOf(b))
        return Plan(want, movesFor(want), want.indexOf(ids.min()))
    }
}
