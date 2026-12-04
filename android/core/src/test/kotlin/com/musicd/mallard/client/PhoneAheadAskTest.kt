package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** The phone's ask for its tracks ahead says the form it keeps them in (item 70, Step 78: the plugin makes them ready so). */
class PhoneAheadAskTest {
    @Test fun theFormGoesWithTheAsk() {
        assertEquals("/api/phone/ahead?player_id=02%3A6d%3A01%3A02%3A03%3A04&count=5&q=opus", aheadPath("02:6d:01:02:03:04", 5, "opus"))
        assertEquals("/api/phone/ahead?player_id=x&count=5&q=opus&kbps=128", aheadPath("x", 5, "opus128"))
        assertEquals("/api/phone/ahead?player_id=02%3A6d%3A01%3A02%3A03%3A04&count=20", aheadPath("02:6d:01:02:03:04", 20, null))
    }
}
