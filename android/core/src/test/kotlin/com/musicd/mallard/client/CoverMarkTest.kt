package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The service's mark on a cover of any size, in an album tile's proportion (item 202; lib/covermark.test.js holds the page's numbers to these). */
class CoverMarkTest {
    @Test fun `a tile's chip as fractions of the cover, the share card's numbers too`() {
        assertEquals(22f, CoverMark.CHIP * 120, 1e-4f)
        assertEquals(6f, CoverMark.INSET * 120, 1e-4f)
        assertEquals(13f, CoverMark.GLYPH * 120, 1e-4f)
        assertEquals(6f, CoverMark.ROUND * 120, 1e-4f)
        // the share card's 464 cover: an 85 chip 23 in, a 50 glyph (CardLayout)
        assertEquals(CardLayout.BADGE.toFloat(), CoverMark.CHIP * CardLayout.ART, 0.5f)
        assertEquals(CardLayout.BADGE_INSET.toFloat(), CoverMark.INSET * CardLayout.ART, 0.5f)
        assertEquals(CardLayout.BADGE_ICON.toFloat(), CoverMark.GLYPH * CardLayout.ART, 0.5f)
    }

    @Test fun `only Qobuz and TIDAL wear one`() {
        assertEquals("qobuz", CoverMark.of("qobuz"))
        assertEquals("tidal", CoverMark.of("tidal"))
        assertNull(CoverMark.of("library"))
        assertNull(CoverMark.of(null))
        assertNull(CoverMark.of("spotify"))
    }

    @Test fun `a bookmark's tile carries each cover's service, the same four as its covers`() {
        val page = AlbumPage.parse(JSONObject("""{"albums":[{"offset":1,"title":"A","image_key":"a","source":"qobuz"},{"offset":2,"title":"B","source":"tidal"},
            {"offset":3,"title":"C","image_key":"c"},{"offset":4,"title":"D","image_key":"d","source":"tidal"},{"offset":5,"title":"E","image_key":"e","source":"qobuz"},
            {"offset":6,"title":"F","image_key":"f"}]}"""))
        assertEquals(listOf(Marks.Cover("a", "qobuz"), Marks.Cover("c", null), Marks.Cover("d", "tidal"), Marks.Cover("e", "qobuz")), Marks.tilesOf(page))
        assertEquals(Marks.coversOf(page), Marks.tilesOf(page).map { it.key })
    }
}
