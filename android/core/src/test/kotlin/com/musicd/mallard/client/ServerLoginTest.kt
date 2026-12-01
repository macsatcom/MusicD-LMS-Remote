package com.musicd.mallard.client

import com.sun.net.httpserver.HttpServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.net.InetSocketAddress

/** Lyrion's password (item 70, Step 7): asked for, sent to Mallard's own address only, never to another host. */
class ServerLoginTest {
    @After fun none() = ServerLogin.set(null, null)

    @Test fun theHeaderIsLyrionsBasicAndOnlyForMallardsOwnAddress() {
        ServerLogin.set(" admin ", "pässword")
        assertEquals("Basic YWRtaW46cMOkc3N3b3Jk", ServerLogin.authorization)   // admin:pässword, UTF-8
        assertEquals("admin", ServerLogin.user)
        val base = "http://192.168.1.5:9000"
        assertEquals(ServerLogin.authorization, ServerLogin.headerFor("$base/api/status", base))
        assertEquals(ServerLogin.authorization, ServerLogin.headerFor(base, base))
        assertNull(ServerLogin.headerFor("https://static.example.org/cover.jpg", base))
        assertNull(ServerLogin.headerFor("http://192.168.1.5:90000/x", base))   // another port that starts the same
        ServerLogin.set("", "x")
        assertNull(ServerLogin.authorization); assertNull(ServerLogin.user)
    }

    @Test fun aLyrionWithAPasswordIsAskedWithIt() {
        val seen = mutableListOf<String?>()
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/api/status") { ex ->
            val auth = ex.requestHeaders.getFirst("Authorization"); seen.add(auth)
            val ok = auth == ServerLogin.basic("admin", "secret")
            val body = (if (ok) """{"app":"mallard","paired":true,"zone_count":1}""" else "<html>401</html>").toByteArray()
            if (!ok) ex.responseHeaders.add("WWW-Authenticate", "Basic realm=\"Lyrion Music Server\"")
            ex.sendResponseHeaders(if (ok) 200 else 401, body.size.toLong()); ex.responseBody.use { it.write(body) }
        }
        server.start()
        try {
            val c = ServerClient(ServerAddress("127.0.0.1", server.address.port), 4000)
            try { c.health(); fail("no password: refused") } catch (e: ServerClient.ServerException) { assertTrue(e.needsLogin) }
            ServerLogin.set("admin", "wrong")
            try { c.health(); fail("a wrong one: refused") } catch (e: ServerClient.ServerException) { assertTrue(e.needsLogin) }
            ServerLogin.set("admin", "secret")
            assertTrue(c.health().inLyrion)
            assertEquals(listOf(null, ServerLogin.basic("admin", "wrong"), ServerLogin.basic("admin", "secret")), seen)
        } finally { server.stop(0) }
    }
}
