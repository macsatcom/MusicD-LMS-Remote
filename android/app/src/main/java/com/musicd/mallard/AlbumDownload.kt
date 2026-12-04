package com.musicd.mallard

import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.musicd.mallard.client.Album
import com.musicd.mallard.client.Downloads

/**
 * ⋯'s Download on an album of the library's own files (owner, 3 Dec, item 172: "Each local album will have a Download
 * option in their overflow menu on the album view page"): Download (Download again after a failure), Downloading… 3/12
 * while it comes, Remove download once it is on the phone (asked first). Null for a streamed album or the phone's own.
 */
@Composable
internal fun rememberDownload(a: Album?, phone: String?): Pair<String, () -> Unit>? {
    val context = LocalContext.current
    var removing by remember { mutableStateOf<String?>(null) }
    removing?.let { id -> ConfirmDialog(Downloads.REMOVE_QUESTION) { yes -> removing = null; if (yes) Thread { PhoneDownloads.remove(context.applicationContext, id) }.start() } }
    if (a == null || phone != null || Downloads.why(a.album) != null) return null
    val id = Downloads.idOf(a.album.title, a.album.subtitle)
    val d = PhoneDownloads.state.value.firstOrNull { it.id == id }
    fun say(text: String) = Handler(Looper.getMainLooper()).post { Toast.makeText(context, text, Toast.LENGTH_SHORT).show() }
    fun act() {
        when (d?.state) {
            Downloads.DONE -> removing = id
            null, Downloads.FAILED -> Thread { say(PhoneDownloads.ask(context.applicationContext, a.album) ?: "Downloading to this phone") }.start()
            else -> say("On its way: ${d?.done ?: 0} of ${(d?.tracks?.size ?: 0).coerceAtLeast(1)} tracks")
        }
    }
    return Downloads.menuWords(d) to { act() }
}
