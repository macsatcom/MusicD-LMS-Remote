package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The service's mark on a cover of any size, in an album tile's proportion (item 202; lib/covermark.test.js holds the page's numbers to these). */
class CoverMarkTest {
    @Test fun `a tile's chip as fractions of the cover`() {
        assertEquals(22f, CoverMark.CHIP * 120, 1e-4f)
        assertEquals(6f, CoverMark.INSET * 120, 1e-4f)
        assertEquals(13f, CoverMark.GLYPH * 120, 1e-4f)
        assertEquals(6f, CoverMark.ROUND * 120, 1e-4f)

    }

    @Test fun `an album page's mark, the page badge's 28 of a 275 sleeve, 8 in`() {
        assertEquals(28f, CoverMark.PAGE_CHIP * 275, 1e-4f)
        assertEquals(8f, CoverMark.PAGE_INSET * 275, 1e-4f)
        assertEquals(16f, CoverMark.PAGE_GLYPH * 275, 1e-4f)
        assertEquals(8f, CoverMark.PAGE_ROUND * 275, 1e-4f)
        // the share card's 464 cover wears the album page's (item 209): a 47 chip 14 in, a 27 glyph, 13 round (CardLayout)
        assertEquals(CardLayout.BADGE.toFloat(), CoverMark.PAGE_CHIP * CardLayout.ART, 0.51f)
        assertEquals(CardLayout.BADGE_INSET.toFloat(), CoverMark.PAGE_INSET * CardLayout.ART, 0.51f)   // 13.5, made 14
        assertEquals(CardLayout.BADGE_ICON.toFloat(), CoverMark.PAGE_GLYPH * CardLayout.ART, 0.51f)
        assertEquals(CardLayout.BADGE_R.toFloat(), CoverMark.PAGE_ROUND / CoverMark.PAGE_CHIP * CardLayout.BADGE, 0.51f)
    }

    private fun row(url: String? = null, service: String? = null) = AppRow("playable", "T", "A", null, null, url = url, service = service, albumPage = true)

    @Test fun `a plugin's album row, its service by the row's service else its url (item 206, one table with the page)`() {
        val rows = listOf(
            row(service = "qobuz") to "qobuz",
            row(url = "", service = "tidal") to "tidal",
            row(url = "tidal://album:123") to "tidal",
            row(url = "wimp://album:9") to "tidal",
            row(url = "QOBUZ://album/abc") to "qobuz",
            row(url = "deezer://album:1", service = "deezer") to null,
            row(url = "spotify:album:x") to null,
            row() to null,
        )
        for ((r, want) in rows) assertEquals("${r.url} ${r.service}", want, r.source)
    }

    @Test fun `Qobuz, TIDAL, Spotify, YouSee and Telmore wear one`() {
        assertEquals("qobuz", CoverMark.of("qobuz"))
        assertEquals("tidal", CoverMark.of("tidal"))
        assertNull(CoverMark.of("library"))
        assertNull(CoverMark.of(null))
        assertEquals("spotify", CoverMark.of("spotify"))
        assertEquals("yousee", CoverMark.of("yousee"))
        assertEquals("telmore", CoverMark.of("telmore"))
        assertNull(CoverMark.of("deezer"))
        assertEquals("from Spotify", Sources.words("spotify"))
        assertEquals("from YouSee", Sources.words("yousee"))
        assertEquals("from Telmore", Sources.words("telmore"))
    }

    @Test fun `a bookmark's tile carries each cover's service, the same four as its covers`() {
        val page = AlbumPage.parse(JSONObject("""{"albums":[{"offset":1,"title":"A","image_key":"a","source":"qobuz"},{"offset":2,"title":"B","source":"tidal"},
            {"offset":3,"title":"C","image_key":"c"},{"offset":4,"title":"D","image_key":"d","source":"tidal"},{"offset":5,"title":"E","image_key":"e","source":"qobuz"},
            {"offset":6,"title":"F","image_key":"f"}]}"""))
        assertEquals(listOf(Marks.Cover("a", "qobuz"), Marks.Cover("c", null), Marks.Cover("d", "tidal"), Marks.Cover("e", "qobuz")), Marks.tilesOf(page))
        assertEquals(Marks.coversOf(page), Marks.tilesOf(page).map { it.key })
    }
}
