package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.assertEquals

/** Tags from the music files (item 157): the setting read as the plugin sends it, and the web app's words. */
class FileTagsTest {
    private val j = """{"on":true,"album":["ROONALBUMTAG","STYLE"],"track":["ROONTRACKTAG","MOOD"],"defaults":{"album":["ROONALBUMTAG","STYLE"],"track":["ROONTRACKTAG","MOOD","GROUPING","TAGS"]},
        "status":{"files":3210,"read":12,"albums":1,"tracks":40,"busy":false,"at":1764700000}}"""

    @Test fun readsTheSetting() {
        val s = FileTagsSetting.parse(JSONObject(j))
        assertEquals(listOf("ROONALBUMTAG", "STYLE"), s.album)
        assertEquals(listOf("ROONTRACKTAG", "MOOD", "GROUPING", "TAGS"), s.defaultTrack)
        assertEquals("ROONTRACKTAG, MOOD", FileTagsSetting.words(s.track))
        assertEquals("""{"album":"STYLE, MOOD"}""", FileTagsSetting.body(album = "STYLE, MOOD").toString())
        assertEquals("""{"on":false}""", FileTagsSetting.body(on = false).toString())
    }

    @Test fun saysWhatTheLastLookFound() {   // file-tags.js said()
        val s = FileTagsSetting.parse(JSONObject(j))
        assertEquals("1 album and 40 tracks tagged from 3,210 files.", s.said)
        assertEquals("Off: no tags are read from your files.", s.copy(on = false).said)
        assertEquals("Reading your files… 12 read so far.", s.copy(busy = true).said)
        assertEquals("Your files are read a minute after Lyrion starts, and after every scan.", FileTagsSetting.parse(JSONObject("""{"on":true,"status":{"at":null}}""")).said)
    }
}
