package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** A plugin's icon in Mallard's colours: the same pictures as lib/appalbums.test.js runs through the web's glyph.js. */
class GlyphTest {
    /** A 6x6 picture: [edge] on the ring, [mark] in the middle 2x2, [rest] between (ARGB); its mask's alphas. */
    private fun pic(edge: Int, rest: Int, mark: Int): IntArray {
        val px = IntArray(36) { p ->
            val x = p % 6; val y = p / 6
            val ring = x == 0 || y == 0 || x == 5 || y == 5; val mid = x in 2..3 && y in 2..3
            if (ring) edge else if (mid) mark else rest
        }
        return Glyph.mask(px, 6, 6).map { it ushr 24 }.toIntArray()
    }
    private fun IntArray.at(x: Int, y: Int) = this[y * 6 + x]
    private val white = 0xFFFFFFFF.toInt(); private val black = 0xFF000000.toInt(); private val clear = 0; private val red = 0xFFE8372E.toInt()

    @Test fun darkStrokesOnALightTile() { val a = pic(white, white, black); assertEquals(255, a.at(2, 2)); assertEquals(0, a.at(0, 0)); assertEquals(0, a.at(1, 1)) }
    @Test fun aLightMarkOnADarkTile() { val a = pic(black, black, white); assertEquals(255, a.at(2, 2)); assertEquals(0, a.at(0, 0)) }
    @Test fun aDarkShapeOnNothing() { val a = pic(clear, clear, black); assertEquals(255, a.at(2, 2)); assertEquals(0, a.at(0, 0)) }
    @Test fun aLightShapeOnNothing() { val a = pic(clear, white, white); assertEquals(255, a.at(2, 2)); assertEquals(255, a.at(1, 1)); assertEquals(0, a.at(0, 0)) }
    @Test fun aRedDiscWithWhiteCutOuts() { val a = pic(clear, red, white); assertTrue(a.at(1, 1) > 200); assertEquals(0, a.at(2, 2)); assertEquals(0, a.at(0, 0)) }
    /** LMS's own menu tiles (playlists, search, TIDAL's trophy): a light tile, a thin dark mark, inside a clear margin. */
    @Test fun aLightTileInsideAClearMargin() {
        val n = 24
        val px = IntArray(n * n) { p ->
            val x = p % n; val y = p / n
            if (x < 2 || y < 2 || x >= n - 2 || y >= n - 2) clear else if (x == 12 && y in 6..17) black else 0xFFE9E9E9.toInt()
        }
        val a = Glyph.mask(px, n, n).map { it ushr 24 }
        assertEquals("the mark", 255, a[10 * n + 12]); assertEquals("not the tile", 0, a[10 * n + 5]); assertEquals(0, a[3 * n + 3]); assertEquals(0, a[0])
    }
    @Test fun theMaskIsWhite() { assertEquals(0xFFFFFF, Glyph.mask(intArrayOf(black), 1, 1)[0] and 0xFFFFFF) }
}
