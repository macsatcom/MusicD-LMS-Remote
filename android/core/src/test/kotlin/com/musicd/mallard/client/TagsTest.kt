package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

/** The Tags sheets say what the page's do (public/tags.js; lib/tagsui.test.js holds the same table). */
class TagsTest {
    @Test fun countsSaidAsThePageSaysThem() {
        assertEquals("1 album", Tags.albums(1))
        assertEquals("0 albums", Tags.albums(0))
        assertEquals("1,234 albums", Tags.albums(1234))
    }

    @Test fun aTypedNameTidiedAsTheServerKeepsIt() {
        assertEquals("Road trip", Tags.clean("  Road \t trip "))
        assertEquals(40, Tags.clean("x".repeat(55)).length)
        assertEquals("", Tags.clean("   "))
    }

    @Test fun aSheetKeepsTheTagsItHasShown() {
        val seen = mutableListOf<String>()
        assertEquals(listOf(Tag("Gym", 1), Tag("road trip", 2)), Tags.keep(seen, listOf(Tag("road trip", 2), Tag("Gym", 1))))
        assertEquals(listOf(Tag("Gym", 0), Tag("road trip", 2)), Tags.keep(seen, listOf(Tag("road trip", 2))), "the last album untagged: still there to tick")
    }

    @Test fun theServersAnswersRead() {
        val a = Tags.parseAlbum(JSONObject("""{"tags":["Live",""],"all":[{"name":"Live","count":3},{"name":"","count":1},{"count":2,"name":"Gym"}]}"""))
        assertEquals(listOf("Live"), a.mine)
        assertEquals(listOf(Tag("Live", 3), Tag("Gym", 2)), a.all)
        val b = Tags.body(listOf(3L, 7L), listOf("Gym"), emptyList())
        assertEquals("[3,7] [\"Gym\"] []", b.getJSONArray("offsets").toString() + " " + b.getJSONArray("add") + " " + b.getJSONArray("remove"))
        assertEquals("sort=album&dir=asc&tag=Road+trip", Tags.view("Road trip").query())
    }

    private fun assertEquals(want: Any?, got: Any?, why: String) = org.junit.Assert.assertEquals(why, want, got)

    /** Item 156: the same table as lib/tagsui.test.js. */
    @Test fun whatATagIsOn() {
        assertEquals("3 albums · 1 artist · 12 tracks", Tags.counts(Tag("x", 3, 1, 12)))
        assertEquals("2 artists", Tags.counts(Tag("x", 0, 2, 0)))
        assertEquals("1 album · 1 track", Tags.counts(Tag("x", 1, 0, 1)))
        assertEquals("1,500 albums", Tags.counts(Tag("x", 1500)))
        assertEquals("Nothing yet", Tags.counts(Tag("x", 0, 0, 0)))
    }

    @Test fun aTagsPage() {
        val j = org.json.JSONObject("""{"name":"Gym","album_count":250,"albums":[{"offset":2,"title":"In Rainbows","subtitle":"Radiohead"}],
            "artists":[{"name":"P!nk","albumCount":0,"image_key":null},{"name":"Low","albumCount":3,"image_key":"k1"}],"tracks":[],"missing":2}""")
        val p = Tags.parsePage(j)
        assertEquals(listOf(TagTab("albums", "Albums", 250), TagTab("artists", "Artists", 2)), Tags.tabs(p))
        assertEquals(null, p.artists[0].imageKey); assertEquals("k1", p.artists[1].imageKey)
        assertEquals(listOf(TagTab("tracks", "Tracks", 1)), Tags.tabs(p.copy(albumCount = 0, artists = emptyList(), tracks = listOf(TagTrack(0, 1, "t", "a", "b", null, 45.0)))))
        assertEquals(emptyList<TagTab>(), Tags.tabs(null))
        assertEquals(listOf("", "0:05", "1:05", "10:00", "1:00:00", "1:02:05", ""), listOf(0.0, 5.0, 65.0, 599.6, 3600.0, 3725.0, -1.0).map(Tags::clock))
        assertEquals("2 tagged tracks aren't in the library now.", Tags.missing(2))
        assertEquals("/api/tags/page?name=Late%20night%20%26%20gym", Tags.pagePath("Late night & gym"))
    }

    @Test fun artistsAndTracksAreSent() {
        val a = Tags.bodyArtist("P!nk", listOf("Gym"), emptyList())
        assertEquals("P!nk", a.getJSONArray("artists").getString(0))
        val t = Tags.bodyTracks(7, listOf(1, 3), emptyList(), listOf("Gym"))
        assertEquals(3, t.getJSONArray("tracks").getJSONObject(1).getInt("index")); assertEquals(7L, t.getJSONArray("tracks").getJSONObject(0).getLong("offset"))
        val one = Tags.parseTrack(org.json.JSONObject("""{"tracks":[[],["Gym"]],"all":[{"name":"Gym","count":0,"artists":1,"tracks":2}]}"""), 1)
        assertEquals(listOf("Gym"), one.mine); assertEquals(Tag("Gym", 0, 1, 2), one.all[0])
        assertEquals(emptyList<String>(), Tags.parseTrack(org.json.JSONObject("""{"tracks":[]}"""), 4).mine)
        assertEquals("For the 3 tracks you chose", Tags.forTracks(3)); assertEquals("For the track you chose", Tags.forTracks(1))
    }

    @Test fun pillsAreEveryTagOnce() {
        // The same table as lib/tagpills.test.js (item 165): the owner's then the files', each once whatever its case.
        assertEquals(listOf("Late night", "Shoegaze", "Dream Pop"), Tags.pillsOf(listOf("Late night", "Shoegaze"), listOf("shoegaze", "Dream Pop")))
        assertEquals(listOf("Rock", "Prog"), Tags.pillsOf(listOf("Rock", " Prog ", ""), emptyList()))
        assertEquals(emptyList<String>(), Tags.pillsOf(emptyList(), emptyList()))
    }
}
