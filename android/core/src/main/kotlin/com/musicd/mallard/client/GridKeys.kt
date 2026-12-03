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

    /**
     * One reading of a grid's lists (owner, 3 Dec: "Index 0 out of bounds for length 0" in AlbumGrid): a screen may hand
     * the grid a LIVE list, which a lazy grid's item lambda reads again whenever it changes, without a new composition.
     * Keys built in composition from the list as it was then met the list as it is now. Every list is copied here, and
     * the keys and each list's first place are made from those copies, so they always agree.
     */
    class Frozen<T>(val lists: List<List<T>>, val keys: List<Any>, val starts: List<Int>)

    fun <T> freeze(lists: List<List<T>>, key: (T) -> Any): Frozen<T> {
        val copies = lists.map { it.toList() }
        val starts = ArrayList<Int>(copies.size)
        var at = 0
        for (l in copies) { starts.add(at); at += l.size }
        return Frozen(copies, of(copies.flatMap { l -> l.map(key) }), starts)
    }
}
