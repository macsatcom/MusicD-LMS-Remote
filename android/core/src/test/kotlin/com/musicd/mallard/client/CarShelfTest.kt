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

    @Test fun aPickTheLibraryHasIsItsAlbumAndOneItHasntIsKeptToPlayFromItsService() {
        val sp = SmartPicks.parse(JSONObject("""{"day":"d","picks":[
            {"artist":"Eivør","album":"Tungl","service":"qobuz","image":"/i.jpg"},
            {"artist":"Massive Attack","album":"Mezzanine (Deluxe)","offset":4,"library_title":"Mezzanine","library_subtitle":"Massive Attack","image_key":"mz"}]}"""))
        val (items, streamed) = CarShelf.picks(sp)
        assertEquals(listOf("pk:0", "al:4"), items.map { it.id })
        assertEquals("Mezzanine", items[1].title)
        assertEquals("/i.jpg", items[0].image)
        assertEquals("Tungl", streamed["pk:0"]?.album)
    }
}
