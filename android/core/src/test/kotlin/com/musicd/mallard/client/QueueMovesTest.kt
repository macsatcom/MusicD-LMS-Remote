package com.musicd.mallard.client

import org.junit.Test
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue

/** Moving tracks on the phone's own list (item 193): lib/queuemove.test.js's cases, the server's planner. */
class QueueMovesTest {
    private fun apply(list: List<Int>, moves: List<Pair<Int, Int>>): List<Int> {
        val l = list.toMutableList(); for ((f, t) in moves) l.add(t, l.removeAt(f)); return l
    }

    @Test fun aGroupMovesAsOne() {
        assertEquals(listOf(1, 3, 0, 2, 4, 5), QueueMoves.orderAfter(6, listOf(1, 3), 0))
        assertEquals(listOf(0, 2, 1, 3, 4, 5), QueueMoves.orderAfter(6, listOf(1, 3), 2))
        assertEquals(listOf(0, 2, 4, 5, 1, 3), QueueMoves.orderAfter(6, listOf(1, 3), 99))
        assertEquals(listOf(3, 0, 1, 2), QueueMoves.orderAfter(4, listOf(3, 3, 9, -1), 0))
        assertEquals(listOf(0, 1, 2), QueueMoves.orderAfter(3, emptyList(), 1))
    }

    @Test fun theStepsMakeThatOrderTheShorterWayRound() {
        assertEquals(listOf(1 to 4), QueueMoves.movesFor(QueueMoves.orderAfter(5, listOf(1), 4)))
        assertEquals(listOf(4 to 1), QueueMoves.movesFor(QueueMoves.orderAfter(5, listOf(4), 1)))
        assertEquals(listOf(1 to 0, 3 to 1), QueueMoves.movesFor(QueueMoves.orderAfter(6, listOf(1, 3), 0)))
        assertEquals(emptyList<Pair<Int, Int>>(), QueueMoves.movesFor(listOf(0, 1, 2)))
        val rnd = java.util.Random(7)
        repeat(2000) {
            val n = 1 + rnd.nextInt(10)
            val picked = (0 until n).filter { rnd.nextDouble() < 0.35 }
            val to = rnd.nextInt(n - picked.size + 1)
            val want = QueueMoves.orderAfter(n, picked, to)
            val moves = QueueMoves.movesFor(want)
            assertEquals("n $n picked $picked to $to", want, apply((0 until n).toList(), moves))
            assertTrue(moves.size <= picked.size + minOf(picked.size, n - picked.size))
        }
    }

    @Test fun aMovesPlan() {
        val p = QueueMoves.plan(8, 2, listOf(6, 4), 3, null)
        assertEquals(listOf(0, 1, 2, 4, 6, 3, 5, 7), p.want)
        assertEquals(3, p.first)
        assertEquals(listOf(0, 1, 2, 6, 7, 3, 4, 5), QueueMoves.plan(8, 2, listOf(6, 7), null, "next").want)
        assertEquals(listOf(0, 1, 2, 4, 5, 6, 7, 3), QueueMoves.plan(8, 2, listOf(3), null, "end").want)
        assertEquals(listOf(0, 1, 2, 3, 4, 6, 7, 5), QueueMoves.plan(8, 2, listOf(5), null, null).want)
        assertEquals(emptyList<Pair<Int, Int>>(), QueueMoves.plan(5, 2, listOf(3, 4), null, "next").moves)
        for ((ids, before) in listOf(listOf(2) to null, listOf(1) to null, listOf(8) to null, emptyList<Int>() to null, listOf(5) to 2, listOf(5) to 5, listOf(5) to 99)) {
            assertNotNull("$ids before $before", QueueMoves.plan(8, 2, ids, before, null).error)
        }
        assertNull(QueueMoves.plan(8, 2, listOf(5), 3, null).error)
    }
}
