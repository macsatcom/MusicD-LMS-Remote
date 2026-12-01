package com.musicd.mallard

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.Moved
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.addPluginRepo
import com.musicd.mallard.client.lmsHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Settings → System → Move to Lyrion (bug-list item 70, Step 80): shown while this phone uses the Mallard SERVER. Until
 * Lyrion runs Mallard's plugin, new enough, it says so and adds the plugin's repository to Lyrion in one tap (then the
 * plugin is installed from Lyrion's Plugins and Lyrion restarted) — the move's own choice of repository first (a release
 * build's is the website's, which outlives the container); once it does, a release build moves by itself and a
 * test build offers Move now. When the move is done the server retires and this phone follows (MoveFollow).
 */
@Composable
internal fun MoveRow(client: () -> ServerClient?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var status by remember { mutableStateOf<Moved.Status?>(null) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        val c = client() ?: return@LaunchedEffect
        status = withContext(Dispatchers.IO) {
            val inLyrion = runCatching { c.health().inLyrion }.getOrDefault(true)
            if (inLyrion) null else runCatching { c.moveStatus() }.getOrNull()   // in Lyrion already, or a server without the move: no row
        }
    }
    val s = status ?: return
    SetupRow("Move to Lyrion", Modifier, null) {
        if (s.ready && !s.auto) SetupButton(if (busy) "…" else "Move now", busy, Modifier.clickable(enabled = !busy) {
            val c = client() ?: return@clickable
            busy = true
            scope.launch {
                val r = withContext(Dispatchers.IO) { runCatching { c.moveNow() } }
                setupToast(context, r.fold({ "Moving — Mallard follows to Lyrion by itself in a minute or two" }, { Failure.said(it, "Couldn't start the move") }))
                busy = false
            }
        })
        else if (!s.ready) SetupButton(if (busy) "…" else "Add to Lyrion", busy, Modifier.clickable(enabled = !busy) {
            val c = client() ?: return@clickable
            busy = true
            scope.launch {
                val r = withContext(Dispatchers.IO) { runCatching { c.addPluginRepo(s.repo.takeIf { it.isNotEmpty() } ?: runCatching { c.lmsHelper().repo }.getOrNull().orEmpty()) } }
                setupToast(context, r.fold({ "Added — now install Mallard in Lyrion's Plugins, and restart Lyrion" }, { Failure.said(it, "Couldn't add the repository") }))
                busy = false
            }
        })
    }
    SetupNote(Moved.words(s), Modifier)
    s.lastError?.takeIf { s.lastOk == false }?.let { SetupNote("Last try: $it", Modifier.padding(top = 6.dp)) }
}
