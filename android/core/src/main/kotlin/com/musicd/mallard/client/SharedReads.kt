package com.musicd.mallard.client

import java.util.concurrent.CountDownLatch

/**
 * The same read asked twice at once is asked of the server once (bug list item 244).
 *
 * Coming back on screen, Android reports a quick none → off screen → home → on screen, and each part of the app that
 * looks again on that (the reach banner, offline mode, the way home or away, the menu, Home's rows) asked for itself:
 * the server's log showed /status four times and /library/albums six times within a moment, on Lyrion's one thread. Now
 * a read of the same address while one is already on its way waits for that one and is given its answer; nothing is
 * kept after it lands (the next read asks again).
 */
class SharedReads<T> {
    private class Call<T> {
        val done = CountDownLatch(1)
        var value: T? = null
        var error: Throwable? = null
    }

    private val calls = HashMap<String, Call<T>>()

    /**
     * [read] for [key], or the answer of the same key's read already on its way. [copy] is applied to that answer for
     * each caller who joined it (so no two callers share one object they might change).
     */
    fun read(key: String, copy: (T) -> T = { it }, read: () -> T): T {
        val mine: Boolean
        val call: Call<T>
        synchronized(calls) {
            val on = calls[key]
            if (on != null) { call = on; mine = false }
            else { call = Call(); calls[key] = call; mine = true }
        }
        if (!mine) {
            call.done.await()
            call.error?.let { throw it }
            @Suppress("UNCHECKED_CAST")
            return copy(call.value as T)
        }
        try {
            val v = read()
            call.value = v
            return v
        } catch (e: Throwable) {
            call.error = e
            throw e
        } finally {
            synchronized(calls) { calls.remove(key) }
            call.done.countDown()
        }
    }
}
