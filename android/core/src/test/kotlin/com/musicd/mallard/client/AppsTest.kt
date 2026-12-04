package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Plugin menus as lib/apps.js answers them (its fake-LMS run's own output). */
class AppsTest {
    @Test fun `the list, apps and radio`() {
        val l = AppList.parse(JSONObject("""{"apps":[{"tag":"tidal","kind":"app","name":"TIDAL","image_key":null,"image_path":"/plugins/TIDAL/html/icon.png","go":"PFr"},
            {"tag":"x","kind":"app","name":"No root","go":""}],"radio":[{"tag":"tunein","kind":"radio","name":"TuneIn","image_key":null,"image_path":null,"go":"R24"}]}"""))
        assertEquals(listOf("tidal"), l.apps.map { it.tag })
        assertEquals("/plugins/TIDAL/html/icon.png", l.apps[0].imagePath)
        assertNull(l.apps[0].imageKey)
        assertEquals("TuneIn", l.radio[0].name)
    }

    @Test fun `a menu's rows and what a tap does`() {
        val m = AppMenu.parse(JSONObject("""{"title":"TIDAL","total":4,"offset":0,"layout":"list","notice":null,"rows":[
            {"kind":"search","title":"Search","subtitle":null,"search":"s1","prompt":"Search TIDAL"},
            {"kind":"node","title":"Mixes","subtitle":null,"go":"g1"},
            {"kind":"playable","title":"Kid A","subtitle":"Radiohead","image_key":"url-aHR0","url":"tidal://album:123","play":"p","add":"a","more":"m","tap_plays":false,"go":"g2"},
            {"kind":"playable","title":"Idioteque","subtitle":null,"play":"p2","tap_plays":true}]}"""))
        assertEquals(listOf("search", "open", "open", "play"), m.rows.map { it.tap })
        assertEquals("Search TIDAL", m.rows[0].prompt)
        assertEquals("tidal://album:123", m.rows[2].url)
        assertTrue(m.rows[2].hasPicture)
        val login = AppMenu.parse(JSONObject("""{"title":"","total":0,"offset":0,"layout":"list","notice":"Please sign in to TuneIn.","rows":[]}"""))
        assertEquals("Please sign in to TuneIn.", login.notice)
    }

    @Test fun `an action's answer`() {
        val done = AppAct.parse(JSONObject("""{"ok":true,"next_window":"nowPlaying","message":null}"""))
        assertEquals("nowPlaying", done.nextWindow); assertNull(done.menu); assertNull(done.message)
        val ctx = AppAct.parse(JSONObject("""{"menu":{"title":"","total":1,"rows":[{"kind":"node","title":"Artist","go":"x"}]}}"""))
        assertEquals("Artist", ctx.menu!!.rows[0].title)
    }

    @Test fun `a context menu's command row is tapped like a choice (Listen Later's Move and Remove)`() {
        val row = AppRow.parse(JSONObject().put("kind", "do").put("title", "Move to Wish List").put("do", "t1"))
        assertEquals("choose", row.tap); assertEquals("t1", row.doToken)
        assertEquals(null, AppRow.parse(JSONObject().put("kind", "do").put("title", "Remove")).tap)   // nothing to run: nothing to tap
    }

    @Test fun `Listen Later's folders - Mallard's icons by name, and a folder an album grid`() {
        val top = AppMenu.parse(JSONObject("""{"title":"Listen Later","layout":"list","rows":[{"kind":"link","title":"Plugin Settings","symbol":"settings","weblink":"/x"},
            {"kind":"node","title":"Wish List (0)","symbol":"wishlist","go":"T2"}]}"""))
        assertEquals(listOf("settings", "wishlist"), top.rows.map { it.symbol })
        assertTrue(!top.albums && top.rows.none { it.hasPicture })
        val folder = AppMenu.parse(JSONObject("""{"title":"Listen Later","layout":"albums","rows":[{"kind":"playable","title":"Butterfly 3001","subtitle":"King Gizzard","go":"G1"}]}"""))
        assertTrue(folder.albums && !folder.grid)
        assertNull(folder.rows[0].symbol)
        assertEquals("King Gizzard", folder.rows[0].subtitle)
    }

    @Test fun `a plugin's album opens as the album page, its icon in brass, every grid the Library's`() {
        val m = AppMenu.parse(JSONObject("""{"title":"Albums","layout":"albums","rows":[{"kind":"playable","title":"Vovin","subtitle":"Therion","year":1998,"album_page":true,"go":"G","play":"P"},
            {"kind":"node","title":"Home","glyph":true,"image_path":"/plugins/TIDAL/html/home.png","go":"H"}]}"""))
        assertEquals("album-page", m.rows[0].tap)
        assertEquals(1998, m.rows[0].year)
        assertTrue(m.rows[1].glyph && !m.rows[0].glyph)
        assertTrue(AppMenu.parse(JSONObject("""{"layout":"grid","rows":[]}""")).albums)
        assertTrue(AppList.parse(JSONObject("""{"apps":[{"tag":"tidal","name":"TIDAL","image_path":"/plugins/TIDAL/html/icon.png","glyph":true,"go":"T"}],"radio":[]}""")).apps[0].glyph)
    }

    @Test fun `a row the server knows as a library album opens Mallard's album page`() {
        val row = AppRow.parse(JSONObject().put("kind", "playable").put("title", "Agnes Obel – Aventine").put("play", "p").put("go", "g").put("album_offset", 42))
        assertEquals("album", row.tap); assertEquals(42L, row.albumOffset)
        assertEquals("open", AppRow.parse(JSONObject().put("kind", "playable").put("title", "x").put("go", "g")).tap)   // others as before
    }

    @Test fun `in a grid, a row that isn't an album is a line above it`() {
        val m = AppMenu.parse(JSONObject("""{"title":"Best New Music","total":2,"offset":0,"layout":"albums","rows":[
            {"kind":"do","title":"View: Genre (tap to change)","do":"t1","line":true},
            {"kind":"playable","title":"Mezzanine","subtitle":"Massive Attack · 9.0","go":"t2","album_page":true}]}"""))
        assertEquals(true, m.albums)
        assertEquals(listOf(true, false), m.rows.map { it.line })
    }

    @Test fun `the Pitchfork row's stand-in is the Pitchfork Reviews app, when this player has it`() {
        val with = AppList.parse(JSONObject("""{"apps":[{"tag":"qobuz","name":"Qobuz","go":"q"},{"tag":"pitchforkreviews","name":"Pitchfork Reviews","go":"p"}],"radio":[]}"""))
        assertEquals("p", with.app(AppList.PITCHFORK_REVIEWS)?.go)
        val without = AppList.parse(JSONObject("""{"apps":[{"tag":"qobuz","name":"Qobuz","go":"q"}],"radio":[]}"""))
        assertEquals(null, without.app(AppList.PITCHFORK_REVIEWS))
    }

    @Test fun `routes carry the token and the term`() {
        assertEquals("appmenu?token=a%2Fb&title=My%20Mixes&term=&zone=aa%3Abb", ShellRoute.appMenu("a/b", "My Mixes", "aa:bb"))
        assertEquals("apps?kind=radio&zone=z", ShellRoute.apps("radio", "z"))
    }

    @Test fun `Home's ListenBrainz For You row, as the server answers it`() {
        val f = LbForYou.parse(JSONObject("""{"installed":true,"title":"For You","page":"P1","rows":[
            {"kind":"node","title":"Mezzanine","subtitle":"Massive Attack · Remaster","image_key":"mz","go":"g1","album_offset":4,"album":{"offset":4}},
            {"kind":"node","title":"Debut EP","subtitle":"Someone New · EP","image_key":"url-aHR0","go":"g2"},
            {"kind":"do","title":"Sorted by Release Date (tap to change)","do":"d1","line":true}]}"""))
        assertTrue(f.installed)
        assertEquals("P1", f.page)
        assertEquals(listOf("Mezzanine", "Debut EP"), f.rows.map { it.title })
        assertEquals("album", f.rows[0].tap)
        assertEquals(4L, f.rows[0].albumOffset)
        assertEquals("open", f.rows[1].tap)
        val none = LbForYou.parse(JSONObject("""{"installed":false,"title":"For You","page":null,"rows":[]}"""))
        assertEquals(false, none.installed); assertNull(none.page); assertTrue(none.rows.isEmpty())
    }

    @Test fun `a plugin album's About is looked up by its artist alone`() {
        fun row(sub: String?) = AppRow("node", "Album", sub, null, null)
        assertEquals("Massive Attack", row("Massive Attack \u00b7 9.0").aboutArtist)
        assertEquals("Someone New", row("Someone New \u00b7 EP").aboutArtist)
        assertEquals("Run - DMC", row("Run - DMC").aboutArtist)
        assertNull(row(null).aboutArtist)
        assertNull(row("  ").aboutArtist)
    }

    @Test fun `a playlist with its albums' covers (ListenBrainz's, item 75) is a 2x2 and has no About`() {
        val r = AppRow.parse(JSONObject("""{"kind":"playable","title":"Weekly Jams","subtitle":"W/C 24 November 2026 · 47 of 50 tracks matched","album_page":true,"go":"g","covers":["a","b","c","d","e"],"image_key":"a"}"""))
        assertEquals(listOf("a", "b", "c", "d"), r.covers)
        assertEquals(null, r.aboutArtist)
        assertEquals("album-page", r.tap)
        val plain = AppRow.parse(JSONObject("""{"kind":"playable","title":"Promises","subtitle":"Floating Points · EP","album_page":true,"go":"g"}"""))
        assertEquals(emptyList<String>(), plain.covers)
        assertEquals("Floating Points", plain.aboutArtist)
    }

    @Test fun `a release opens its page's first streaming match (item 192)`() {
        val r = AppRow.parse(JSONObject("""{"kind":"node","title":"Debut EP","subtitle":"Someone New · EP","go":"g","release":true}"""))
        assertEquals("release", r.tap)
        assertEquals("open", r.copy(release = false).tap)
        val page = AppMenu.parse(JSONObject("""{"rows":[{"kind":"text","title":"Streaming"},{"kind":"playable","title":"Line","go":"l","album_page":true,"line":true},
            {"kind":"playable","title":"No page","album_page":true},{"kind":"playable","title":"On TIDAL","go":"t","album_page":true,"service":"tidal"},
            {"kind":"playable","title":"On Qobuz","go":"q","album_page":true}]}"""))
        assertEquals("On TIDAL", AppRow.firstMatch(page.rows)?.title)
        val owned = page.rows + AppRow.parse(JSONObject("""{"kind":"node","title":"Mine","album_offset":4}"""))
        assertEquals("the library's copy, first when it comes first", "Mine", AppRow.firstMatch(owned.reversed())?.title)
        assertNull(AppRow.firstMatch(page.rows.take(3)))
    }
}
