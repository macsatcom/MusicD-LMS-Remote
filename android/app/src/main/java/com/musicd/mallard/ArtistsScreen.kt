package com.musicd.mallard

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Artist
import com.musicd.mallard.client.ArtistAct
import com.musicd.mallard.client.ArtistPager
import com.musicd.mallard.client.ArtistsWall
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.ArtistPage
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.WallPrefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * The Artists wall (item 161; the page's artists-wall.js): the bottom row's Artists, between Library and the Shelf. The heading with how many, the bar's Back; Sort at the top right (A to Z, most albums, at random;
 * kept); every act an album of the library's is credited to, as a round picture (their own once the server has found
 * one, else their first album's cover) with their name and how many albums, in the album wall's own columns and sizes
 * (Settings → UI Settings). Read a page at a time as the grid nears its end; the row's Search finds an artist by part
 * of the name (the server's find, so the whole library). A tap opens the artist's page ([onArtist]). Item 163: Z–A and
 * least albums too; the ⋯ beside Sort (Tags… for every artist shown, Select artists) and a long press chooses artists
 * (ArtistsSelect.kt: Tags… for the ones chosen).
 */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
internal fun ArtistsScreen(prefs: WallPrefs, zoneId: String, client: () -> ServerClient?, onBack: () -> Unit, onArtist: (String) -> Unit,
                           onNowPlaying: (String) -> Unit, onRoom: (String) -> Unit, onNav: (String) -> Unit, onPage: (String, String?) -> Unit) {
    val context = LocalContext.current
    val saved = remember { context.getSharedPreferences("artists", Context.MODE_PRIVATE) }
    var zone by remember { mutableStateOf(zoneId) }
    val room = followRoom(zone, client)
    val (cols, _) = wallColumns(prefs)
    var sort by remember { mutableStateOf(saved.getString("sort", "az") ?: "az") }
    val seed = remember { (System.currentTimeMillis() % 100_000).toInt() + 1 }
    var finding by remember { mutableStateOf(false) }
    var find by remember { mutableStateOf("") }
    var artists by remember { mutableStateOf<List<Artist>>(emptyList()) }
    var total by remember { mutableStateOf<Int?>(null) }
    var answered by remember { mutableStateOf(false) }   // this order or find has said how many (the kept count is the last one's)
    var failed by remember { mutableStateOf<String?>(null) }
    val grid = rememberLazyGridState()
    var selecting by remember { mutableStateOf(false) }
    var chosen by remember { mutableStateOf<Set<String>>(emptySet()) }
    val scope = rememberCoroutineScope()
    fun endSelect() { selecting = false; chosen = emptySet() }
    fun toggle(name: String) { chosen = if (name in chosen) chosen - name else chosen + name }
    BackHandler { if (selecting) endSelect() else if (finding) { finding = false; find = "" } else onBack() }
    // The next page, when the grid nears its end (and the first at once).
    val near by remember { derivedStateOf { (grid.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0) >= artists.size - cols * 3 } }
    // Failed, asked again when the server answers again or in a while.
    var asks by remember { mutableStateOf(0) }
    AskAgain(failed != null) { asks++ }
    // ONE effect per order or find (item 169): it starts the wall again from its top, then reads a page whenever the grid
    // nears its end. Two effects keyed on the order used to race: clearing the wall cancelled the new order's first ask
    // and nothing let it go, so every other Sort tap showed nothing (core ArtistPager holds the rule).
    val pager = remember { ArtistPager() }
    LaunchedEffect(sort, find) {
        pager.restart(); artists = emptyList(); answered = false; total = pager.shown; failed = null   // the count kept: the ⋯ stays, Sort stays put
        grid.scrollToItem(0)
        snapshotFlow { Triple(near, asks, artists.size) }.collect { (n, _, _) ->
            val ask = pager.next(n) ?: return@collect
            try {
                val c = client() ?: return@collect
                val got = withContext(Dispatchers.IO) { runCatching { ArtistPage.parse(c.getJson(ArtistsWall.path(sort, ask.offset, find, seed))) } }
                got.onSuccess { p -> if (pager.got(ask, p.artists.size, p.total)) { artists = artists + p.artists; total = pager.shown; answered = true; failed = null } }
                    .onFailure { failed = "Couldn't load artists: " + com.musicd.mallard.client.Failure.said(it, "no answer") }
            } finally { pager.done(ask) }
        }
    }

    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        LazyVerticalGrid(GridCells.Fixed(cols), Modifier.fillMaxSize(), state = grid, contentPadding = WALL_PADDING,
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                if (finding) Box(Modifier.height(2.dp))
                else WallHead(ArtistsWall.heading(total), prefs, failed?.let { it to true })
            }
            items(artists.size, key = { "a" + it + artists[it].name }) { i ->
                val a = artists[i]
                ArtistTile(Modifier.parity("artists.artist", Contract.label("artists.artist", 0, a.name)).combinedClickable(
                    onLongClick = { if (!selecting) selecting = true; toggle(a.name) },
                    onClick = { if (selecting) toggle(a.name) else onArtist(ArtistAct.of(a.name, a.artistId)) }), a, prefs, client, selected = a.name in chosen)
            }
            if (find.isNotBlank() && answered && total == 0) item("none", span = { GridItemSpan(maxLineSpan) }) {
                Text(ArtistsWall.none(find), Modifier.parity("artists.none").fillMaxWidth().padding(vertical = 24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontSize = 14.sp, lineHeight = 20.sp, textAlign = TextAlign.Center)
            }
        }
        WallBack(onBack)
        if (finding) ArtistFind(find, onFind = { find = it }, onClear = { if (find.isNotEmpty()) find = "" else finding = false })
        else if (chosen.isNotEmpty()) ArtistSelectMenu(chosen.size, { what ->
            when (what) {
                "tags" -> TagsAsk.artists(chosen.toList(), ArtistsWall.forChosen(chosen.size))
                "all" -> chosen = chosen + artists.map { it.name }
                else -> endSelect()
            }
        }, Modifier.align(Alignment.TopEnd).padding(end = 14.dp, top = 12.dp))
        else Row(Modifier.align(Alignment.TopEnd), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            ArtistsSort(sort) { sort = ArtistsWall.nextSort(sort); saved.edit().putString("sort", sort).apply() }
            val page = ArtistsWall.page(total, selecting)
            PageMenuButton(page, { id ->
                if (id == "artistsSelect") selecting = true
                else if (id == "artistsTags") client()?.let { c ->
                    val f = find
                    scope.launch {
                        withContext(Dispatchers.IO) { runCatching { allArtists(c, f) } }
                            .onSuccess { names -> TagsAsk.artists(names, ArtistsWall.forAll(names.size, f.isNotBlank())) }
                            .onFailure { setupToast(context, "Couldn't read the artists: " + com.musicd.mallard.client.Failure.said(it, "no answer")) }
                    }
                }
            }, Modifier.padding(top = 12.dp, end = 14.dp))
        }
        BottomDock(Modifier.align(Alignment.BottomCenter), mini = { MiniPlayer(zone, room, client, onOpen = { onNowPlaying(zone) }, onRoom = { id -> zone = id; onRoom(id) }, onPage = onPage) }) {
            if (selecting && chosen.isEmpty()) SelectBar(onCancel = ::endSelect, hint = ArtistsWall.selected(0))
            else TouchNav("artists", onTap = { what -> if (what == "search") finding = true else onNav(what) })
        }
    }
}

/** An act's tile: their picture in a circle (their own, else their first album's cover), their name, how many albums. */
@Composable
internal fun ArtistTile(modifier: Modifier, a: Artist, prefs: WallPrefs, client: () -> ServerClient?, selected: Boolean = false) {
    val title = (12 * prefs.text).sp; val titleLine = (15 * prefs.text).sp
    val sub = (10.5 * prefs.text).sp; val subLine = (13.65 * prefs.text).sp
    Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.fillMaxWidth().aspectRatio(1f)) {
            Box(Modifier.parity("artists.artist-art").fillMaxSize().clip(CircleShape).background(paletteColor(Palette.BG_ELEV_2))
                .then(if (selected) Modifier.border(2.5.dp, Color.White.copy(alpha = 0.35f), CircleShape) else Modifier)) {
                val art = rememberTileCover(ArtistsWall.art(a), 300, client)
                if (art != null) Image(art, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                else Text(a.name.take(1).uppercase(), Modifier.align(Alignment.Center), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 28.sp, fontWeight = FontWeight.W600)
            }
            // Chosen (item 163): the tick in a white disc, inside the circle's top right (the page's .is-selected ::after).
            if (selected) Box(Modifier.parity("artists.artist-picked").align(Alignment.TopEnd).padding(top = 8.dp, end = 8.dp).size(22.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.75f)),
                contentAlignment = Alignment.Center) {
                Text("✓", color = Color.Black, fontSize = 13.sp, fontWeight = FontWeight.Bold, lineHeight = 13.sp)
            }
        }
        Text(a.name, Modifier.parity("artists.artist-name").padding(top = 10.dp).lineBox(title, titleLine), color = MaterialTheme.colorScheme.onSurface,
            fontSize = title, lineHeight = titleLine, fontWeight = FontWeight.W600, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
        Text(ArtistsWall.subtitle(a), Modifier.parity("artists.artist-subtitle").padding(top = 1.dp).lineBox(sub, subLine), color = MaterialTheme.colorScheme.onSurfaceVariant,
            fontSize = sub, lineHeight = subLine, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
    }
}

/** Sort, top right beside the ⋯: the brass pill with the order it is in; a tap goes to the next (.artists-sort-btn). */
@Composable
private fun ArtistsSort(sort: String, onTap: () -> Unit) {
    Box(Modifier.parity("artists.sort", Contract.label("artists.sort", ArtistsWall.SORTS.indexOf(sort).coerceAtLeast(0))).padding(top = 12.dp)
        .height(40.dp).defaultMinSize(minWidth = 44.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary).clickable(onClick = onTap).padding(horizontal = 14.dp),
        contentAlignment = Alignment.Center) {
        Text(ArtistsWall.sortWord(sort), color = MaterialTheme.colorScheme.onPrimary, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W700, letterSpacing = 0.02.em)
    }
}

/** Finding an artist: the field in the bar beside Back, its glass and its ✕ (the first tap clears the words, the next closes it). */
@Composable
private fun BoxScope.ArtistFind(find: String, onFind: (String) -> Unit, onClear: () -> Unit) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    Row(Modifier.align(Alignment.TopStart).padding(start = 64.dp, top = 12.dp, end = 14.dp).fillMaxWidth().height(40.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant)
        .border(1.dp, MaterialTheme.colorScheme.outline, CircleShape).padding(start = 12.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        BasicTextField(find, onFind, Modifier.parity("artists.find-field", Contract.label("artists.find-field")).weight(1f).focusRequester(focus), singleLine = true,
            textStyle = TextStyle(color = MaterialTheme.colorScheme.onSurface, fontSize = 16.sp, lineHeight = 19.sp), cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), decorationBox = { field ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(painterResource(R.drawable.tn_search), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
                    Box(Modifier.weight(1f)) {
                        if (find.isEmpty()) Text("Find an artist…", color = paletteColor(Palette.TEXT_FAINT), fontSize = 16.sp, lineHeight = 19.sp, maxLines = 1)
                        field()
                    }
                }
            })
        Box(Modifier.parity("artists.find-clear", Contract.label("artists.find-clear")).size(32.dp).clip(CircleShape).clickable(onClick = onClear), contentAlignment = Alignment.Center) {
            Icon(painterResource(R.drawable.np_close), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
        }
    }
}
