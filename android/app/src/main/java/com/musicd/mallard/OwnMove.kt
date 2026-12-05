package com.musicd.mallard

import android.os.Handler
import android.os.Looper
import androidx.media3.common.Player
import com.musicd.mallard.client.QueueMoves
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * The Queue's moves on the phone's own player (item 193; OwnList away from home, LocalPlay for the phone's own music):
 * planned as the server plans Lyrion's (core QueueMoves), each step ExoPlayer's moveMediaItem — out at <from>, back in at
 * <to> of what is left, as Lyrion's `playlist move`. [play] plays the first of them. A plan the rules refuse moves nothing.
 */
internal object OwnMove {
    fun apply(p: Player, places: List<Long>, before: Long?, place: String?, play: Boolean) {
        val plan = QueueMoves.plan(p.mediaItemCount, p.currentMediaItemIndex, places.map { it.toInt() }, before?.toInt(), place)
        if (plan.error != null) return
        for ((from, to) in plan.moves) p.moveMediaItem(from, to)
        if (play && plan.first >= 0) { p.seekTo(plan.first, 0); LocalNow.command("play") }
    }

    /** [block] on the main thread through [main], waited for (3 s at most: null then), or at once when already there (OwnList's). */
    fun <T> onMain(main: Handler, block: () -> T): T? {
        if (Looper.myLooper() == Looper.getMainLooper()) return block()
        val done = CountDownLatch(1)
        var out: T? = null
        main.post { try { out = block() } finally { done.countDown() } }
        return if (done.await(3, TimeUnit.SECONDS)) out else null
    }
}
