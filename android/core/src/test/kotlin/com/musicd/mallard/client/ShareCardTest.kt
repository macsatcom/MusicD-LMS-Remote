package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The share card as the server answers and sharecard.js lays it out (item 75); widths from a stand-in font, half a size a letter. */
class ShareCardTest {
    private val font = { s: String, _: Int, size: Int -> s.length * size * 0.5f }

    @Test fun `a card of art, title and artist is the 600 it always was, its block centred in the pane`() {
        val l = CardLayout.measure(font, "White Sky", "Peter Green", "1982", "", "")
        assertEquals(600, l.cardH)
        assertEquals("Released 1982", l.metaText)
        assertEquals(listOf("White Sky"), l.title.lines)
        assertEquals(56, l.title.size)
        assertEquals(68, l.title.lh)
        assertEquals(listOf("by Peter Green"), l.artist.lines)
        assertNull(l.desc)
        assertEquals("the cover is the taller column", 464, l.headerH)
        // The pane the whole card (item 387): the 464px cover centred in the 600, 68 from the top.
        assertEquals("no inset", 0, CardLayout.INSET)
        assertEquals((600 - 464) / 2, l.artY)
        assertEquals(68 + Math.round((464 - l.headerTextH) / 2.0).toInt(), l.textY)
    }

    @Test fun `a wrapping title breaks at its phrases, after a slash and before a closing bracket (item 119)`() {
        val t = CardLayout.measure(font, "And She Was / And She Was (E.T. Version)", "Talking Heads", "", "", "").title
        assertEquals(listOf("And She Was /", "And She Was", "(E.T. Version)"), t.lines)
        assertEquals(56, t.size)
        assertEquals(listOf("Kid A (Remastered)"), CardLayout.measure(font, "Kid A (Remastered)", "Radiohead", "", "", "").title.lines)
        assertEquals(listOf("A /", "B /", "C", "(Live)"), CardLayout.phrases("A / B / C (Live)"))
        assertEquals(listOf("Plain"), CardLayout.phrases("Plain"))
        val many = CardLayout.measure(font, "Alpha Beta Gamma Delta / E / F / G (H)", "X", "", "", "").title
        assertEquals("its phrases would need more than four lines: the plain wrap", listOf("Alpha Beta Gamma", "Delta / E / F / G", "(H)"), many.lines)
        assertEquals(56, many.size)
    }

    @Test fun `the card's words as the album page sets them, the title in the serif and the artist at 600 in brass (item 123)`() {
        val title = mutableSetOf<Int>(); val artist = mutableSetOf<Int>()
        CardLayout.measure({ s, w, size -> (if (Regex("Z|^by").containsMatchIn(s)) artist else title).add(w); font(s, w, size) },
            "A Title Long Enough To Wrap Over More Than One Line Of The Card", "Zed Zulu Zane Zola Zappa Zevon", "", "", "")
        assertEquals(setOf(CardLayout.SERIF), title)
        assertEquals(setOf(600), artist)
        assertEquals(CardLayout.SERIF, CardLayout.TITLE_WEIGHT)
        assertEquals(0xFFD4B06A.toInt(), CardLayout.BRASS)
    }

    @Test fun `a long title steps down in size before it is cut, and only the smallest size is cut with an ellipsis`() {
        // In the 580px column (item 387): 26 three-letter words take five lines at 48 and four at 42.
        assertEquals(580, CardLayout.TEXT_W)
        val mid = CardLayout.fit(font, "abc ".repeat(26).trim(), CardLayout.TEXT_W, 4, 700, listOf(56, 48, 42, 36, 31, 27), 68.0 / 56)
        assertEquals("four lines first fit at 42", 42, mid.size)
        assertEquals(4, mid.lines.size)
        assertFalse(mid.lines.last().endsWith("…"))
        val long = CardLayout.fit(font, "word ".repeat(200).trim(), CardLayout.TEXT_W, 4, 700, listOf(56, 48, 42, 36, 31, 27), 68.0 / 56)
        assertEquals(27, long.size)
        assertEquals(4, long.lines.size)
        assertTrue(long.lines.last().endsWith("…"))
        assertTrue("the cut line still fits", font(long.lines.last(), 700, 27) <= CardLayout.TEXT_W)
    }

    @Test fun `a review grows the card to hold it, with whose words they are, and the longest the page sends comes through whole`() {
        val review = ShareCard.trimReview("Alpha beta gamma delta. ".repeat(80))
        val l = CardLayout.measure(font, "White Sky", "Peter Green", "", review, "Wikipedia")
        val desc = l.desc!!
        assertEquals("33 on 49 since the pane is the whole card (item 387); 31 on 46 before", 49, desc.lh)
        assertEquals(33, desc.size)
        assertFalse("not cut", desc.lines.last().endsWith("…") && !review.endsWith("…"))
        assertEquals(review.split(Regex("\\s+")).size, desc.lines.sumOf { it.split(" ").size })
        assertEquals("Wikipedia", l.srcText)
        assertEquals(464 + 30 + 1 + 30 + desc.lines.size * 49 + 26 + 24, l.contentH)
        assertEquals("56 at the top, the foot keeping the duck clear of the last line (item 204)", l.contentH + 56 + 152 - 50, l.cardH)
        assertEquals(56 + 464 + 30, l.ruleY)
        assertEquals("no review, no source", "", CardLayout.measure(font, "T", "A", "", "", "Wikipedia").srcText)
    }

    @Test fun `the release written as the card writes it`() {
        assertEquals("20 Nov 2006", CardLayout.releaseDate("2006-11-20"))
        assertEquals("Nov 2006", CardLayout.releaseDate("2006-11"))
        assertEquals("2006", CardLayout.releaseDate(" 2006 "))
        assertEquals("2006-13", CardLayout.releaseDate("2006-13"))
        assertNull(CardLayout.releaseDate(""))
    }

    @Test fun `the review trimmed to ten sentences and 1400 characters, cut at a word`() {
        assertEquals("as the page joins them: each sentence keeps its own space before it", (1..10).joinToString(" ") { if (it == 1) "S1." else " S$it." }, ShareCard.trimReview((1..14).joinToString(" ") { "S$it." }))
        val t = ShareCard.trimReview("word ".repeat(400))
        assertTrue(t.length <= 1399)
        assertTrue(t.endsWith("word…"))
    }

    @Test fun `what the card says, from the extras answer, the review where there is one and the switch has it`() {
        val j = JSONObject("""{"year":2006,"album":{"score":8,"isBestNewMusic":true,"description":"Good. Very good.","descriptionSource":"Music & Artist Information (LMS)","descriptionOrigin":"Wikipedia"}}""")
        val f = CardFields.parse(j)
        assertEquals("2006", f.releaseRaw)
        assertEquals("Good. Very good.", f.reviewText)
        assertEquals("the words' own source alone, not the plugin (item 200)", "(Source: Wikipedia)", f.reviewSource)
        assertEquals("no score on the card (item 201)", "2006|Good. Very good.|(Source: Wikipedia)||", f.signature)
        val off = CardFields.parse(JSONObject(j.toString()).put("card", JSONObject().put("review", false)))
        assertEquals("switched off in Settings: no review and no one's words", listOf("", ""), listOf(off.reviewText, off.reviewSource))
        assertEquals("the rest of the card stays", "2006", off.releaseRaw)
        val on = CardFields.parse(JSONObject(j.toString()).put("card", JSONObject().put("review", true)))
        assertEquals("Good. Very good.", on.reviewText)
        val none = CardFields.parse(JSONObject("""{"year":2006,"album":{"descriptionOrigin":"Wikipedia"}}"""))
        assertEquals("no review: no one's words", listOf("", ""), listOf(none.reviewText, none.reviewSource))
        assertEquals(CardFields.NONE, CardFields.parse(null))
        assertEquals("SC_ and when it was made (item 185)", "SC_09-05-07_2026-12-04.png", ShareCard.fileName(java.time.LocalDateTime.of(2026, 12, 4, 9, 5, 7)))
    }

    @Test fun `the card names only the words' own source, never the plugin that fetched them (item 200)`() {
        val f = CardFields.parse(JSONObject("""{"year":1997,"album":{"description":"Fine.","descriptionSource":"Music & Artist Information (LMS)","score":null}}"""))
        assertEquals("none said: no line", "", f.reviewSource)
        assertEquals("1997|Fine.|||", f.signature)
    }

    @Test fun `the genres under the artist, two rows at most, the duck always the card's corner (items 199, 212)`() {
        val words = 30 + 24 + 68 + 18 + 48   // released, title, artist
        val without = CardLayout.measure(font, "Loveless", "My Bloody Valentine", "1991", "", "")
        assertEquals("no genres: the 600 card, the duck in its corner", listOf(0, 600, words, 1200 - 32 - 96, 600 - 32 - 96),
            listOf(without.chips.size, without.cardH, without.headerTextH, without.logoX, without.logoY))
        assertNull(without.genreY)
        val g = listOf("Alternative & Indie", "Shoegaze", "Dream Pop", "Noise Pop", "Rock")
        val l = CardLayout.measure(font, "Loveless", "My Bloody Valentine", "1991", "", "", g)
        assertEquals("main first, from the words' left edge, the next row when one doesn't fit, two rows at most",
            listOf(CardLayout.Chip("Alternative & Indie", 564, 0, 321), CardLayout.Chip("Shoegaze", 564, 64, 156), CardLayout.Chip("Dream Pop", 734, 64, 171)), l.chips)
        assertEquals("30 on a 50 chip, 18 to its ends, 14 apart", listOf(30, 50, 18, 14), listOf(CardLayout.GENRE_SIZE, CardLayout.CHIP_H, CardLayout.CHIP_PAD, CardLayout.CHIP_GAP))
        assertEquals("24 under the artist, the block centred against the cover", listOf(words + 24 + 50 + 14 + 50, l.textY + words + 24, 68 + Math.round((464 - l.headerTextH) / 2.0).toInt()),
            listOf(l.headerTextH, l.genreY, l.textY))
        assertEquals("nothing under the cover: still the 600 card", listOf(600, 464, without.ruleY), listOf(l.cardH, l.headerH, l.ruleY))
        assertEquals("the rows stop 24 short of the duck's column", listOf(484, l.logoX), listOf(CardLayout.GENRE_W, CardLayout.TEXT_X + CardLayout.GENRE_W + 24))
        assertEquals("one row: one chip's height", words + 24 + 50, CardLayout.measure(font, "Loveless", "My Bloody Valentine", "1991", "", "", listOf("Rock")).headerTextH)
        val empty = CardLayout.measure(font, "Loveless", "My Bloody Valentine", "1991", "", "", listOf("", "  "))
        assertEquals("an empty list: none", listOf(600, words), listOf(empty.cardH, empty.headerTextH))
        assertNull(empty.genreY)
        val wide = CardLayout.genreChips(font, listOf("Alternative & Indie", "Experimental Electronic Music", "Contemporary Classical Crossover", "Noise Pop"))
        assertEquals("the rows end at the first that doesn't fit", listOf("Alternative & Indie", "Experimental Electronic Music"), wide.map { it.text })
        val one = CardLayout.genreChips(font, listOf("x".repeat(100), "Rock"))
        assertEquals("a main genre too wide alone is cut with …, the next under it", listOf(CardLayout.Chip("x".repeat(28) + "…", 564, 0, one[0].w), CardLayout.Chip("Rock", 564, 64, 96)), one)
        assertTrue(one[0].w <= CardLayout.GENRE_W)
        assertEquals("each once, trimmed", listOf("Rock", "Pop"), CardLayout.genreChips(font, listOf(" Rock ", "Rock", "Pop")).map { it.text })
        val tall = CardLayout.measure(font, "A Title Long Enough To Take Four Whole Lines Of The Words Column Here", "My Bloody Valentine", "1991", "", "", g)
        assertTrue("words taller than the cover: the block sets the height", tall.headerH == tall.headerTextH && tall.headerH > 464)
        assertEquals("the chips at its foot", tall.contentY + tall.headerH, tall.genreY!! + 64 + 50)
        assertTrue("clear of the duck's column", tall.chips.all { it.x + it.w <= tall.logoX - 24 })
        val review = "Alpha beta gamma delta. ".repeat(20).trim()
        val r0 = CardLayout.measure(font, "Loveless", "My Bloody Valentine", "1991", review, "(Source: Wikipedia)")
        val r1 = CardLayout.measure(font, "Loveless", "My Bloody Valentine", "1991", review, "(Source: Wikipedia)", listOf("Rock"))
        val lastLine = { r: CardLayout.Layout -> r.ruleY + 1 + 30 + r.desc!!.lines.size * 49 }
        assertEquals("a review's last line ends 24 over the duck", r0.logoY - 24, lastLine(r0))
        assertEquals(listOf(r0.cardH - 128, 56), listOf(r0.logoY, r0.contentY))
        val bare = CardLayout.measure(font, "Loveless", "My Bloody Valentine", "1991", review, "")
        assertEquals("without a source too", bare.logoY - 24, lastLine(bare))
        assertEquals("the review straight under the cover, genres or none", listOf(56 + 464 + 30, r0.ruleY, r0.cardH), listOf(r1.ruleY, r1.ruleY, r1.cardH))
    }

    @Test fun `the card carries the genres only while that switch is on, four at most (item 199)`() {
        val j = JSONObject("""{"year":1991,"genres":["Alternative & Indie","Shoegaze","Dream Pop","Noise Pop","Rock"]}""")
        assertEquals("no card: off", emptyList<String>(), CardFields.parse(j).genres)
        assertEquals(emptyList<String>(), CardFields.parse(JSONObject(j.toString()).put("card", JSONObject().put("genres", false))).genres)
        assertEquals("an older answer's card, without the switch: off", emptyList<String>(), CardFields.parse(JSONObject(j.toString()).put("card", JSONObject().put("review", true))).genres)
        val on = CardFields.parse(JSONObject(j.toString()).put("card", JSONObject().put("genres", true)))
        assertEquals(listOf("Alternative & Indie", "Shoegaze", "Dream Pop", "Noise Pop"), on.genres)
        assertEquals("1991|||Alternative & Indie/Shoegaze/Dream Pop/Noise Pop|", on.signature)
        assertEquals(emptyList<String>(), CardFields.NONE.genres)
        assertEquals("the switch's words", "The share card carries the genres", SetupSettings.shareGenresSaid(true))
    }

    @Test fun `the service's mark on the cover's top right, the album page's size, and no score (items 201, 209)`() {
        val l = CardLayout.measure(font, "Loveless", "My Bloody Valentine", "1991", "", "", source = "qobuz")
        assertEquals("qobuz", l.badge)
        assertEquals("14 in from the cover's top right", listOf(56 + 464 - 14 - 47, 68 + 14), listOf(l.badgeX, l.badgeY))
        assertEquals("an album page's chip (28 on 275, item 209) at 464", listOf(47, 27, 13), listOf(CardLayout.BADGE, CardLayout.BADGE_ICON, CardLayout.BADGE_R))
        assertEquals("tidal", CardLayout.measure(font, "T", "A", "", "", "", source = "tidal").badge)
        assertNull("a file of the library: none", CardLayout.measure(font, "T", "A", "", "", "", source = "library").badge)
        assertNull(CardLayout.measure(font, "T", "A", "", "", "").badge)
        val withGenres = CardLayout.measure(font, "Loveless", "My Bloody Valentine", "1991", "", "", listOf("Rock"), "tidal")
        assertEquals("with genres too, 14 into the cover", withGenres.artY + 14, withGenres.badgeY)
        assertEquals("the extras' own service", "tidal", CardFields.parse(JSONObject("""{"source":"tidal"}""")).source)
        assertEquals("only Qobuz's and TIDAL's", "", CardFields.parse(JSONObject("""{"source":"spotify"}""")).source)
        assertEquals("||||tidal", CardFields.parse(JSONObject("""{"source":"tidal","album":{"score":8,"isBestNewMusic":true}}""")).signature)
    }

    @Test fun `Now playing names its track's service`() {
        val j = JSONObject("""{"zone":{"zone_id":"z","now_playing":{"line1":"T","line2":"A","line3":"B","source":"qobuz"}}}""")
        assertEquals("qobuz", NowPlayingView.of(ZoneState.parse(j), 0)!!.source)
        assertNull(NowPlayingView.of(ZoneState.parse(JSONObject("""{"zone":{"zone_id":"z","now_playing":{"line1":"T","source":null}}}""")), 0)!!.source)
    }
}
