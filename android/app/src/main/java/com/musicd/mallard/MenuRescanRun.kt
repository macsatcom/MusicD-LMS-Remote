package com.musicd.mallard

import android.content.Context
import android.widget.Toast
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.MenuRescan
import com.musicd.mallard.client.ServerClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * The side menu's Rescan library (item 162; core [MenuRescan]): Lyrion's everyday scan, then Mallard's library, which
 * the plugin builds again when Lyrion's scan ends. Followed on the shell's scope, so the last word comes long after the
 * menu has gone; then the screens read their albums again ([LibraryLive.moved]). One follow at a time.
 */
internal object MenuRescanRun {
    @Volatile private var following = false

    fun start(context: Context, c: ServerClient, scope: CoroutineScope) {
        val app = context.applicationContext
        fun say(text: String) = Toast.makeText(app, text, Toast.LENGTH_LONG).show()
        scope.launch {
            val r = withContext(Dispatchers.IO) { runCatching { c.rescan() } }
            r.exceptionOrNull()?.let { say(Failure.said(it, MenuRescan.FAILED)); return@launch }
            say(MenuRescan.STARTED)
            if (following) return@launch
            following = true
            try { if (follow(c)) { LibraryLive.moved(); say(MenuRescan.DONE) } } finally { following = false }
        }
    }

    /** Lyrion's scan to its end, then Mallard's library built again: true once both are done. */
    private suspend fun follow(c: ServerClient): Boolean {
        val until = System.currentTimeMillis() + MenuRescan.MAX_MS
        suspend fun ask(path: String): JSONObject? = withContext(Dispatchers.IO) { runCatching { c.getJson(path) }.getOrNull() }
        delay(MenuRescan.POLL_MS)
        while (MenuRescan.scanning(ask("/api/lms/settings-info")) != false) {
            if (System.currentTimeMillis() > until) return false
            delay(MenuRescan.POLL_MS)
        }
        delay(MenuRescan.SETTLE_MS)
        while (!MenuRescan.ready(ask("/api/search-status"))) {
            if (System.currentTimeMillis() > until) return false
            delay(MenuRescan.POLL_MS)
        }
        return true
    }
}
