package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

class ArtistSortTest {
    @Test fun threeOrdersNewestFirstByDefault() {
        assertEquals(listOf("year", "year_asc", "title"), ArtistSort.CHOICES.map { it.value })
        assertEquals("year", ArtistSort.of(null))
        assertEquals("year", ArtistSort.of("nonsense"))
        assertEquals("title", ArtistSort.of("title"))
    }

    @Test fun theServerIsAskedInTheChosenOrder() {
        val asked = mutableListOf<String>()
        val lib = LibraryClient { path -> asked += path; org.json.JSONObject("{\"artist\":\"X\",\"primary\":[],\"featured\":[]}") }
        lib.artistAlbums("Black Sabbath", "year_asc")
        lib.artistAlbums("Black Sabbath")
        assertEquals(listOf("/api/artist-albums?artist=Black%20Sabbath&sort=year_asc", "/api/artist-albums?artist=Black%20Sabbath&sort=year"), asked)
    }
}
