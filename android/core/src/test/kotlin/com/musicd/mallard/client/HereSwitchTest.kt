package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** This phone chosen, then a room (item 237): the steps go toward the choice made last. */
class HereSwitchTest {
    private val said = mutableListOf<String>()
    private var want = true

    private fun step(id: String?, hello: () -> String? = { said += "hello"; "p1" }) = HereSwitch.settle(
        want = { want }, id = id, hello = hello,
        start = { said += "start $it" }, stop = { said += "stop" }, bye = { said += "bye $it" })

    @Test fun `This phone chosen, hello, then its sound`() {
        assertEquals("p1", step(null))
        assertEquals(listOf("hello", "start p1"), said)
    }

    @Test fun `a room chosen while the hello was out, the answer is said goodbye to, never played`() {
        val after = step(null) { said += "hello"; want = false; "p1" }   // the room chosen while the server answered
        assertNull(after)
        assertEquals(listOf("hello", "bye p1"), said)
    }

    @Test fun `a room chosen once it plays, its sound stopped and goodbye`() {
        want = false
        assertNull(step("p1"))
        assertEquals(listOf("stop", "bye p1"), said)
    }

    @Test fun `This phone chosen again while it plays, or a room with none playing, nothing`() {
        assertEquals("p1", step("p1"))
        want = false
        assertNull(step(null))
        assertEquals(emptyList<String>(), said)
    }

    @Test fun `the server did not start it, nothing played, nothing to stop`() {
        assertNull(step(null) { said += "hello"; null })
        assertEquals(listOf("hello"), said)
    }
}
