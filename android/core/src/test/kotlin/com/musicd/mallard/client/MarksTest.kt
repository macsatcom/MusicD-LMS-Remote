package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

/** Bookmarks' and Tags' screens (item 153): each row's cover asks the wall for its view's first four albums, as the page does
 *  (lib/marksscreen.test.js holds the same table). */
class MarksTest {
    @Test fun `a row's cover asks the wall its own view, four from the top`() {
        val cases = listOf(
            "{}" to "/api/library/albums?offset=0&count=4&sort=album&dir=asc",
            """{"sort":"year","dir":"desc","genre":["Electronic"]}""" to "/api/library/albums?offset=0&count=4&sort=year&dir=desc&genre=Electronic",
            """{"sort":"random","seed":42,"bits":["24"],"decade":["1990","!2000"]}""" to "/api/library/albums?offset=0&count=4&sort=random&dir=asc&seed=42&decade=1990&decade=%212000&bits=24",
            """{"sort":"plays","dir":"desc","played":"never","prefix":"be"}""" to "/api/library/albums?offset=0&count=4&sort=plays&dir=desc&played=never",
        )
        for ((view, path) in cases) assertEquals(view, path, Marks.path(LibraryView.ofJson(JSONObject(view))))
        // a tag's: the Library on that one tag, in album order
        assertEquals("/api/library/albums?offset=0&count=4&sort=album&dir=asc&tag=late+night+jazz", Marks.path(Tags.view("late night jazz")))
        // the name filter never narrows a cover
        assertEquals("/api/library/albums?offset=0&count=4&sort=album&dir=asc", Marks.path(LibraryView(prefix = "be")))
    }

    @Test fun `the covers are the first four albums that have one`() {
        val page = AlbumPage.parse(JSONObject("""{"albums":[{"offset":1,"title":"A","image_key":"a"},{"offset":2,"title":"B"},
            {"offset":3,"title":"C","image_key":"c"},{"offset":4,"title":"D","image_key":""},{"offset":5,"title":"E","image_key":"e"},
            {"offset":6,"title":"F","image_key":"f"},{"offset":7,"title":"G","image_key":"g"}],"total":7}"""))
        assertEquals(listOf("a", "c", "e", "f"), Marks.coversOf(page))
        assertEquals(emptyList<String>(), Marks.coversOf(AlbumPage.parse(JSONObject("{}"))))
    }
}
