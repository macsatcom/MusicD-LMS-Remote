package com.musicd.mallard.client

import kotlin.math.abs

/*
 * PLAYING ON FROM THE PHONE'S CACHE (owner, 2 Dec, bug-list item 107: "if the phone has cached up to five tracks ahead then
 * an offline mode or loss of connection to the server should allow those cached tracks to continue playing, and normal
 * playback to resume once the connection is re-established"). Lyrion hands its player one track ahead; while it can't be
 * reached the phone plays on by itself, in Lyrion's own queue order (the order its cache ahead was asked in), only tracks
 * it holds WHOLE, never skipping one; back in touch, it says where it is and Lyrion goes there (the phone's place wins).
 */
object OfflineQueue {
    /**
     * The track to play after [current], from [order] (Lyrion's queue after the track [askedAt] that was playing when it
     * was asked): the next one when the phone holds it whole ([held]), else none — a track not on the phone ends the
     * playing on, never skipped over.
     */
    fun next(order: List<String>, askedAt: String?, current: String?, held: (String) -> Boolean): String? {
        if (current == null) return null
        val from = if (current == askedAt) 0 else order.indexOf(current).let { if (it < 0) return null else it + 1 }
        return order.getOrNull(from)?.takeIf(held)
    }

    /** How close a track Lyrion sends must be to where the phone is in it to be the same playing (not started again). */
    const val SAME_MS = 15_000L

    /**
     * Whether Lyrion's fresh track ([addId] from [startMs]) is the one the phone is playing ([playingId], [positionMs] into
     * it) — after the phone said where it was: kept playing, never started over.
     */
    fun same(playingId: String?, positionMs: Long, addId: String?, startMs: Long): Boolean =
        playingId != null && playingId == addId && abs(positionMs - startMs) <= SAME_MS

    /** How long after saying where it is the phone keeps Lyrion's stop and restarts of that track from touching it. */
    const val RESYNC_MS = 20_000L
}
