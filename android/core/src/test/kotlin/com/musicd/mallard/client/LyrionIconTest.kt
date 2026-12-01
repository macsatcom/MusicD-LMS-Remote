package com.musicd.mallard.client

import org.junit.Test
import org.junit.Assert.assertEquals

class LyrionIconTest {
    @Test fun aPluginsOwnIconGoesThroughTheAppsRoute() {
        assertEquals("/api/icon?p=%2Fplugins%2FQobuz%2Fhtml%2Fimages%2Ficon.png", LyrionIcon.path("/plugins/Qobuz/html/images/icon.png"))
        assertEquals("/api/icon?p=%2Fhtml%2Fimages%2Fradio.png", LyrionIcon.path("/html/images/radio.png"))
    }

    @Test fun everythingElseIsLeftAsItIs() {
        for (p in listOf("/api/image/abc?size=100", "/imageproxy/https%3A%2F%2Fx%2Fy.jpg/image.jpg", "https://x/y.png", "/plugins/Qobuz/settings/basic.html"))
            assertEquals(p, LyrionIcon.path(p))
    }
}
