package com.musicd.mallard

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Artist
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.LibraryView
import com.musicd.mallard.client.NavItem
import com.musicd.mallard.client.NavList
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.TagPage
import com.musicd.mallard.client.TagTrack
import com.musicd.mallard.client.Tags
import com.musicd.mallard.client.WallPrefs
import com.musicd.mallard.client.playTag
import com.musicd.mallard.client.tagPage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/*
 * A tag's own page (owner, 3 Dec, bug-list item 156: tags on artists and tracks as well as albums, Roon's way; the page's
 * public/tag-page.js). The Tags screen's row opens it: the tag's name, then Albums | Artists | Tracks (only the kinds it
 * is on, core Tags.tabs). Albums are the wall's tiles, Open in the Library shows them all there; artists are round
 * pictures opening their page; tracks are rows with their cover, a tap plays the tag's tracks from that one, Play all and
 * Add all to queue above them (POST /api/tags/play). One read, GET /api/tags/page.
 */

/** Each tag's page as last shown: it comes back as it was, then is read again (item 56). */
private object TagPageKept {
    val pages = HashMap<String, TagPage>()
    val tabs = HashMap<String, String>()
}

@Composable
internal fun TagPageScreen(name: String, zoneId: String, client: () -> ServerClient?, nav: CollectionNav, onAlbum: (Long, String, NavList) -> Unit,
                           onArtist: (String) -> Unit, onLibrary: (LibraryView) -> Unit) {
    val prefs = WallPrefs.parse(NativeShell.prefs)
    val (cols, coverPx) = wallColumns(prefs)
    val scope = rememberCoroutineScope()
    val toast = rememberToast()
    var page by remember(name) { mutableStateOf(TagPageKept.pages[name]) }
    var failed by remember(name) { mutableStateOf<String?>(null) }
    var tab by remember(name) { mutableStateOf(TagPageKept.tabs[name]) }
    LaunchedEffect(name) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { c.tagPage(name) } }
            .fold({ if (it != page) page = it; TagPageKept.pages[name] = it; failed = null }, { failed = "Couldn't read the tag: " + Failure.said(it, "no answer") })
    }
    val tabs = Tags.tabs(page)
    val on = tabs.firstOrNull { it.id == tab }?.id ?: tabs.firstOrNull()?.id
    fun play(zone: String, from: Int, kind: String) {
        val c = client() ?: return
        if (zone.isEmpty()) { toast("Pick a zone first"); return }
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { c.playTag(name, from, kind, zone) } }.fold({ j ->
                if (kind == "queue") toast("Added " + Tags.tracks(j.optInt("played")) + " to the queue")
            }, { toast(Failure.said(it, "Couldn't reach the server")) })
        }
    }
    CollectionFrame(zoneId, client, nav) { zone ->
        val p = page
        val head: @Composable () -> Unit = {
            Column {
                WallHead(name, prefs, (failed ?: if (p != null && tabs.isEmpty()) Tags.NOTHING else null)?.let { it to (failed != null) })
                if (tabs.isNotEmpty()) Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (t in tabs) ActPill(t.label + "  " + String.format(java.util.Locale.UK, "%,d", t.count), t.id == on) { tab = t.id; TagPageKept.tabs[name] = t.id }
                }
                if (p != null) when (on) {
                    "albums" -> Row(Modifier.padding(top = 10.dp, bottom = 14.dp)) {
                        ActPill(if (p.albumCount > p.albums.size) "All " + Tags.albums(p.albumCount) + " in the Library" else "Open in the Library", false) { onLibrary(Tags.view(name)) }
                    }
                    "tracks" -> Row(Modifier.padding(top = 10.dp, bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ActPill("Play all", true) { play(zone, 0, "play_now") }
                        ActPill("Add all to queue", false) { play(zone, 0, "queue") }
                    }
                    else -> Box(Modifier.padding(bottom = 14.dp))
                }
            }
        }
        when (on) {
            "artists" -> LazyVerticalGrid(GridCells.Fixed(cols), Modifier.fillMaxSize(), state = rememberLazyGridState(), contentPadding = WALL_PADDING,
                horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                item(span = { GridItemSpan(maxLineSpan) }) { head() }
                val list = p?.artists.orEmpty()
                items(list.size, key = { "a" + it + list[it].name }) { i ->
                    val a = list[i]
                    ArtistTile(Modifier.clickable { onArtist(a.name) }, Artist(a.name, a.albumCount, a.imageKey), prefs, client)
                }
            }
            "tracks" -> LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), contentPadding = androidx.compose.foundation.layout.PaddingValues(top = 78.dp, bottom = 164.dp)) {
                item { head() }
                itemsIndexed(p?.tracks.orEmpty(), key = { i, t -> "t$i:${t.offset}:${t.index}" }) { i, t -> TagTrackLine(t, client) { play(zone, i, "play_now") } }
                if ((p?.missing ?: 0) > 0) item { Text(Tags.missing(p!!.missing), Modifier.padding(vertical = 14.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp) }
            }
            else -> {
                val shown = p?.albums.orEmpty()
                AlbumGrid(listOf(GridBlock(null, shown)), prefs, cols, coverPx, client, p != null, emptySet(), rememberLazyGridState(), rememberLazyListState(),
                    onOpen = { i -> onAlbum(shown[i].offset, zone, NavList(shown.map { NavItem(it.offset, it.title) }, i)) }, onLongPress = {}) { head() }
            }
        }
    }
}

/** A tagged track: its cover, its title, its artist · album, its length; a tap plays from it. */
@Composable
private fun TagTrackLine(t: TagTrack, client: () -> ServerClient?, onTap: () -> Unit) {
    Column {
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).clickable(onClick = onTap).padding(vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            val px = with(LocalDensity.current) { 44.dp.roundToPx() }.coerceAtLeast(64)
            Box(Modifier.size(44.dp).clip(RoundedCornerShape(6.dp)).background(paletteColor(Palette.BG_ELEV_2))) {
                rememberTileCover(t.imageKey, px, client)?.let { Image(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(t.title, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val line = listOf(t.artist, t.album).filter { it.isNotEmpty() }.joinToString(" · ")
                if (line.isNotEmpty()) Text(line, color = paletteColor(Palette.TEXT_DIM), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Tags.clock(t.length).takeIf { it.isNotEmpty() }?.let { Text(it, color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp) }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
    }
}
