package com.musicd.mallard.client

/**
 * The keys of a grid's albums (item 129): a lazy grid stops the app when two items share a key, and a list from the
 * server can name one album twice (two copies of it played, an album in two of an artist page's blocks). Each album
 * is its offset (a Home row's tile its own key); the same key again is "key#n", the n-th repeat, so every key is unique
 * and the first keeps its plain key (its place and scroll position stay as they were).
 */
object GridKeys {
    fun of(offsets: List<Any>): List<Any> {
        val seen = HashMap<Any, Int>()
        return offsets.map { o ->
            val n = seen.getOrDefault(o, 0)
            seen[o] = n + 1
            if (n == 0) o else "$o#$n"
        }
    }
}
