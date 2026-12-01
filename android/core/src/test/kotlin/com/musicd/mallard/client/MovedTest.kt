package com.musicd.mallard.client

import com.sun.net.httpserver.HttpServer
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.InetSocketAddress

class MovedTest {
    private fun retired(to: String?) = JSONObject().put("app", "musicd-lms-remote").put("version", "1.0.90").put("retired", true).put("moved_to", to).put("ready", false)

    @Test fun `a retired server's status reads as retired, with where it went`() {
        val h = Health.parse(retired("http://192.168.1.10:9000"))
        assertTrue(h.retired)
        assertEquals("http://192.168.1.10:9000", h.movedTo)
        assertFalse(h.connected)
        assertEquals(ServerAddress("192.168.1.10", 9000), Moved.target(h))
    }

    @Test fun `an ordinary server isn't retired and goes nowhere`() {
        val h = Health.parse(JSONObject().put("app", "musicd-lms-remote").put("paired", true))
        assertFalse(h.retired)
        assertNull(h.movedTo)
        assertNull(Moved.target(h))
    }

    @Test fun `an address the server could reach and a phone can't is no target (Mallard looks on the Wi-Fi instead)`() {
        for (to in listOf("http://127.0.0.1:9000", "http://localhost:9000", "http://host.docker.internal:9000", "http://lms:9000", "http://172.17.0.1:9000", "http://[::1]:9000", "nonsense")) {
            assertNull(to, Moved.target(Health.parse(retired(to))))
        }
        for (to in listOf("http://lyrion.lan:9000", "http://10.0.0.5:9000", "http://[fd00::5]:9000", "http://music.example.com:9000")) {
            assertEquals(to, true, Moved.target(Health.parse(retired(to))) != null)
        }
        assertNull(Moved.target(Health.parse(retired(null))))
    }

    @Test fun `the removal steps and the move status read`() {
        val r = Moved.removal(JSONObject("""{"moved_to":"http://x:9000","remove":{"container":"abc","command":"docker rm -f abc","steps":["one","two"]}}"""))
        assertEquals(Moved.Removal("docker rm -f abc", listOf("one", "two")), r)
        assertNull(Moved.removal(JSONObject("{}")))
        val s = Moved.status(JSONObject("""{"plugin":null,"min":"1.4.59","ready":false,"repo":"https://r/repo.xml","auto":true,"last":{"ok":false,"step":"needs_plugin","error":"Add Mallard"}}"""))
        assertEquals(Moved.Status(null, "1.4.59", false, "https://r/repo.xml", true, false, "Add Mallard"), s)
        assertTrue(Moved.words(s).startsWith("First add Mallard to Lyrion"))
        assertTrue(Moved.words(s.copy(plugin = "1.4.50")).contains("1.4.59 or newer"))
        assertTrue(Moved.words(s.copy(plugin = "1.4.60", ready = true)).contains("by itself"))
        assertTrue(Moved.words(s.copy(plugin = "1.4.60", ready = true, auto = false)).startsWith("Lyrion runs Mallard 1.4.60. Move now"))
        assertNull(Moved.status(JSONObject("{}")).lastOk)
    }

    @Test fun `the client asks the server's move routes`() {
        val srv = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        val asked = mutableListOf<String>()
        fun reply(path: String, code: Int, body: String) = srv.createContext(path) { ex ->
            asked += ex.requestMethod + " " + ex.requestURI.path
            val b = body.toByteArray(); ex.sendResponseHeaders(code, b.size.toLong()); ex.responseBody.use { it.write(b) }
        }
        reply("/api/move", 200, """{"plugin":"1.4.59","min":"1.4.59","ready":true,"repo":"r","auto":false,"last":null}""")
        reply("/api/moved", 200, """{"moved_to":"http://x:9000","remove":{"command":"docker rm -f abc","steps":[]}}""")
        srv.start()
        try {
            val c = ServerClient(ServerAddress("127.0.0.1", srv.address.port), 4000)
            assertTrue(c.moveStatus().ready)
            c.moveNow()
            assertEquals("docker rm -f abc", c.movedRemoval()?.command)
            assertEquals(listOf("GET /api/move", "POST /api/move", "GET /api/moved"), asked)
        } finally { srv.stop(0) }
    }
}
