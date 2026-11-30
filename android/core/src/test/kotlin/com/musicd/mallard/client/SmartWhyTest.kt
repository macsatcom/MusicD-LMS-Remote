package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Why these picks as the server sends it (lib/smartseeds.js whyOf), in the page's words (public/smart-picks-why.js). */
class SmartWhyTest {
    private val answer = """{"why":{"day":"2026-11-30","at":1764492000000,"tuned":["Adventure: Close"],
        "seeds":[{"name":"Massive Attack","genre":"Trip Hop","decade":"1990s","via":"listening","score":1.41,"albumPlays":2,"recentPlays":2,"tracks":3,"hub":true,"albums":[{"title":"Mezzanine","plays":2}],"used":true},
                 {"name":"Björk","genre":null,"decade":null,"via":"owned","score":0,"albumPlays":0,"recentPlays":0,"tracks":0,"hub":false,"albums":[],"used":false},
                 {"name":"Portishead","genre":"Trip Hop","decade":"unknown","via":"listening","score":1,"albumPlays":1,"recentPlays":0,"tracks":0,"hub":false,"albums":[],"used":true}],
        "left":[{"name":"Tricky","score":0.5,"hub":false}],"picks":[],"numbers":{"halfLifeDays":90,"track":0.1,"hub":0.25,"minShare":0.05}}}"""

    @Test fun noBuildYetIsNull() { assertNull(SmartWhy.parse(JSONObject("""{"why":null}"""))) }

    @Test fun theSeedsByTheirHeadingInTheBuildsOrder() {
        val w = SmartWhy.parse(JSONObject(answer))!!
        assertEquals(listOf("Trip Hop", "Not enough listening yet"), w.groups().map { it.first })
        assertEquals(listOf("Massive Attack", "Portishead"), w.groups()[0].second.map { it.name })
        assertEquals(listOf("Adventure: Close"), w.tuned)
        assertEquals("Tricky (0.5)", w.nextInLine())
    }

    @Test fun eachSeedInThePagesWords() {
        val (ma, bj, ph) = SmartWhy.parse(JSONObject(answer))!!.seeds
        assertEquals("2 albums played through (2 in the last 90 days); 3 days of its tracks played on their own; reduced: widely played", ma.words())
        assertEquals("1990s · score 1.41", ma.facts())
        assertEquals(listOf("Mezzanine"), ma.albums)
        assertEquals("among the artists you own most of (not enough listening yet); not found on MusicBrainz, so not used", bj.words())
        assertEquals("", bj.facts())
        assertEquals("1 album played through (0 in the last 90 days)", ph.words())
        assertEquals("score 1", ph.facts())
    }

    @Test fun theNumbersAsThePageSaysThem() {
        val w = SmartWhy.parse(JSONObject(answer))!!
        assertEquals(true, w.numbersNote().startsWith("An album played through counts 0.5, and up to 1 when recent (half-life 90 days); "))
        assertEquals(true, w.numbersNote().contains("counts 0.1 of an album play") && w.numbersNote().contains("counts 25% of its score") && w.numbersNote().contains("A genre with 5% "))
        val allTime = SmartWhy.parse(JSONObject(answer.replace("\"halfLifeDays\":90", "\"halfLifeDays\":null")))!!
        assertEquals(true, allTime.numbersNote().startsWith("Every album played through counts 1, however long ago"))
    }
}
