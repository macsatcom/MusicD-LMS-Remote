package com.musicd.mallard.client

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Mallard's viewer fixes Lyrion's pages by the web app's rules (public/lms-embed-fix.js): change one, change both. */
class LmsEmbedTest {
    private val web: String by lazy {
        generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "public/lms-embed-fix.js") }.first { it.exists() }.readText()
    }

    @Test fun theSameRulesAsTheWebApp() {
        // the same pages, the same marker, the same viewport, the same two sheets, Material's look its own
        for (part in listOf(LmsEmbed.PATHS, "musicd-embed-fix", "width=device-width, initial-scale=1", "/lms-embed-fix.css", "/lms-embed.css", """^\/material\//""")) {
            assertTrue("the web app's file has $part", web.contains(part))
            assertTrue("Mallard's script has $part", LmsEmbed.FIX_JS.contains(part))
        }
    }
}
