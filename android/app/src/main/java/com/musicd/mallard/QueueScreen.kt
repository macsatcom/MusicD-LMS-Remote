package com.musicd.mallard

import android.widget.Toast
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.NowPlayingView
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.QueueMenu
import com.musicd.mallard.client.QueueView
import com.musicd.mallard.client.ServerClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Now playing's Queue tab, natively, as the page's (public/app.js loadQueue + queue-edit.js, item 193): what is to come
 * under "Now playing". A tap opens a track's options in the zone picker's look (item 255, QueueOptions): Play from here,
 * Play next, Move to end, Remove. The ⋯ (QueueHead) offers Select tracks and Clear
 * upcoming tracks; selecting — from it, or a long press — each row wears a tick box and a tap ticks it, and the ⋯ plays
 * the chosen now or next, moves them to the end or takes them out (core QueueMenu, the web's table). Every row but the
 * playing one has a grab pad (owner: "Hold to grab and move up or down the queue … letting go drops it where it was
 * placed"); held on a chosen row it carries every chosen row as one block, the rows between them staying where they are
 * (core QueueMoves / the server's queuemove.js plan Lyrion's steps). Above "Now playing", behind a fold, the tracks
 * already played (item 253, QueuePlayed.kt): a tap offers Play next / Play from here / Add to queue in the zone picker's
 * look, and they are chosen as the upcoming ones are (a long press, or the ⋯), the ⋯ then putting the chosen in again.
 * The queue is asked for again whenever the room changes ([changed]) and after every change.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun QueueScreen(zoneId: String, client: () -> ServerClient?, changed: Any?, modifier: Modifier = Modifier, playing: Boolean = false) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var view by remember(zoneId) { mutableStateOf<QueueView?>(null) }
    var failed by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableStateOf(0) }
    var picks by remember { mutableStateOf<List<Long>?>(null) }        // selecting: the chosen tracks
    var inPlayed by remember { mutableStateOf(false) }                  // …among the played ones (item 253)
    var options by remember { mutableStateOf<Long?>(null) }             // the played track whose options are open
    var ask by remember { mutableStateOf<Pair<String, () -> Unit>?>(null) }
    // A drag: the rows as they stand while it lasts ([order], their ids), the rows held, how far they ride from their place.
    var order by remember { mutableStateOf<List<Long>?>(null) }
    var held by remember { mutableStateOf<List<Long>>(emptyList()) }
    var dy by remember { mutableFloatStateOf(0f) }
    val heights = remember { mutableStateMapOf<Long, Int>() }
    val list = rememberLazyListState()
    val edge = with(LocalDensity.current) { 56.dp.toPx() }

    LaunchedEffect(zoneId, changed, reload) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { c.queue(zoneId) } }
            .onSuccess { if (it != view) { view = it; picks = null; inPlayed = false; options = null }; failed = null }
            .onFailure { if (view == null) failed = "Couldn't load queue: " + (com.musicd.mallard.client.Failure.said(it, "")) }
        if (held.isEmpty()) order = null
    }
    fun toast(text: String) = Toast.makeText(context, text, Toast.LENGTH_SHORT).show()
    // A change to the room: what the server says, the queue asked for again a moment after.
    fun act(done: String?, block: (ServerClient) -> Unit) {
        val c = client() ?: return
        scope.launch {
            val r = withContext(Dispatchers.IO) { runCatching { block(c) } }
            r.exceptionOrNull()?.let { toast(com.musicd.mallard.client.Failure.said(it, "Couldn't change the queue")) } ?: done?.let { toast(it) }
            delay(600); reload++
        }
    }
    val v = view
    val summary = failed ?: v?.summary ?: "Loading queue…"

    // Played tracks put in again (item 253): Play from here plays on from the first; the rest go after the playing one or at the end.
    fun again(id: String, ids: List<Long>) {
        val q = v ?: return
        picks = null; inPlayed = false
        if (ids.isEmpty()) return
        if (id == "again-from") act(null) { it.playFromHere(zoneId, ids.first()) }
        else act(QueueMenu.done(id, ids.size)) { it.queueAgain(zoneId, ids, if (id == "again-next") "next" else "end", q.count) }
    }

    // An upcoming track's own options (item 255): Play from here at once, Play next and Move to end as the ⋯'s, Remove asked first.
    fun live(id: String, i: Int, track: Long, title: String) {
        val q = v ?: return
        when (id) {
            "live-from" -> { view = q.playedFrom(i); act(null) { it.playFromHere(zoneId, track) } }   // "Now playing" moves at once
            "remove" -> ask = QueueView.askRemove(listOf(title)) to { act("Removed ${QueueView.what(listOf(title))}") { it.queueRemove(zoneId, listOf(track)) } }
            else -> act(QueueMenu.done(id, 1)) { it.queueMove(zoneId, listOf(track), place = if (id == "move-end") "end" else "next", count = q.count) }
        }
    }

    // The ⋯'s rows (QueueMenu), on the chosen tracks in the queue's order.
    fun menuRun(id: String) {
        val q = v ?: return
        val chosen = (if (inPlayed) q.played else q.items).map { it.id }.filter { picks?.contains(it) == true }
        when (id) {
            "select" -> { picks = emptyList(); inPlayed = false }
            "select-played" -> { picks = emptyList(); inPlayed = true; PlayedFold.open = true }
            "done" -> { picks = null; inPlayed = false }
            "select-all" -> picks = if (inPlayed) q.played.map { it.id } else q.items.drop(1).map { it.id }
            "again-next", "again-from", "again-end" -> again(id, chosen)
            "clear" -> ask = QueueMenu.ASK_CLEAR to { act(QueueMenu.done("clear", 0)) { it.queueClear(zoneId) } }
            "remove" -> if (chosen.isNotEmpty()) {
                val names = chosen.mapNotNull { c -> q.items.firstOrNull { it.id == c }?.title }
                ask = QueueView.askRemove(names) to { picks = null; act("Removed ${QueueView.what(names)}") { it.queueRemove(zoneId, chosen) } }
            }
            else -> if (chosen.isNotEmpty()) {
                picks = null
                act(QueueMenu.done(id, chosen.size)) { it.queueMove(zoneId, chosen, place = if (id == "move-end") "end" else "next", count = q.count, play = id == "play-now") }
            }
        }
    }

    // A grab pad held: the row, or (held on a chosen one) every chosen row gathered round it, in the queue's order.
    fun grab(id: Long) {
        val ids = view?.items?.map { it.id } ?: return
        val p = picks
        val block = if (p != null && id in p) ids.filter { it in p && it != ids.first() } else listOf(id)
        val rest = ids.filter { it !in block }
        val after = ids.drop(ids.indexOf(id) + 1).firstOrNull { it !in block }
        val at = if (after == null) rest.size else rest.indexOf(after)
        order = rest.take(at) + block + rest.drop(at); held = block; dy = 0f
    }
    // The block moved by [by] down the screen: past each neighbour once beyond its middle (Home Screen settings' drag), never above the playing row.
    fun drag(by: Float) {
        dy += by
        while (held.isNotEmpty()) {
            val o = order ?: return
            val first = o.indexOf(held.first()); val last = o.indexOf(held.last())
            val prevId = o.getOrNull(first - 1)?.takeIf { first - 1 > 0 }
            val nextId = o.getOrNull(last + 1)
            val prev = prevId?.let { heights[it] } ?: Int.MAX_VALUE
            val next = nextId?.let { heights[it] } ?: Int.MAX_VALUE
            val step = if (dy < -prev / 2f) -1 else if (dy > next / 2f) 1 else 0
            if (step == 0) return
            order = o.toMutableList().apply { if (step < 0) { removeAt(first - 1); add(last, prevId!!) } else { removeAt(last + 1); add(first, nextId!!) } }
            dy -= step * (if (step < 0) prev else next)
        }
    }
    // Let go: where it was, nothing; elsewhere, the block before the row now after it (or at the end).
    fun drop() {
        val o = order; val q = view; val h = held
        held = emptyList(); dy = 0f
        if (o == null || q == null || h.isEmpty() || o == q.items.map { it.id }) { order = null; return }
        picks = null; inPlayed = false
        act(null) { it.queueMove(zoneId, h, before = o.getOrNull(o.indexOf(h.last()) + 1), count = q.count) }
    }
    // Held near the top or the bottom of the list: it scrolls, and the block stays under the finger.
    LaunchedEffect(held.isNotEmpty()) {
        while (held.isNotEmpty()) {
            val info = list.layoutInfo
            val top = info.visibleItemsInfo.firstOrNull { it.key == held.first() }?.let { it.offset + dy }
            val bottom = info.visibleItemsInfo.firstOrNull { it.key == held.last() }?.let { it.offset + it.size + dy }
            val step = when { top != null && top < info.viewportStartOffset + edge -> -14f; bottom != null && bottom > info.viewportEndOffset - edge -> 14f; else -> 0f }
            if (step != 0f) { val used = list.scrollBy(step); if (used != 0f) { dy += used; drag(0f) } }
            delay(16)
        }
    }

    val rows = v?.let { q -> order?.mapNotNull { id -> q.items.firstOrNull { it.id == id } } ?: q.items }.orEmpty()
    LazyColumn(modifier.fillMaxWidth(), state = list) {
        item(key = "head") { QueueHead(if (v?.empty == true) "" else summary, picks?.size, (v?.items?.size ?: 0) - 1, ::menuRun, v?.played?.size ?: 0, inPlayed) }
        if (v == null) return@LazyColumn
        if (v.empty) {
            item(key = "empty") { Text("Queue is empty.", Modifier.parity("queue.empty").fillMaxWidth().padding(vertical = 30.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) }
            return@LazyColumn
        }
        if (v.played.isNotEmpty()) {
            item(key = "played") { PlayedToggle(v.played.size, PlayedFold.open) { PlayedFold.open = !PlayedFold.open } }
            if (PlayedFold.open || inPlayed) items(v.played, key = { "p" + it.id }) {
                val p = picks
                val chosen = inPlayed && p?.contains(it.id) == true
                val toggle = { picks = if (chosen) p.orEmpty() - it.id else p.orEmpty() + it.id }
                Box {
                    QueueRow(client, it.imageKey, it.title, it.subtitle, it.lengthSeconds?.let { s -> NowPlayingView.clock(s.toDouble()) }.orEmpty(),
                        if (p != null && inPlayed) Modifier.parity("queue.tick", Contract.label("queue.tick", 0, it.title)).clickable { toggle() } else null, chosen, it.trackNum, null,
                        Modifier.parity("queue.history-track", Contract.label("queue.history-track", 0, it.title))
                            .then(if (chosen) Modifier.background(paletteColor(Palette.ACCENT_SOFT), RoundedCornerShape(8.dp)) else Modifier).alpha(if (chosen) 1f else 0.72f)
                            .combinedClickable(onLongClick = { if (p == null) { picks = listOf(it.id); inPlayed = true } },
                                onClick = { when { p == null -> options = it.id; inPlayed -> toggle() } }))
                    QueueOptions(it.title, QueueMenu.ONE, options == it.id, onDismiss = { options = null }) { id -> again(id, listOf(it.id)) }
                }
            }
        }
        itemsIndexed(rows, key = { _, it -> it.id }) { i, it ->
            val up = it.id in held
            Column(Modifier.zIndex(if (up) 1f else 0f).graphicsLayer { translationY = if (up) dy else 0f }) {
                if (i == 0) Row(Modifier.parity("queue.divider").fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    HorizontalDivider(Modifier.weight(1f), color = MaterialTheme.colorScheme.outline)
                    Text("Now playing", fontSize = 12.sp, lineHeight = 17.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    HorizontalDivider(Modifier.weight(1f), color = MaterialTheme.colorScheme.outline)
                }
                val p = picks
                val sel = p != null && !inPlayed
                val chosen = sel && p?.contains(it.id) == true
                val shape = RoundedCornerShape(8.dp)
                val ground = when { up -> Modifier.shadow(10.dp, shape).background(paletteColor(Palette.BG_ELEV_2), shape); i == 0 -> Modifier.background(paletteColor(Palette.BG_ELEV_2)); chosen -> Modifier.background(paletteColor(Palette.ACCENT_SOFT), shape); else -> Modifier }
                val toggle = { picks = if (chosen) p.orEmpty() - it.id else p.orEmpty() + it.id }
                Box { QueueRow(client, it.imageKey, it.title, it.subtitle, it.lengthSeconds?.let { s -> NowPlayingView.clock(s.toDouble()) }.orEmpty(),
                    if (sel && i > 0) Modifier.parity("queue.tick", Contract.label("queue.tick", 0, it.title)).clickable { toggle() } else null, chosen, it.trackNum,
                    if (i > 0) Modifier.parity("queue.grip", Contract.label("queue.grip", 0, it.title)).pointerInput(it.id) {
                        try { detectDragGestures(onDragStart = { _ -> grab(it.id) }, onDragEnd = { drop() }, onDragCancel = { drop() }) { change, amount -> change.consume(); drag(amount.y) } }
                        finally { if (it.id in held) drop() }   // the row gone mid-drag: never left held
                    } else null,
                    Modifier.onSizeChanged { s -> heights[it.id] = s.height }.parity("queue.track", Contract.label("queue.track", 0, it.title)).then(ground).combinedClickable(
                        onLongClick = { if (p == null && i > 0) picks = listOf(it.id) },
                        onClick = {
                            when {
                                p != null -> if (sel && i > 0) toggle()
                                i > 0 -> options = it.id   // its own options (item 255)
                            }
                        }), now = i == 0, playing = playing, tickSpace = sel && i == 0)
                    if (i > 0) QueueOptions(it.title, QueueMenu.LIVE, options == it.id, onDismiss = { options = null }) { id -> live(id, i, it.id, it.title) }
                }
            }
        }
    }
    ask?.let { (message, yes) -> ConfirmDialog(message) { ok -> ask = null; if (ok) yes() } }
}
