package com.musicd.mallard

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.QobuzBack
import com.musicd.mallard.client.QobuzItem
import com.musicd.mallard.client.QobuzTokens
import com.musicd.mallard.client.QobuzWords
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.ServiceAlbum
import com.musicd.mallard.client.WallPrefs
import com.musicd.mallard.client.qobuzAlbum
import com.musicd.mallard.client.qobuzBrowse
import com.musicd.mallard.client.qobuzFavorite
import com.musicd.mallard.client.qobuzPlay
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/*
 * Qobuz (the web app's side-menu row while the server's Qobuz plugin is signed in; public/app.js initQobuzBrowse and
 * fetchQobuzAlbumDetail): the plugin's menus walked a level at a time — categories as rows, albums as tiles with the
 * account favourite's ＋ / ✓ — and an album's page: Play Now, Add to queue, ＋ Add to Qobuz / ✓ In Qobuz, its tracks
 * (a tap plays that one). Back steps back a level. An album found by Search opens straight here (QobuzOpen), and Back
 * from it goes back to the screen that opened it.
 */
internal object QobuzOpen {
    @Volatile var album: QobuzItem? = null
    fun take(): QobuzItem? = album.also { album = null }
}

@Composable
internal fun QobuzScreen(zoneId: String, client: () -> ServerClient?, nav: CollectionNav) {
    val scope = rememberCoroutineScope()
    val toast = rememberToast()
    val prefs = WallPrefs.parse(NativeShell.prefs)
    val path = remember { mutableStateListOf("" to "Browse Qobuz") }        // the levels walked: (item id, title)
    val items = remember { mutableStateListOf<QobuzItem>() }
    var total by remember { mutableStateOf(-1) }
    var notice by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    var album by remember { mutableStateOf(QobuzOpen.take()) }
    val alone = remember { album != null }   // an album another screen opened (QobuzOpen): Back goes back there (QobuzBack, item 150)
    val favs = remember { mutableStateMapOf<String, Boolean>() }
    val grid = rememberLazyGridState()
    suspend fun more() {
        val c = client() ?: return
        if (loading || (total >= 0 && items.size >= total)) return
        loading = true
        val at = path.last().first
        withContext(Dispatchers.IO) { runCatching { c.qobuzBrowse(at, items.size) } }.fold({ l ->
            if (path.last().first == at) { items.addAll(l.items); total = l.total; notice = l.notice ?: if (l.total == 0) "Nothing here." else null }
        }, { notice = "Couldn't load: " + Failure.said(it, "no answer"); total = items.size })
        loading = false
    }
    LaunchedEffect(path.size) { items.clear(); total = -1; notice = null; more() }
    LaunchedEffect(grid) { snapshotFlow { grid.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0 }.collect { last -> if (last >= items.size - 8) more() } }
    fun back() {
        when (QobuzBack.step(album != null, alone, path.size)) {
            QobuzBack.Step.CLOSE_ALBUM -> album = null
            QobuzBack.Step.UP_A_LEVEL -> path.removeAt(path.lastIndex)
            QobuzBack.Step.LEAVE -> nav.onBack()
        }
    }
    fun toggleFav(token: String, now: Boolean) {
        val c = client() ?: return
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { c.qobuzFavorite(token, !now) } }.fold({ on -> favs[token] = on; toast(QobuzWords.favourited(on)) }, { toast(Failure.said(it, QobuzWords.EXPIRED)) })
        }
    }
    val inner = CollectionNav(onBack = ::back, onNowPlaying = nav.onNowPlaying, onRoom = nav.onRoom, onNav = nav.onNav, onPage = nav.onPage)
    CollectionFrame(zoneId, client, inner) { zone ->
        val a = album
        if (a != null) { QobuzAlbumPage(a, zone, client, nav.onPage); return@CollectionFrame }
        LazyVerticalGrid(GridCells.Adaptive(140.dp), Modifier.fillMaxSize().padding(horizontal = 14.dp), state = grid, contentPadding = PaddingValues(top = 64.dp, bottom = 176.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                Column {
                    WallHead(path.last().second, prefs, null)
                    if (total < 0 && notice == null) ListNote("Loading…") else notice?.let { ListNote(it) }
                }
            }
            for (row in items) {
                if (row.node) item(span = { GridItemSpan(maxLineSpan) }) {
                    Column {
                        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { path.add(row.itemId to row.title) }.padding(vertical = 14.dp, horizontal = 4.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Text(row.title, Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, fontWeight = FontWeight.W600)
                            Text("›", color = paletteColor(Palette.TEXT_FAINT), fontSize = 20.sp)
                        }
                        HorizontalDivider(color = paletteColor(Palette.PANEL_HAIRLINE))
                    }
                } else item {
                    val on = favs[row.token] ?: false
                    ServiceAlbumTile(ServiceAlbum("qobuz", row.token, row.title, "", row.subtitle, null, on, row.imageKey), on, prefs,
                        onFav = { if (row.canFavorite) toggleFav(row.token, on) }, onOpen = { row.albumOffset?.let { nav.onPage("album-over", it.toString()) } ?: run { album = row } }, client = client)
                }
            }
        }
    }
}

/**
 * An album's page in Qobuz: the album page, as any plugin's album (AppAlbumPage; bug-list item 26, owner: "do all 3"),
 * its tracks read from /api/qobuz/album and every button this album's or a track's token with its kind
 * ([QobuzTokens]); in Qobuz or not as every streaming album page has it (items 29-30: the heart's ⊕ while the account
 * hasn't it, ⋯ Add to / Remove from Qobuz library; ServiceLibraryRef.qobuz names it by its token). One the library has
 * opens the library's own page instead (the tile's onOpen, by the server's album_offset).
 */
@Composable
private fun QobuzAlbumPage(a: QobuzItem, zone: String, client: () -> ServerClient?, onPage: (String, String?) -> Unit) {
    val scope = rememberCoroutineScope()
    val toast = rememberToast()
    val room = followRoom(zone, client)
    fun play(tok: String?, @Suppress("UNUSED_PARAMETER") said: String?) {
        val c = client() ?: return
        val (kind, token) = QobuzTokens.split(tok ?: return)
        if (zone.isEmpty()) { toast("Pick a zone first"); return }
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { c.qobuzPlay(token, zone, kind) } }.fold({ toast(QobuzWords.played(kind, room.zoneName ?: zone)) }, { toast(Failure.said(it, QobuzWords.EXPIRED)) })
        }
    }
    AppAlbumPage(a.asAlbumRow(), zone, client, onAct = ::play, onMore = {}, load = { c -> c.qobuzAlbum(a.token).asMenu(a.title) },
        libraryRef = com.musicd.mallard.client.ServiceLibraryRef.qobuz(a.token, a.title, a.artist), onPage = onPage)
}
