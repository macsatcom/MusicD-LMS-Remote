package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/** The same read asked twice at once goes to the server once (item 244). */
class SharedReadsTest {
    private val shared = SharedReads<MutableList<String>>()
    private val asked = AtomicInteger()
    private val release = CountDownLatch(1)
    private val started = CountDownLatch(1)

    private fun slow(answer: String): () -> MutableList<String> = {
        asked.incrementAndGet(); started.countDown(); release.await(5, TimeUnit.SECONDS); mutableListOf(answer)
    }

    /** [n] callers of [key] at once, the first held until all have asked; their answers. */
    private fun together(n: Int, key: (Int) -> String, read: (Int) -> () -> MutableList<String>): List<Any> {
        val out = arrayOfNulls<Any>(n)
        val first = Thread { out[0] = runCatching { shared.read(key(0), { it.toMutableList() }, read(0)) }.let { it.getOrNull() ?: it.exceptionOrNull()!! } }
        first.start(); started.await(5, TimeUnit.SECONDS)
        val rest = (1 until n).map { i -> Thread { out[i] = runCatching { shared.read(key(i), { it.toMutableList() }, read(i)) }.let { it.getOrNull() ?: it.exceptionOrNull()!! } }.also { it.start() } }
        Thread.sleep(150)   // the others are waiting on the first by now
        release.countDown()
        (listOf(first) + rest).forEach { it.join(5_000) }
        return out.map { it!! }
    }

    @Test fun `four at once, the server asked once, each given the answer`() {
        val got = together(4, { "/api/status" }) { slow("ok") }
        assertEquals(1, asked.get())
        got.forEach { assertEquals(listOf("ok"), it) }
        assertNotSame("a caller who joined has its own copy", got[0], got[1])
    }

    @Test fun `a different address is its own read`() {
        val got = together(2, { "/api/a$it" }) { i -> if (i == 0) slow("a") else ({ asked.incrementAndGet(); mutableListOf("b") }) }
        assertEquals(2, asked.get())
        assertEquals(listOf(listOf("a"), listOf("b")), got)
    }

    @Test fun `a read that failed fails for those who joined it too`() {
        val got = together(3, { "/api/x" }) { { asked.incrementAndGet(); started.countDown(); release.await(5, TimeUnit.SECONDS); throw IllegalStateException("timeout") } }
        assertEquals(1, asked.get())
        got.forEach { assertTrue(it is IllegalStateException) }
    }

    @Test fun `nothing kept once it landed, the next read asks again`() {
        shared.read("/api/status") { asked.incrementAndGet(); mutableListOf("one") }
        val again = shared.read("/api/status") { asked.incrementAndGet(); mutableListOf("two") }
        assertEquals(2, asked.get())
        assertEquals(listOf("two"), again)
    }
}
