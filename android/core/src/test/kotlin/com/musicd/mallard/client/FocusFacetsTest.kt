package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The Library's Focus as /api/library/facets answers it (lib/libraryview.js, the plugin's Views.pm). */
class FocusFacetsTest {
    @Test fun `Types is offered and kept, as the Shelf's (item 151)`() {
        assertTrue("type" in LibraryView.FACET_IDS)
        assertEquals(LibraryView.FACET_IDS.indexOf("label") + 1, LibraryView.FACET_IDS.indexOf("type"))
    }

    @Test fun `each facet's coverage is read from its own count (the notes never showed)`() {
        val f = Facets.parse(JSONObject("""{"total":8,"facets":[
            {"id":"type","label":"Types","total_values":2,"covered":7,"values":[{"value":"album","label":"Albums","count":5},{"value":"ep","label":"EPs","count":2}]},
            {"id":"decade","label":"Decade","total_values":1,"covered":8,"values":[{"value":"1990","label":"1990s","count":8}]}]}"""))
        assertEquals(7, f.coverage["type"]); assertEquals(8, f.coverage["decade"])
        assertEquals(listOf("Albums", "EPs"), f.facets[0].values.map { it.label })
    }
}
