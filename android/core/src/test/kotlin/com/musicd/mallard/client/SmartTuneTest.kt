package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Smart Picks' Tune as the server sends and takes it (lib/smartpicks-routes.js; lib/smartpicksroutes.test.js the server's side). */
class SmartTuneTest {
    private val answer = """{"tune":{"window":0,"adventure":1,"genres":{"Jazz":"more"},"decades":{"1970s":"never"},"more":["Talk Talk"],"never":[]},
        "states":{"Pink":"more"},"genres":[{"name":"Jazz","share":0.6},{"name":"Rock","share":0.4}],"decades":[{"name":"1970s","share":1}],
        "windows":["Recent","6 weeks","3 months","A year","All time"],"adventures":["Close","Near","Middle","Wide","Far"],"note":null}"""

    @Test fun theServersViewParses() {
        val v = TuneView.parse(JSONObject(answer))
        assertEquals(0, v.tune.window); assertEquals(1, v.tune.adventure)
        assertEquals("more", v.tune.level("genres", "Jazz")); assertEquals("as", v.tune.level("genres", "Rock"))
        assertEquals("never", v.tune.level("decades", "1970s"))
        assertEquals(listOf("Talk Talk"), v.tune.more)
        assertEquals(mapOf("Pink" to "more"), v.states)
        assertEquals(listOf("Jazz", "Rock"), v.genres.map { it.name })
        assertEquals("All time", v.windows[4]); assertEquals("Far", v.adventures[4])
        assertNull(v.note)
    }

    @Test fun asIListenIsNoEntryAtAll() {
        val t = Tune.DEFAULT.withLevel("genres", "Jazz", "more").withLevel("genres", "Jazz", "as")
        assertEquals(emptyMap<String, String>(), t.genres)
        assertEquals(Tune.DEFAULT, t)
    }

    @Test fun sentAsTheServerTakesIt() {
        val t = Tune(window = 4, adventure = 0, genres = mapOf("Jazz" to "less"), more = listOf("A"), never = listOf("B"))
        val j = t.json()
        assertEquals(4, j.getInt("window")); assertEquals("less", j.getJSONObject("genres").getString("Jazz"))
        assertEquals("B", j.getJSONArray("never").getString(0))
        assertEquals(t, Tune.parse(j))
    }

    @Test fun aGenreSetBeforeButNoLongerPlayedIsStillListed() {
        val v = TuneView.parse(JSONObject(answer))
        val rows = v.items("genres", v.tune.withLevel("genres", "Polka", "never"))
        assertEquals(listOf("Jazz", "Rock", "Polka"), rows.map { it.name })
        assertEquals(0.0, rows.last().share, 0.0)
    }

    @Test fun aPickCarriesTheArtistsItCameFrom() {
        val p = Pick.parse(JSONObject("""{"artist":"Labradford","album":"Mi Media Naranja","seeds":["Stars of the Lid","Talk Talk"]}"""))
        assertEquals(listOf("Stars of the Lid", "Talk Talk"), p.seeds)
        assertEquals(emptyList<String>(), Pick.parse(JSONObject("""{"artist":"X","album":"Y"}""")).seeds)
    }

    @Test fun `a pick says where it is from`() {
        val on = SmartPicks.parse(org.json.JSONObject("""{"day":"d","picks":[
            {"artist":"A","album":"X","service":"qobuz","source":"qobuz"},
            {"artist":"B","album":"Y","service":"qobuz","source":"library","offset":3},
            {"artist":"C","album":"Z","service":"tidal"}]}""")).picks
        org.junit.Assert.assertEquals(listOf("qobuz", "library", "tidal"), on.map { it.source })
        org.junit.Assert.assertEquals(listOf("from Qobuz", "from your library", "from TIDAL"), on.map { Sources.words(it.source) })
        org.junit.Assert.assertNull(Sources.words(null))
    }
}
