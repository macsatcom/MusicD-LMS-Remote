package com.musicd.mallard

import android.content.Context
import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.musicd.mallard.client.ServerClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/*
 * The question asked when a player is chosen while the one left is playing. (Play on's Group zones and Device power are
 * views inside the picker now: ZoneViews.kt, item 214.)
 */

private fun toast(context: Context, text: String) = Toast.makeText(context, text, Toast.LENGTH_SHORT).show()

/**
 * A room chosen on a native screen ([NativeShell.roomChosen]): the room it came from, and the one chosen, while the
 * question whether to move what's playing there is open ([RoomAskOver]).
 */
internal object RoomAsk {
    val asked = mutableStateOf<Pair<String, String>?>(null)
    /** The question drawn (for the log, item 121: asked, it is first checked, and drawn only if the room left is playing). */
    val drawn = mutableStateOf(false)
    fun chosen(from: String, to: String) { if (from.isNotEmpty() && to.isNotEmpty() && from != to) asked.value = from to to }
}

/**
 * The page's question when a room is chosen (album-grid.js), the app's own now: only when the room left is playing an
 * album, "Move what's playing in Kitchen to Study?"; Yes moves it there. Composed by the shell over every screen.
 */
@Composable
internal fun RoomAskOver(client: () -> ServerClient?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val ask by RoomAsk.asked
    var question by remember { mutableStateOf<String?>(null) }
    var toName by remember { mutableStateOf("") }
    LaunchedEffect(ask) {
        question = null
        val (from, to) = ask ?: return@LaunchedEffect
        val c = client() ?: return@LaunchedEffect
        val names = withContext(Dispatchers.IO) {
            runCatching { if (!c.playingAlbum(from)) null else c.rooms().associate { it.id to it.name } }.getOrNull()
        }
        if (names == null) { RoomAsk.asked.value = null; return@LaunchedEffect }
        toName = names[to] ?: "this player"
        question = "Move what's playing in ${names[from] ?: "the other player"} to $toName?"
    }
    val q = question ?: return
    val (from, to) = ask ?: return
    DisposableEffect(Unit) { RoomAsk.drawn.value = true; onDispose { RoomAsk.drawn.value = false } }
    ConfirmDialog(q) { yes ->
        question = null; RoomAsk.asked.value = null
        val c = client()
        if (yes && c != null) scope.launch {
            val failed = withContext(Dispatchers.IO) { runCatching { c.transferZone(from, to) }.exceptionOrNull() }
            toast(context, if (failed == null) "Moved to $toName" else failed.message ?: "Couldn't move the music")
        }
    }
}
