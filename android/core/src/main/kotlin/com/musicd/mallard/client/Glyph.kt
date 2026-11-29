package com.musicd.mallard.client

/**
 * A plugin's own icon drawn in Mallard's colours (owner, 2026-11-29: "use Mallard colour themes for the icons"): its
 * picture turned into a mask the app paints in brass. The web's public/glyph.js is the same rule, and GlyphTest runs the
 * pictures lib/glyph.test.js runs:
 *  - a tile's edge opaque and dark → the light parts are the mark (Qobuz's own icon);
 *  - a shape on nothing, mostly light → the whole shape is the mark;
 *  - otherwise → the dark parts are the mark (TIDAL's and Qobuz's menu tiles, Listen Later, Pitchfork's disc).
 */
object Glyph {
    private fun lum(c: Int): Double = (0.2126 * ((c shr 16) and 255) + 0.7152 * ((c shr 8) and 255) + 0.0722 * (c and 255)) / 255.0
    private fun clamp(x: Double) = x.coerceIn(0.0, 1.0)

    /** The mask of [argb] ([w] by [h]): white, each pixel's alpha the mark's. */
    fun mask(argb: IntArray, w: Int, h: Int): IntArray {
        var edge = 0; var edgeOpaque = 0; var edgeLum = 0.0; var opaque = 0; var allLum = 0.0
        for (y in 0 until h) for (x in 0 until w) {
            val c = argb[y * w + x]
            val solid = (c ushr 24) > 128
            if (solid) { opaque++; allLum += lum(c) }
            if (x == 0 || y == 0 || x == w - 1 || y == h - 1) { edge++; if (solid) { edgeOpaque++; edgeLum += lum(c) } }
        }
        val onTile = edge > 0 && edgeOpaque.toDouble() / edge >= 0.5
        val mode = if (onTile) (if (edgeLum / edgeOpaque < 0.5) LIGHT else DARK) else if (opaque > 0 && allLum / opaque > 0.75) SHAPE else DARK
        return IntArray(w * h) { p ->
            val c = argb[p]
            val a = (c ushr 24) / 255.0
            val l = lum(c)
            val m = when (mode) { SHAPE -> 1.0; LIGHT -> clamp((l - 0.3) / 0.5); else -> clamp((0.86 - l) / 0.6) }
            (Math.round(m * a * 255).toInt() shl 24) or 0xFFFFFF
        }
    }

    private const val DARK = 0
    private const val LIGHT = 1
    private const val SHAPE = 2
}
