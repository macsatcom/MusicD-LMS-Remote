package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** The random albums are the server's one set a day (lib/randomalbums.js): a visit asks for it, only Refresh for a new one. */
class RandomAlbumsTest {
    @Test fun `a visit reads today's set, Refresh asks for a new one`() {
        assertEquals("/api/random-albums?count=24", LibraryClient.randomQuery(24, false))
        assertEquals("/api/random-albums?count=24&refresh=1", LibraryClient.randomQuery(24, true))
        assertEquals("/api/random-albums?count=96", LibraryClient.randomQuery(500, false))
    }
}
