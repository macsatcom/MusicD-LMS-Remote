package com.musicd.mallard

import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.LibraryClient
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.Pick
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.WallPrefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Smart Picks, natively (docs/specs/screens.json, picks; the page's
 * showSmartPicks and smartPickCard, style.css .pick-card-full): the heading
 * and the bar's Back, then each pick as a card: its cover beside the artist,
 * the album and why it was chosen, and under them what can be done with it:
 * Open where the library has it, ＋ Add to your streaming favourites where it
 * doesn't (✓ Added once done, until it is imported), and Not for me, which
 * keeps the artist out for good; the banner while there are none; the mini
 * player and the row along the foot.
 */
@Composable
internal fun PicksScreen(prefs: WallPrefs, zoneId: String, client: () -> ServerClient?, onBack: () -> Unit, onAlbum: (Long, String) -> Unit,
                         onNowPlaying: (String) -> Unit, onRoom: (String) -> Unit, onNav: (String) -> Unit, onPage: (String, String?) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var zone by remember { mutableStateOf(zoneId) }
    val room = followRoom(zone, client)
    var picks by remember { mutableStateOf<List<Pick>>(HomeKept.picks.toList()) }   // today's, as Home holds them: no blank first frame (item 56)
    var banner by remember { mutableStateOf<Pair<String, Boolean>?>(null) }
    var loaded by remember { mutableStateOf(false) }
    var later by remember { mutableStateOf(false) }   // Listen Later's plugin is in LMS: every card offers it (item 34)
    fun toast(text: String) = Toast.makeText(context, text, Toast.LENGTH_SHORT).show()
    // Tune (SmartTuneSheet.kt): the whole of it from the head, a pick's own from its card (the page's smart-picks-tune.js).
    var tuneAll by remember { mutableStateOf(false) }
    var tunePick by remember { mutableStateOf<Pick?>(null) }
    var whyOpen by remember { mutableStateOf(false) }
    if (tuneAll) TuneSheet(client) { tuneAll = false }
    if (whyOpen) WhySheet(client) { whyOpen = false }
    tunePick?.let { p -> PickTuneSheet(p, client, onClose = { tunePick = null }, onAll = { tunePick = null; tuneAll = true }) }
    BackHandler(onBack = onBack)
    // Failed, asked again when the server answers again or in a while (item 157).
    var asks by remember { mutableStateOf(0) }
    var failed by remember { mutableStateOf(false) }
    AskAgain(failed) { asks++ }
    LaunchedEffect(asks) {
        val c = client() ?: return@LaunchedEffect
        val r = withContext(Dispatchers.IO) { runCatching { LibraryClient { c.getJson(it) }.smartPicks() } }
        failed = r.exceptionOrNull()?.let { com.musicd.mallard.client.Failure.worthAgain(it) } == true
        r.onSuccess { sp ->
            if (sp.picks != picks) picks = sp.picks; later = sp.later
            // The page's words: the server's own reason when it has one, else that it didn't answer; building, or none yet.
            banner = when {
                sp.error != null -> "Couldn't load Smart Picks — " + sp.error to true
                sp.picks.isEmpty() -> (if (sp.serviceReady) "Building today's picks — this takes a minute the first time. Come back shortly." else "No picks today yet — come back shortly.") to false
                else -> null
            }
        }.onFailure { e -> banner = ("Couldn't load Smart Picks — " + (e.message?.takeIf { !it.startsWith("HTTP") } ?: "the extension didn't answer. Try again.")) to true }
        loaded = true
    }
    // Never this artist again: the card goes, as the page's does.
    fun block(p: Pick) {
        val c = client() ?: return
        scope.launch {
            val r = withContext(Dispatchers.IO) { runCatching { c.blockSmartPick(p.artist) } }
            r.onSuccess { picks = picks.filter { it !== p }; toast("Won't suggest " + p.artist + " again") }.onFailure { toast(com.musicd.mallard.client.Failure.said(it, "Couldn't save that")) }
        }
    }
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = WALL_PADDING) {
            // The heading, with the page's 14 under it (its list's), then the cards 14 apart.
            item { WallHead("Smart Picks", prefs.copy(layout = "list"), if (loaded) banner else null) }
            // Why these picks and Tune, side by side at the head of the list (the page's .pick-tools).
            if (picks.isNotEmpty()) item {
                val pill = RoundedCornerShape(999.dp)
                Row(Modifier.padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for ((words, tap) in listOf<Pair<String, () -> Unit>>("Why these picks" to { whyOpen = true }, "Tune" to { tuneAll = true })) {
                        Box(Modifier.height(36.dp).clip(pill).background(MaterialTheme.colorScheme.background)
                            .border(1.dp, MaterialTheme.colorScheme.outline, pill).clickable(onClick = tap).padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                            Text(words, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600)
                        }
                    }
                }
            }
            items(picks.size, key = { picks[it].artist + "|" + picks[it].album }) { i ->
                PickCardFull(picks[i], zone, client, onOpen = { offset -> onAlbum(offset, zone) }, onService = { openPickAlbum(scope, client, picks[i], { onAlbum(it, zone) }, onPage, ::toast) }, onBlock = { block(picks[i]) }, onTune = { tunePick = picks[i] }, onSaid = ::toast, later = later)
            }
        }
        WallBack(onBack)
        BottomDock(Modifier.align(Alignment.BottomCenter), mini = { MiniPlayer(zone, room, client, onOpen = { onNowPlaying(zone) }, onRoom = { id -> zone = id; onRoom(id) }, onPage = onPage) }) {
            TouchNav("", onTap = onNav)
        }
    }
}

/** One pick as a card (style.css .pick-card-full): the cover 96 beside the words, the two buttons under them. */
/**
 * A pick the library hasn't opens its own album page (bug-list item 29; the page's smart-pick-album.js): found again in
 * the catalogue and shown as Mallard's Qobuz album page (QobuzOpen), where ⊕ adds it; one the library has by its names
 * after all opens the library's page ([onOffset]).
 */
internal fun openPickAlbum(scope: kotlinx.coroutines.CoroutineScope, client: () -> ServerClient?, p: Pick, onOffset: (Long) -> Unit, onPage: (String, String?) -> Unit, onSaid: (String) -> Unit) =
    openCatalogueAlbum(scope, client, p.artist, p.album, onOffset, onPage, p.service, onSaid)

/**
 * [album] by [artist] found again on [service] (Qobuz unless named) and opened as its album page (a pick's; Now playing's
 * streamed album): Qobuz's catalogue album page, or a plugin's album page for one found on TIDAL… (item 31).
 */
internal fun openCatalogueAlbum(scope: kotlinx.coroutines.CoroutineScope, client: () -> ServerClient?, artist: String, album: String, onOffset: (Long) -> Unit, onPage: (String, String?) -> Unit, service: String? = null, onSaid: (String) -> Unit) {
    val c = client() ?: return
    scope.launch {
        val r = withContext(Dispatchers.IO) { runCatching { c.smartPickAlbum(artist, album, service) } }
        r.onSuccess { pg ->
            val app = pg.app; val a = pg.qobuz
            if (app?.go != null) { AppAlbumOpen.row = app; onPage("app-page", app.title + "\n" + app.go) }
            else if (a != null) a.albumOffset?.let(onOffset) ?: run { QobuzOpen.album = a; onPage("qobuz", null) }
        }
            .onFailure { onSaid(com.musicd.mallard.client.Failure.said(it, "Couldn't open that album")) }
    }
}

@Composable
private fun PickCardFull(p: Pick, zone: String, client: () -> ServerClient?, onOpen: (Long) -> Unit, onService: () -> Unit, onBlock: () -> Unit, onTune: () -> Unit, onSaid: (String) -> Unit, later: Boolean = false) {
    val scope = rememberCoroutineScope()
    // The pick's cover: the library's own where it has it, else the service's picture.
    val cover = if (p.imageKey != null) rememberTileCover(p.imageKey, 400, client) else rememberImage(p.image, client)
    // Added: a one-way action; the button latches to ✓ Added rather than toggling back (the page's addSmartPick).
    var adding by remember(p) { mutableStateOf(0) }   // 0: ＋ Add, 1: on its way, 2: ✓ Added
    val card = RoundedCornerShape(12.dp)
    val faint = paletteColor(Palette.TEXT_FAINT)
    Column(Modifier.fillMaxWidth().padding(bottom = 14.dp).clip(card).background(MaterialTheme.colorScheme.surfaceVariant).border(1.dp, MaterialTheme.colorScheme.outline, card).padding(12.dp)) {
        // The cover and the words open the album (bug-list item 29): the library's page, else the catalogue's.
        Row(Modifier.fillMaxWidth().clickable { p.offset?.let(onOpen) ?: onService() }) {
            Box(Modifier.parity("picks.pick-art").size(96.dp).clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant).border(1.dp, Color.White.copy(alpha = 0.06f), RoundedCornerShape(12.dp))) {
                cover?.let { Image(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
                TileSource(p.source, Modifier.parity("picks.pick-source").align(Alignment.TopEnd))
            }
            Column(Modifier.weight(1f).padding(start = 14.dp)) {
                Text(p.artist, Modifier.parity("picks.pick-artist"), color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, lineHeight = 21.sp, fontWeight = FontWeight.W600)
                Text(p.album, Modifier.parity("picks.pick-album"), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp)
                // the smaller art: where it's from in words too (the page's .pick-source)
                com.musicd.mallard.client.Sources.words(p.source)?.let { Text(it, Modifier.parity("picks.pick-from").padding(top = 2.dp), color = MaterialTheme.colorScheme.secondary, fontSize = 12.sp, lineHeight = 17.sp) }
                p.reason?.takeIf { it.isNotEmpty() }?.let { Text(it, Modifier.parity("picks.pick-reason").padding(top = 4.dp), color = faint, fontSize = 12.sp, lineHeight = 17.sp) }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val pill = RoundedCornerShape(999.dp)
            val offset = p.offset
            if (offset != null) {
                // The library has it: an ordinary open, in brass (the page's .pick-play).
                Box(Modifier.parity("picks.open", Contract.label("picks.open")).weight(1f).height(36.dp).clip(pill).background(MaterialTheme.colorScheme.primary).clickable { onOpen(offset) }, contentAlignment = Alignment.Center) {
                    Text(Contract.label("picks.open"), color = MaterialTheme.colorScheme.onPrimary, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600, letterSpacing = 0.01.em)
                }
            } else {
                // Not in the library: played straight from the streaming service, found again by search at the tap
                // (LMS's Qobuz plugin hands out no lasting album ids). Nothing is added to play it.
                Box(Modifier.parity("picks.play").weight(1f).height(36.dp).clip(pill).background(MaterialTheme.colorScheme.primary).clickable {
                    val c = client() ?: return@clickable
                    if (zone.isEmpty()) { onSaid("Pick a player first"); return@clickable }
                    scope.launch {
                        val r = withContext(Dispatchers.IO) { runCatching { c.playSmartPick(p, zone, "play_now") } }
                        r.exceptionOrNull()?.let { onSaid(it.message ?: "Couldn't play that album") }
                    }
                }, contentAlignment = Alignment.Center) {
                    Text("Play", color = MaterialTheme.colorScheme.onPrimary, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600, letterSpacing = 0.01.em)
                }
            if (p.added || adding == 2) {
                // In your streaming favourites, not imported yet: nothing to press.
                Box(Modifier.parity("picks.added", Contract.label("picks.added")).weight(1f).height(36.dp).alpha(0.6f).clip(pill).background(MaterialTheme.colorScheme.background)
                    .border(1.dp, MaterialTheme.colorScheme.outline, pill).clickable(enabled = false) {}, contentAlignment = Alignment.Center) {
                    Text(Contract.label("picks.added"), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600)
                }
            } else {
                Box(Modifier.parity("picks.add", Contract.label("picks.add", adding)).weight(1f).height(36.dp).alpha(if (adding == 1) 0.6f else 1f).clip(pill).background(MaterialTheme.colorScheme.background)
                    .border(1.dp, MaterialTheme.colorScheme.primary, pill)
                    .clickable(enabled = adding == 0) {
                        val c = client() ?: return@clickable
                        adding = 1
                        scope.launch {
                            // Kept: into its service's library (Qobuz's favourites, TIDAL's), so a later scan brings it in.
                            val r = withContext(Dispatchers.IO) { runCatching { c.addSmartPick(p) } }
                            val ok = r.getOrNull()?.optBoolean("ok", false) == true
                            if (ok) { adding = 2; onSaid(r.getOrNull()?.optString("said")?.ifEmpty { null } ?: "Added") }
                            else { adding = 0; onSaid(r.exceptionOrNull()?.message ?: r.getOrNull()?.optString("error")?.ifEmpty { null } ?: "Couldn't add that album") }
                        }
                    }, contentAlignment = Alignment.Center) {
                    Text(Contract.label("picks.add", adding), color = MaterialTheme.colorScheme.secondary, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600)
                }
            }
            }
            // Tune: where this pick came from (the page's .pick-tune).
            Box(Modifier.weight(1f).height(36.dp).clip(pill).background(MaterialTheme.colorScheme.background)
                .border(1.dp, MaterialTheme.colorScheme.outline, pill).clickable(onClick = onTune), contentAlignment = Alignment.Center) {
                Text("Tune", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600)
            }
        }
        // Not for me, the width of the card under the rest (as the page's, which wraps it to a line of its own), with
        // Listen Later beside it while its plugin is in LMS: any pick, in the library or not (bug-list item 34).
        val pill = RoundedCornerShape(999.dp)
        Row(Modifier.padding(top = 8.dp).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PickQueue(p, zone, client, onSaid, Modifier.weight(1f))   // every card (item 117), as the page's
            if (later) PickLater(p, client, onSaid, Modifier.weight(1f))
            Box(Modifier.parity("picks.block", Contract.label("picks.block")).weight(1f).height(36.dp).clip(pill).background(MaterialTheme.colorScheme.background)
                .border(1.dp, MaterialTheme.colorScheme.outline, pill).clickable(onClick = onBlock), contentAlignment = Alignment.Center) {
                Text(Contract.label("picks.block"), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600)
            }
        }
    }
}

/** Queue on every pick's card (item 117; the page's .pick-queue): a pick the library has as its album, else from its service. */
@Composable
private fun PickQueue(p: Pick, zone: String, client: () -> ServerClient?, onSaid: (String) -> Unit, modifier: Modifier) {
    val scope = rememberCoroutineScope()
    val pill = RoundedCornerShape(999.dp)
    Box(modifier.height(36.dp).clip(pill).background(MaterialTheme.colorScheme.background)
        .border(1.dp, MaterialTheme.colorScheme.outline, pill).clickable {
            val c = client() ?: return@clickable
            if (zone.isEmpty()) { onSaid("Pick a player first"); return@clickable }
            scope.launch {
                val r = withContext(Dispatchers.IO) { runCatching { p.offset?.let { c.playAlbum(it, zone, "queue") } ?: c.playSmartPick(p, zone, "queue") } }
                r.onSuccess { onSaid("Queued") }.onFailure { onSaid(com.musicd.mallard.client.Failure.said(it, "Couldn't queue that album")) }
            }
        }, contentAlignment = Alignment.Center) {
        Text("Queue", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600)
    }
}

/** ＋ Listen Later on a pick's card (the page's .pick-later): it latches to ✓ once the plugin has it. */
@Composable
private fun PickLater(p: Pick, client: () -> ServerClient?, onSaid: (String) -> Unit, modifier: Modifier) {
    val scope = rememberCoroutineScope()
    var state by remember(p) { mutableStateOf(0) }   // 0: ＋ Listen Later, 1: on its way, 2: ✓ Listen Later
    val pill = RoundedCornerShape(999.dp)
    Box(modifier.height(36.dp).alpha(if (state == 0) 1f else 0.6f).clip(pill).background(MaterialTheme.colorScheme.background)
        .border(1.dp, MaterialTheme.colorScheme.outline, pill).clickable(enabled = state == 0) {
            val c = client() ?: return@clickable
            state = 1
            scope.launch {
                val r = withContext(Dispatchers.IO) { runCatching { c.laterSmartPick(p) } }
                r.onSuccess { state = 2; onSaid(it.optString("said").ifEmpty { "Added to Listen Later" }) }
                    .onFailure { state = 0; onSaid(com.musicd.mallard.client.Failure.said(it, "Listen Later couldn't save it")) }
            }
        }, contentAlignment = Alignment.Center) {
        Text(if (state == 2) "✓ Listen Later" else "＋ Listen Later", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600)
    }
}
