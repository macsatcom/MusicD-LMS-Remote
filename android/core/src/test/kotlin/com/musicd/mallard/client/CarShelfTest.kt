package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Android Auto's lists (bug-list item 36): Random albums and Smart Picks, each album an id the car hands back. */
class CarShelfTest {
    @Test fun theTopIsRandomAlbumsThenSmartPicks() {
        assertEquals(listOf("random", "picks", "phone"), CarShelf.TOP.map { it.first })
    }

    @Test fun aPhoneAlbumIsItsKeyAndItsCoverThePhones() {
        val items = CarShelf.phone(listOf(PhoneAlbum("ab12", "Home Tapes", "Me", 2020, true, emptyList()), PhoneAlbum("cd34", "Demos", "Me", null, false, emptyList())))
        assertEquals(listOf(CarItem("ph:ab12", "Home Tapes", "Me", "phone-ab12", null), CarItem("ph:cd34", "Demos", "Me", null, null)), items)
        assertEquals("ab12", CarShelf.phoneKeyOf("ph:ab12"))
        assertNull(CarShelf.phoneKeyOf("al:3"))
    }

    @Test fun aRandomAlbumIsItsLibraryOffset() {
        val row = AlbumRow.parse(JSONObject("""{"albums":[{"offset":12,"title":"Mezzanine","subtitle":"Massive Attack","image_key":"mz"}]}"""))
        assertEquals(listOf(CarItem("al:12", "Mezzanine", "Massive Attack", "mz", null)), CarShelf.random(row))
        assertEquals(12L, CarShelf.offsetOf("al:12"))
        assertNull(CarShelf.offsetOf("pk:0"))
    }

    @Test fun aPickTheLibraryHasIsItsAlbumAndOneItHasntCarriesItselfInItsId() {
        val sp = SmartPicks.parse(JSONObject("""{"day":"d","picks":[
            {"artist":"Eivør","album":"Tungl","service":"tidal","url":"tidal://album:77","image":"/i.jpg","image_key":"url-t"},
            {"artist":"Massive Attack","album":"Mezzanine (Deluxe)","offset":4,"library_title":"Mezzanine","library_subtitle":"Massive Attack","image_key":"mz"}]}"""))
        val items = CarShelf.picks(sp)
        assertEquals("al:4", items[1].id)
        assertEquals("Mezzanine", items[1].title)
        assertEquals("/i.jpg", items[0].image)
        // item 189: the id alone (no list kept in memory, as after Android restarts Mallard) plays the same album
        val p = CarShelf.pickOf(items[0].id)!!
        assertEquals(listOf("Eivør", "Tungl", "tidal", "tidal://album:77", "url-t"), listOf(p.artist, p.album, p.service, p.url, p.imageKey))
        assertNull(p.offset)
        assertNull(CarShelf.offsetOf(items[0].id))
    }

    @Test fun aPickWithOnlyItsNamesStillNamesItAndAnythingElseIsNoPick() {
        val p = CarShelf.pickOf(CarShelf.pickId(Pick("A / B", "Title: \"x\"", null, null, null, null, null, null, false, null, null)))!!
        assertEquals(listOf("A / B", "Title: \"x\"", null, null), listOf(p.artist, p.album, p.service, p.url))
        assertNull(CarShelf.pickOf("pk:0"))   // an older build's id: its pick was in memory only
        assertNull(CarShelf.pickOf("pk:{broken"))
        assertNull(CarShelf.pickOf("""pk:{"a":"x"}"""))
        assertNull(CarShelf.pickOf("al:3"))
    }
}
