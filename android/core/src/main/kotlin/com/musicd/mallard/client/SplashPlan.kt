package com.musicd.mallard.client

/**
 * THE OPENING ANIMATION'S TIMELINE (item 97; owner, 2 Dec, item 125: "a little slower so the word Lyrion can be read …
 * smoother towards the end and morph it better"). Pure, so it is tested here; the app's Splash.kt only draws what [at]
 * says. Everything is in the Mallard mark's own units (a 512 square, centred on the screen) and milliseconds.
 *
 *   0 – 0.6 s   Lyrion's logo (its waveform and its word) comes up whole, at a size the screen can show and read.
 *   0.6 – 1.8 s it holds, still: the word can be read.
 *   1.8 – 2.8 s it grows to the mark's size, its tallest bar onto the mark's, while the brass duck slides in from the right
 *               (1.7 – 2.6 s); the word runs into the duck's head (the logo is cut at the duck's middle).
 *   2.5 – 2.9 s Lyrion's bars dim away beside the whole duck.
 *   2.8 – 3.5 s the duck's near half is wiped away, left to right, with a soft edge, and the mark's own waveform is
 *               uncovered behind the wipe's front — never two sets of bars at once (the old cross-fade's ghosting); the
 *               brass line grows from its middle as the wipe reaches it; the tile and the name come up.
 *   4.05 – 4.5 s the mark held, then the whole of it fades out over the app.
 */
object SplashPlan {
    const val MS = 4500

    // The mark (tools/make-icons.py --splash): the duck's axis, its first engraved column, at 229 (the duck image's centre
    // column, 256, lands there); the near half's outline starts at the duck image's column 38; the tallest bar's middle at
    // (195.5, 255.5), 299 high.
    const val MARK = 512f
    const val AXIS = 229f
    private const val DUCK_LEFT = 38f
    private const val BAR_X = 195.5f
    private const val BAR_Y = 255.5f
    // Lyrion's logo (869 x 256): its ink from (69, 42) to (778, 214), its tallest bar at (193.5, 127.5), 169 high.
    const val LOGO_W = 869f
    const val LOGO_H = 256f
    const val INK_LEFT = 69f
    const val INK_RIGHT = 778f
    private const val LOGO_BAR_X = 193.5f
    private const val LOGO_BAR_Y = 127.5f
    /** At rest the logo's tallest bar is as tall as the mark's. */
    const val REST_K = 299f / 169f
    /** The soft edge of the near half's wipe. */
    const val FEATHER = 64f

    /**
     * One moment. The logo's top-left ([logoX], [logoY]) and scale [logoK]; the duck image's left [duckX] (its axis at
     * duckX + 256; the logo is cut there); the near half's wipe front [wipe] (left of it gone, [FEATHER] of soft edge
     * after it; the mark's waveform shows where the near half has gone, [waveAt]); the rest as how far each has come, 0 to
     * 1; [all] the whole overlay's opacity.
     */
    data class Frame(
        val logoX: Float, val logoY: Float, val logoK: Float, val logo: Float,
        val duckX: Float, val wipe: Float, val line: Float, val tile: Float, val name: Float, val all: Float,
    ) {
        /** Where the logo is cut: the duck's middle. */
        val cut: Float get() = duckX + 256f
    }

    /** Smoother than smooth: no speed and no acceleration at either end, so nothing starts or stops with a jolt. */
    fun ease(t: Float): Float { val x = t.coerceIn(0f, 1f); return x * x * x * (x * (x * 6f - 15f) + 10f) }
    private fun part(s: Float, from: Float, to: Float): Float = ease((s - from) / (to - from))
    private fun mix(a: Float, b: Float, k: Float): Float = a + (b - a) * k

    /** The logo's size while it is read: its ink across 80% of the screen, never more than at rest. */
    fun readK(screenUnits: Float): Float = minOf(0.8f * screenUnits / (INK_RIGHT - INK_LEFT), REST_K)

    /** The moment [ms] in, on a screen [screenUnits] wide (in the mark's units). */
    fun at(ms: Float, screenUnits: Float): Frame {
        val s = ms / 1000f
        val k0 = readK(screenUnits)
        // read: its ink centred on the screen; rest: its tallest bar on the mark's
        val readX = MARK / 2 - (INK_LEFT + INK_RIGHT) / 2 * k0
        val readY = MARK / 2 - LOGO_H / 2 * k0
        val restX = BAR_X - LOGO_BAR_X * REST_K
        val restY = BAR_Y - LOGO_BAR_Y * REST_K
        val come = part(s, 0f, 0.6f)
        val grow = part(s, 1.8f, 2.8f)
        val k = mix(k0, REST_K, grow)
        // the logo's position follows its scale, so the bar it grows round travels straight to the mark's
        val x = mix(readX - 48f, readX, come) + (restX - readX) * grow
        val y = mix(readY, restY, grow)
        val duckFrom = (screenUnits + MARK) / 2   // just off the right edge
        val duckX = mix(duckFrom, AXIS - 256f, part(s, 1.7f, 2.6f))
        val near = part(s, 2.8f, 3.5f)
        // the wipe starts a feather's width before the near half at rest and ends past the axis: nothing of it is left
        val wipe = mix(AXIS - 256f + DUCK_LEFT - FEATHER, AXIS + 1f, near)
        return Frame(
            logoX = x, logoY = y, logoK = k, logo = come * (1f - part(s, 2.5f, 2.9f)),
            duckX = duckX, wipe = wipe, line = part(s, 3.1f, 3.6f), tile = part(s, 3.1f, 3.7f),
            name = part(s, 3.3f, 3.9f), all = 1f - part(s, 4.05f, 4.5f),
        )
    }

    /** How much of the near half shows at [x] (the mark's units): gone left of the wipe front, whole a feather after it
     *  (the near half itself ends at the duck's middle, [Frame.cut]). */
    fun nearAt(f: Frame, x: Float): Float = ((x - f.wipe) / FEATHER).coerceIn(0f, 1f)

    /** How much of the mark's waveform shows at [x]: what the wipe has uncovered (it lies wholly left of the axis). */
    fun waveAt(f: Frame, x: Float): Float = if (x >= AXIS) 0f else 1f - nearAt(f, x)

    /** The screen's width in the mark's units, as Splash.kt sizes the mark: 62% of the width, at most 300 dp. */
    fun screenUnits(widthDp: Float): Float = MARK * widthDp / minOf(widthDp * 0.62f, 300f)
}
