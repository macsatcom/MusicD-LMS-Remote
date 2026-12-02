package com.musicd.mallard.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

/** Item 125 (owner, 2 Dec): the word Lyrion can be read, and the animation ends smoothly on the mark. */
class SplashPlanTest {
    private val screens = listOf(360f, 411f, 600f, 800f, 1280f).map { SplashPlan.screenUnits(it) }

    @Test fun theWordIsWholeOnScreenAndStillForMoreThanASecond() {
        for (w in screens) {
            var still = 0
            var last: SplashPlan.Frame? = null
            for (ms in 0..SplashPlan.MS step 10) {
                val f = SplashPlan.at(ms.toFloat(), w)
                val left = f.logoX + SplashPlan.INK_LEFT * f.logoK
                val right = f.logoX + SplashPlan.INK_RIGHT * f.logoK
                val half = (w - SplashPlan.MARK) / 2   // the screen's edges, in the mark's units: -half and MARK + half
                val whole = f.logo >= 0.999f && left >= -half && right <= SplashPlan.MARK + half && right <= f.cut
                val same = last != null && abs(f.logoX - last.logoX) < 0.01f && abs(f.logoK - last.logoK) < 0.0001f
                still = if (whole && same) still + 10 else 0
                if (still >= 1100) break
                last = f
            }
            assertTrue("on a screen $w wide, the whole word is shown still for over a second", still >= 1100)
        }
    }

    @Test fun theWordIsBigEnoughToRead() {
        // a phone 360 dp wide: the logo's ink at least two thirds of the width
        val w = SplashPlan.screenUnits(360f)
        assertTrue((SplashPlan.INK_RIGHT - SplashPlan.INK_LEFT) * SplashPlan.readK(w) >= w * 0.66f)
    }

    @Test fun nothingJumps() {
        for (w in screens) {
            var last = SplashPlan.at(0f, w)
            for (ms in 1..SplashPlan.MS) {
                val f = SplashPlan.at(ms.toFloat(), w)
                val moves = listOf(f.logoX - last.logoX, f.logoY - last.logoY, (f.logoK - last.logoK) * SplashPlan.LOGO_W, f.duckX - last.duckX, f.wipe - last.wipe)
                assertTrue("at $ms ms nothing moves more than 3 units in a millisecond: $moves", moves.all { abs(it) < 3f })
                val fades = listOf(f.logo - last.logo, f.line - last.line, f.tile - last.tile, f.name - last.name, f.all - last.all)
                assertTrue("at $ms ms nothing fades more than 0.5% in a millisecond: $fades", fades.all { abs(it) < 0.005f })
                last = f
            }
        }
    }

    @Test fun itStartsAndEndsAtRest() {
        val w = SplashPlan.screenUnits(411f)
        val a = SplashPlan.at(0f, w)
        assertEquals(0f, a.logo, 0f)
        assertEquals(1f, a.all, 0f)
        assertTrue("the duck starts off the screen", a.duckX + 38f > SplashPlan.MARK + (w - SplashPlan.MARK) / 2)
        val held = SplashPlan.at(4050f, w)
        assertEquals("the duck's axis on the line", SplashPlan.AXIS, held.cut, 0.001f)
        for (v in listOf(held.line, held.tile, held.name, held.all)) assertEquals(1f, v, 0.0001f)
        assertEquals("Lyrion's logo has gone", 0f, held.logo, 0.0001f)
        for (x in 0 until SplashPlan.AXIS.toInt()) {
            assertEquals("nothing of the near half is left at $x", 0f, SplashPlan.nearAt(held, x.toFloat()), 0f)
            assertEquals("the mark's waveform is whole at $x", 1f, SplashPlan.waveAt(held, x.toFloat()), 0f)
        }
        assertEquals("and then it has faded out", 0f, SplashPlan.at(SplashPlan.MS.toFloat(), w).all, 0.0001f)
    }

    @Test fun theNearHalfIsWipedWithASoftEdgeNotFadedThrough() {
        val w = SplashPlan.screenUnits(411f)
        val mid = SplashPlan.at(3150f, w)
        val shown = (0 until SplashPlan.AXIS.toInt()).map { SplashPlan.nearAt(mid, it.toFloat()) }
        assertTrue("half way: gone at the left", shown.first() == 0f)
        assertTrue("whole near the axis", shown.last() == 1f)
        assertTrue("soft between", shown.any { it > 0.2f && it < 0.8f })
        val before = SplashPlan.at(2750f, w)
        assertTrue("whole until it starts", (40 until SplashPlan.AXIS.toInt()).all { SplashPlan.nearAt(before, it.toFloat()) == 1f })
    }

    @Test fun neverTwoSetsOfBarsAtOnce() {
        for (w in screens) for (ms in 0..SplashPlan.MS step 5) {
            val f = SplashPlan.at(ms.toFloat(), w)
            val wave = (56..205).maxOf { SplashPlan.waveAt(f, it.toFloat()) }   // the mark's bars lie from 56 to 205
            assertTrue("at $ms ms Lyrion's bars ($f.logo) and the mark's ($wave) are not both showing", f.logo == 0f || wave == 0f)
        }
    }
}
