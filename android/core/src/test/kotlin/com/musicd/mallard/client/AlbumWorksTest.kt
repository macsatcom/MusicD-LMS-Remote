package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A classical album's list as works (item 131): the same album and the same lines as the web page's end-to-end. */
class AlbumWorksTest {
    private val page = """{"album":{"offset":6,"title":"Symphonies 5 & 7","subtitle":"Berliner Philharmoniker","composers":["Ludwig van Beethoven"],"conductor":"Herbert von Karajan"},
      "tracks":[{"track_id":0,"title":"Symphony No. 5 in C minor, Op. 67: I. Allegro con brio","length":450,"disc":1},
                {"track_id":1,"title":"Symphony No. 5 in C minor, Op. 67: II. Andante con moto","length":600,"disc":1},
                {"track_id":2,"title":"Egmont Overture, Op. 84","length":520,"disc":1},
                {"track_id":3,"title":"Symphony No. 7 in A major, Op. 92: I. Poco sostenuto – Vivace","length":800,"disc":2},
                {"track_id":4,"title":"Symphony No. 7 in A major, Op. 92: II. Allegretto","length":500,"disc":2}],
      "works":[{"title":"Symphony No. 5 in C minor, Op. 67","composer":"Ludwig van Beethoven","conductor":"Herbert von Karajan","performers":[],"disc":1,"length":1050,
                "movements":[{"track":0,"title":"I. Allegro con brio"},{"track":1,"title":"II. Andante con moto"}]},
               {"title":"Egmont Overture, Op. 84","composer":"Ludwig van Beethoven","conductor":"Herbert von Karajan","performers":[],"disc":1,"length":520,
                "movements":[{"track":2,"title":"Egmont Overture, Op. 84"}]},
               {"title":"Symphony No. 7 in A major, Op. 92","composer":"Ludwig van Beethoven","conductor":"Herbert von Karajan","performers":[],"disc":2,"length":1300,
                "movements":[{"track":3,"title":"I. Poco sostenuto – Vivace"},{"track":4,"title":"II. Allegretto"}]}]}"""

    private fun said(l: AlbumWorks.Line) = when (l) {
        is AlbumWorks.Line.Disc -> "D ${l.n}"
        is AlbumWorks.Line.Head -> "W ${l.work.title} ${l.tracks}"
        is AlbumWorks.Line.Row -> (if (l.movement) "  M " else "T ") + "${l.number} ${l.title}"
    }

    @Test fun discsHeadTheWorksAndEachMovementIsNumberedOnItsDisc() {
        val a = Album.parse(JSONObject(page))
        assertEquals(listOf("Ludwig van Beethoven"), a.composers)
        assertEquals("Herbert von Karajan", a.conductor)
        assertEquals(listOf(
            "D 1", "W Symphony No. 5 in C minor, Op. 67 [0, 1]", "  M 1 I. Allegro con brio", "  M 2 II. Andante con moto",
            "W Egmont Overture, Op. 84 [2]",
            "D 2", "W Symphony No. 7 in A major, Op. 92 [3, 4]", "  M 1 I. Poco sostenuto – Vivace", "  M 2 II. Allegretto"),
            AlbumWorks.lines(a)!!.map(::said))
        assertEquals(false, AlbumWorks.severalComposers(a))
    }

    @Test fun anAlbumWithoutWorksIsThePlainList() {
        val a = Album.parse(JSONObject(page).apply { remove("works") })
        assertNull(AlbumWorks.lines(a))
    }

    @Test fun aPlainTrackAmongWorksKeepsItsNumber() {
        val j = JSONObject(page)
        // Egmont as a plain track (no work): its own row, numbered 3 on disc 1
        j.getJSONArray("works").getJSONObject(1).put("title", JSONObject.NULL)
        val lines = AlbumWorks.lines(Album.parse(j))!!.map(::said)
        assertEquals("T 3 Egmont Overture, Op. 84", lines[4])
    }

    @Test fun theOrchestraLeadsTheConductorWhenNoPerformerIsNamed() {
        val j = JSONObject(page)
        assertEquals(listOf("Berliner Philharmoniker", "Herbert von Karajan, conductor"), AlbumWorks.performers(Album.parse(j)))
        // the album's artist is the composer: not said twice
        j.getJSONObject("album").put("subtitle", "Ludwig van Beethoven")
        assertEquals(listOf("Herbert von Karajan, conductor"), AlbumWorks.performers(Album.parse(j)))
        // performers named: they lead
        j.getJSONObject("album").put("performers", org.json.JSONArray(listOf("Martha Argerich")))
        assertEquals(listOf("Martha Argerich", "Herbert von Karajan, conductor"), AlbumWorks.performers(Album.parse(j)))
    }
}
