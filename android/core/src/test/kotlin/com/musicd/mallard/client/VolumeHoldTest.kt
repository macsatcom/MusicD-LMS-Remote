package com.musicd.mallard.client

import org.junit.Assert
import org.junit.Test

class VolumeHoldTest {
    private fun assertEquals(expected: Any?, actual: Any?, message: String = "") = Assert.assertEquals(message, expected, actual)
    private val scale = VolumeScale(0.0, 100.0, 1.0, 28.0, "number")

    @Test fun aLevelSentIsShownUntilTheRoomAnswers() {
        val sent = VolumeHold.Sent(80.0, 28.0, 1_000)
        assertEquals(80.0, VolumeHold.shown(28.0, sent, 1_500), "the room hasn't answered: the level sent stays")
        assertEquals(78.0, VolumeHold.shown(78.0, sent, 1_500), "the room answered (its read moved): the room's")
        assertEquals(28.0, VolumeHold.shown(28.0, sent, 1_000 + VolumeHold.HOLD_MS), "held no longer than HOLD_MS")
        assertEquals(28.0, VolumeHold.shown(28.0, null, 1_500), "nothing sent: the room's")
    }

    @Test fun theStepsGoFromTheLevelShown() {
        // The owner's log: + from 28 sent 29 five times, the room still reading 28.
        var sent: VolumeHold.Sent? = null
        val asked = mutableListOf<Double>()
        repeat(3) { i ->
            val to = VolumeHold.scale(scale, sent, 2_000L + i * 300).stepped(1)!!
            asked += to; sent = VolumeHold.Sent(to, scale.value, 2_000L + i * 300)
        }
        assertEquals(listOf(29.0, 30.0, 31.0), asked)
        // A drag let go at 80: the slider stays at 80 and − goes from there.
        val drag = VolumeHold.Sent(80.0, 28.0, 5_000)
        assertEquals(80.0, VolumeHold.scale(scale, drag, 5_400).value)
        assertEquals(79.0, VolumeHold.scale(scale, drag, 5_400).stepped(-1))
    }

    @Test fun aLevelOffTheOneReadAlwaysMovesAStep() {
        // 15 steps: step 4 reads 27; 29 is nearest step 4 too, so it moves to 5 (33).
        assertEquals(5, VolumeIndex.of(29, 4, 15))
        assertEquals(3, VolumeIndex.of(25, 4, 15), "and down")
        assertEquals(4, VolumeIndex.of(27, 4, 15), "the level it reads: no move")
        assertEquals(12, VolumeIndex.of(80, 4, 15), "far off: the nearest step")
        assertEquals(15, VolumeIndex.of(100, 15, 15)); assertEquals(0, VolumeIndex.of(0, 0, 15))
        assertEquals(29, VolumeIndex.of(29, 28, 100), "fine steps: the level itself")
    }
}
