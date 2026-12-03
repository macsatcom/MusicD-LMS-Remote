package com.musicd.mallard

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.AlbumExtras
import com.musicd.mallard.client.AlbumWords
import com.musicd.mallard.client.AppMenu
import com.musicd.mallard.client.AppRow
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.LibraryClient
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.albumVersions
import com.musicd.mallard.client.serviceLibrary
import com.musicd.mallard.client.streamingAlbum
import com.musicd.mallard.client.setServiceLibrary
import kotlinx.coroutines.launch
import com.musicd.mallard.client.listenLaterAddAlbum
import com.musicd.mallard.client.listenLaterInstalled
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/*
 * A plugin's album or playlist (Qobuz, TIDAL, any: the MPP's `album_page` rows) as Mallard's album page (owner,
 * 2026-11-29: "make the albums open to the Mallard album view screen type/layouts"). One in the library opens the
 * library's AlbumScreen instead (AppsScreen, row.albumOffset). Its tracks are the plugin's own rows (/api/apps/browse),
 * every action one of the row's tokens: Play Now its play, Queue its add, ⋯ Play next and the plugin's own More, a
 * track's tap its play. A phone, or a tablet upright: the album page's one column (the sleeve centred, its year, the
 * title in Young Serif, the artist in brass, the row); a tablet sideways or a fold opened (AlbumWords.wide): the left
 * column at the album page's widths, the tracks beside it. With its artist known, Tracks | About as the library album page
 * (its review by title and artist; the three columns' middle one). The web's app-album.js draws the same page.
 */

/**
 * [row]'s page; [onAct] runs a token (AppMenuScreen's act), [onMore] opens the plugin's own More menu. A page not read
 * through the Apps engine (the Qobuz screen's album: QobuzScreen) gives its own [load] for the tracks, and [extra]
 * under the buttons (its ＋ Add to Qobuz).
 */
/** A plugin's album to open straight on its page (a Smart Pick found on TIDAL…): AppMenuScreen takes it, and Back leaves. */
internal object AppAlbumOpen {
    @Volatile var row: AppRow? = null
    fun take(): AppRow? = row.also { row = null }
}

@Composable
internal fun AppAlbumPage(row: AppRow, zone: String, client: () -> ServerClient?, onAct: (String?, String?) -> Unit, onMore: (String) -> Unit,
                          load: (suspend (ServerClient) -> AppMenu)? = null, extra: (@Composable () -> Unit)? = null,
                          libraryRef: Map<String, String>? = com.musicd.mallard.client.ServiceLibraryRef.app(row), onArtist: ((String) -> Unit)? = null,
                          onPage: ((String, String?) -> Unit)? = null) {
    var tracks by remember(row.go) { mutableStateOf<AppMenu?>(null) }
    var failed by remember(row.go) { mutableStateOf<String?>(null) }
    LaunchedEffect(row.go, zone) {
        val c = client() ?: return@LaunchedEffect
        val go = row.go ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { load?.invoke(c) ?: c.appMenu(go, zone, 0, 300) } }.fold({ tracks = it }, { failed = Failure.said(it, "The plugin didn't answer") })
    }
    // About (owner, 2026-11-30), as a library album's: its review looked up by title and artist (/api/album/extras),
    // for an album whose artist is known (AppRow.aboutArtist; a playlist has none, and no tabs)
    val about = row.aboutArtist
    var tab by remember(row.go) { mutableStateOf("tracks") }
    var extras by remember(row.go) { mutableStateOf<AlbumExtras?>(null) }
    var told by remember(row.go) { mutableStateOf(false) }
    LaunchedEffect(row.go) {
        val c = client() ?: return@LaunchedEffect
        val artist = about ?: return@LaunchedEffect
        extras = withContext(Dispatchers.IO) { runCatching { LibraryClient { c.getJson(it) }.albumExtras(row.title, artist) }.getOrNull() }
        told = true
    }
    // A Qobuz or TIDAL album says what the library page says (owner, 3 Dec, item 137: "All must display release date,
    // format, album time, genre"): its facts from the plugin (/api/streaming/album), and its Versions — the library's
    // copies and every service's, this one Viewing — by its names (/api/album/versions); a version's tap opens its page
    val streaming = libraryRef?.takeIf { row.streamingAlbum || it.containsKey("token") }
    var known by remember(row.go) { mutableStateOf<com.musicd.mallard.client.StreamingAlbum?>(null) }
    LaunchedEffect(row.go) {
        val c = client() ?: return@LaunchedEffect
        val ref = streaming ?: return@LaunchedEffect
        known = withContext(Dispatchers.IO) { runCatching { c.streamingAlbum(ref) }.getOrNull() }
    }
    val versionsRef = streaming?.takeIf { about != null && onPage != null }
    var versions by remember(row.go) { mutableStateOf<List<com.musicd.mallard.client.AlbumVersion>?>(null) }
    var versionsFailed by remember(row.go) { mutableStateOf<String?>(null) }
    val wantVersions = versionsRef != null && (tab == "versions" || albumWide())
    LaunchedEffect(row.go, wantVersions) {
        val c = client() ?: return@LaunchedEffect
        val ref = versionsRef ?: return@LaunchedEffect
        if (!wantVersions || versions != null) return@LaunchedEffect
        versionsFailed = null
        withContext(Dispatchers.IO) { runCatching { c.albumVersions(ref, row.year ?: known?.year, zone) } }
            .fold({ versions = it }, { versionsFailed = Failure.said(it, "the server didn't answer") })
    }
    val versionLines: LazyListScope.() -> Unit = {
        albumVersions(if (versionsRef == null) emptyList() else versions, versionsFailed, client, onAlbum = { o -> onPage?.invoke("album-over", o.toString()) },
            onPage = { k, v -> onPage?.invoke(k, v) })
    }
    // The heart (this app's favourite, by title and artist) and its service's library (bug-list items 29-30: while the
    // service hasn't it, a ⊕ in the heart's place that adds it through LMS; ⋯ Add to / Remove from X library)
    var favourite by remember(row.go) { mutableStateOf(false) }
    var service by remember(row.go) { mutableStateOf<com.musicd.mallard.client.ServiceLibrary?>(null) }
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val heartArtist = row.aboutArtist ?: row.subtitle.orEmpty()
    LaunchedEffect(row.go) {
        val c = client() ?: return@LaunchedEffect
        favourite = withContext(Dispatchers.IO) { runCatching { c.favouriteKeys() }.getOrNull() }?.contains(com.musicd.mallard.client.FavouriteKey.of(row.title, heartArtist)) ?: false
        val ref = libraryRef ?: return@LaunchedEffect
        service = withContext(Dispatchers.IO) { runCatching { c.serviceLibrary(ref) }.getOrNull() }?.takeIf { it.known }
    }
    val context = LocalContext.current
    val toast = { t: String -> android.widget.Toast.makeText(context, t, android.widget.Toast.LENGTH_SHORT).show() }
    fun like() {
        val c = client() ?: return
        val on = !favourite
        favourite = on
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { c.favourite(com.musicd.mallard.client.AlbumSummary(-1L, row.title, heartArtist, row.imageKey, null, null, null, null), on) } }
                .onSuccess { j -> favourite = j.optBoolean("favourite", on); toast(com.musicd.mallard.client.FavouriteKey.said(favourite, j.optString("lms_reason", ""))) }
                .onFailure { favourite = !on; toast(Failure.said(it, "Couldn't reach the server")) }
        }
    }
    fun setService(add: Boolean) {
        val c = client() ?: return
        val ref = libraryRef ?: return
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { c.setServiceLibrary(ref, add) } }
                .onSuccess { service = it.takeIf { s -> s.known } ?: service; toast(it.said()) }.onFailure { toast(Failure.said(it, "Couldn't reach the server")) }
        }
    }
    // Listen Later and its Wish List in ⋯ for an album the library hasn't (owner, 2 Dec, item 100), while Lyrion has the plugin
    val later = rememberAppLater(client)?.takeIf { row.albumOffset == null && row.aboutArtist != null }?.let { f -> { list: String -> f(row, list) } }
    val heart: @Composable () -> Unit = { AlbumHeartButton(service?.service, service?.inLibrary, favourite, onLike = ::like, onAdd = { setService(true) }) }
    val svcWords = service?.menuWords
    val onService = { setService(service?.inLibrary != true) }
    fun openUrl(url: String) { runCatching { context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))) } }
    val cover = rememberTileCover(row.imageKey, 640, client)
    // the tracks, and the plugin's facts about the album ("Genre: …", "Duration: …"), which are About's (item 113)
    val rows = com.musicd.mallard.client.AppAlbumFacts.tracks(tracks?.rows.orEmpty())
    val facts = com.musicd.mallard.client.AppAlbumFacts.facts(tracks?.rows.orEmpty())
    val lengths = com.musicd.mallard.client.AppAlbumFacts.lengths(rows, known?.tracks.orEmpty())
    val note = failed ?: tracks?.let { if (rows.isEmpty()) it.notice ?: "Nothing here." else null } ?: if (tracks == null) "Loading…" else null
    if (albumWide()) BoxWithConstraints(Modifier.fillMaxSize()) {
        val cols = AlbumWords.columns(maxWidth.value.toInt())
        Row(Modifier.fillMaxSize().padding(horizontal = cols.edge.dp), horizontalArrangement = Arrangement.spacedBy(cols.gap.dp)) {
            LazyColumn(Modifier.width(cols.left.dp).fillMaxHeight(), contentPadding = PaddingValues(top = 64.dp, bottom = 176.dp)) {
                item { Sleeve(cover, cols.left.dp, 3.dp, row.covers, client) }
                item { Head(row, known, centred = false, onArtist) }
                item { Buttons(row, onAct, onMore, heart, svcWords, onService, later) }
                extra?.let { e -> item { e() } }
                if (versionsRef != null) versionLines()   // under the buttons, as the library page's three columns
            }
            // the middle column, About, as the library's three columns (AlbumWordsColumn); the tracks then at their width
            if (about != null) AlbumWordsColumn(row.title, about, extras?.review, client, ::openUrl, Modifier.weight(1f).fillMaxHeight().padding(top = 64.dp, bottom = 176.dp), facts)
            LazyColumn((if (about != null) Modifier.width(cols.right.dp) else Modifier.weight(1f)).fillMaxHeight(), contentPadding = PaddingValues(top = 64.dp, bottom = 176.dp)) {
                item {
                    Text("TRACKS", Modifier.padding(bottom = 8.dp), color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.sp, fontWeight = FontWeight.W600, letterSpacing = 0.16.em)
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                }
                trackLines(rows, lengths, row, note, onAct, onMore)
            }
        }
    } else BoxWithConstraints(Modifier.fillMaxSize()) {
        val sleeve = minOf(maxWidth * 0.67f, 300.dp)   // read here: the list's items can't reach the box's width
        val listState = androidx.compose.foundation.lazy.rememberLazyListState()
        val topPx = with(androidx.compose.ui.platform.LocalDensity.current) { 64.dp.roundToPx() }   // the corner buttons' room
        val held = rememberHeldTabs(listState, topPx)
        LazyColumn(Modifier.fillMaxSize().clipUnderTabs(held).padding(horizontal = 18.dp), state = listState, contentPadding = PaddingValues(top = 64.dp, bottom = 176.dp)) {
            item { Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Sleeve(cover, sleeve, 10.dp, row.covers, client) } }
            item { Head(row, known, centred = true, onArtist) }
            item { Buttons(row, onAct, onMore, heart, svcWords, onService, later) }
            extra?.let { e -> item { e() } }
            // Tracks | About, held at the top as the page scrolls, as the library album page's (AlbumScreen)
            if (about != null) phoneTabs(tab, versions?.size ?: 0) { tab = it }
            when {
                about != null && tab == "about" -> aboutLines(extras, told, client, ::openUrl, facts)
                about != null && tab == "versions" -> versionLines()   // never the tracks again under a Versions tab
                else -> trackLines(rows, lengths, row, note, onAct, onMore)
            }
        }
        if (about != null) HeldTabs(held, topPx, 64.dp, tab, versions?.size ?: 0) { tab = it }
    }
}

/** About on a phone: the score, then the review (albumAbout), or, once asked, that nothing is known (the page's words). */
private fun LazyListScope.aboutLines(extras: AlbumExtras?, told: Boolean, client: () -> ServerClient?, onUrl: (String) -> Unit, facts: List<Pair<String, String>>) {
    val e = extras
    if (facts.isNotEmpty()) item { AlbumFactLines(facts, Modifier.padding(top = 18.dp)) }
    e?.scoreText?.let { s -> item { Text(s + if (e.bestNewMusic) " BNM" else "", Modifier.parity("album.about-facts").padding(top = 18.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, lineHeight = 19.sp) } }
    albumAbout(extras?.review, null, client, onAlbum = {}, onArtist = {}, onUrl = onUrl)
    if (told && extras?.review == null && extras?.scoreText == null && facts.isEmpty()) item {
        Text("Nothing more is known about this album yet", Modifier.fillMaxWidth().padding(vertical = 24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, textAlign = TextAlign.Center)
    }
}

/** The cover, [size] square, rounded [round], lifted and ringed as the album page's sleeve; a playlist's first four albums' [covers] as a 2 × 2 (item 75). */
@Composable
private fun Sleeve(cover: ImageBitmap?, size: Dp, round: Dp, covers: List<String> = emptyList(), client: () -> ServerClient? = { null }) {
    val shape = RoundedCornerShape(round)
    Box(Modifier.size(size).shadow(if (round > 4.dp) 18.dp else 0.dp, shape).clip(shape).background(MaterialTheme.colorScheme.surfaceVariant)
        .border(1.dp, paletteColor(Palette.COVER_RING), shape)) {
        if (covers.size > 1) CoverMosaic(covers, size, client)
        else cover?.let { Image(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
    }
}

/** Its facts as the library page writes them (the date, the rate, the length, the genre; [known], else its year), its
 *  title in Young Serif, its artist: centred on a phone, at the column's left in the three columns. */
@Composable
private fun Head(row: AppRow, known: com.musicd.mallard.client.StreamingAlbum?, centred: Boolean, onArtist: ((String) -> Unit)? = null) {
    val align = if (centred) TextAlign.Center else TextAlign.Start
    Column(Modifier.fillMaxWidth()) {
        val date = known?.date()?.takeIf { it.isNotEmpty() } ?: row.year?.toString().orEmpty()
        val any = date.isNotEmpty() || known?.quality != null || known?.lengthText.orEmpty().isNotEmpty() || known?.genre != null
        if (any) FactsRow(date, known?.quality, known?.hires == true, known?.lengthText.orEmpty(), known?.genre, Modifier.fillMaxWidth().padding(top = 18.dp), centred)
        Text(row.title, Modifier.fillMaxWidth().padding(top = if (!any) 18.dp else 10.dp), fontFamily = youngSerif, fontSize = 30.sp, lineHeight = 34.sp,
            color = paletteColor(Palette.MODAL_TEXT), maxLines = 3, overflow = TextOverflow.Ellipsis, textAlign = align)
        // the artist line opens Mallard's artist page for its first artist (item 102: in place of the plugin's "Artist: …" row)
        val lead = row.aboutArtist?.replace(Regex("\\s*\\(\\d{4}\\)\\s*$"), "")?.let { com.musicd.mallard.client.Artists.lead(it) }?.takeIf { it.isNotEmpty() }
        row.subtitle?.let { Text(it, Modifier.fillMaxWidth().then(if (onArtist != null && lead != null) Modifier.clickable { onArtist(lead) } else Modifier).padding(top = 6.dp), color = MaterialTheme.colorScheme.secondary,
            fontSize = 17.sp, fontWeight = FontWeight.W600, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = align) }
    }
}

/** The heart (or its service's ⊕), Play Now and Queue in brass, 42 tall, and ⋯ with Play next, the plugin's own More and the service's library (RowMenu, as the Apps rows'). */
@Composable
private fun Buttons(row: AppRow, onAct: (String?, String?) -> Unit, onMore: (String) -> Unit, heart: @Composable () -> Unit, serviceWords: String?, onService: () -> Unit,
                    later: ((String) -> Unit)? = null) {
    var open by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(top = 20.dp, bottom = 22.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        heart()
        BrassPill("Play Now", Modifier.weight(1f)) { onAct(row.play ?: row.add, "Playing") }
        if (row.add != null) BrassPill("Queue", Modifier.weight(1f)) { onAct(row.add, "Added to the queue") }
        if (row.insert != null || (row.more != null && !row.streamingAlbum) || serviceWords != null || later != null) Box {
            Box(Modifier.size(40.dp, 42.dp).clip(RoundedCornerShape(999.dp)).border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(999.dp)).clickable { open = true },
                contentAlignment = Alignment.Center) {
                Icon(painterResource(R.drawable.np_more), contentDescription = "More actions", tint = paletteColor(Palette.MODAL_TEXT), modifier = Modifier.size(22.dp))
            }
            RowMenu(row.copy(play = null, add = null, more = if (row.streamingAlbum) null else row.more), open, { open = false }, onAct, onMore, serviceWords, onService, later)
        }
    }
}

@Composable
private fun BrassPill(text: String, modifier: Modifier, onClick: () -> Unit) {
    Box(modifier.height(42.dp).clip(RoundedCornerShape(999.dp)).background(MaterialTheme.colorScheme.primary).clickable(onClick = onClick), contentAlignment = Alignment.Center) {
        Text(text, color = MaterialTheme.colorScheme.onPrimary, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.Bold, maxLines = 1)
    }
}

/** The tracks, as the album page's rows: the number, the title, a line under it where its artist isn't the album's (never
 *  the album's own name: AppAlbumFacts.trackLine), its length ([lengths]); a tap plays it, ⋯ its menu. */
private fun LazyListScope.trackLines(rows: List<AppRow>, lengths: List<String?>, album: AppRow, note: String?, onAct: (String?, String?) -> Unit, onMore: (String) -> Unit) {
    note?.let { item { Text(it, Modifier.padding(vertical = 18.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) } }
    val numbers = com.musicd.mallard.client.AppAlbumFacts.numbers(rows)   // what plays is numbered, a heading isn't
    itemsIndexed(rows) { i, t ->
        var open by remember { mutableStateOf(false) }
        Column {
            Row(Modifier.fillMaxWidth().clickable(enabled = t.play != null || t.add != null) { onAct(t.play ?: t.add, "Playing ${t.title}") }.padding(vertical = 10.dp, horizontal = 4.dp),
                verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(numbers[i]?.toString().orEmpty(), Modifier.width(22.dp), color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, lineHeight = 20.sp)
                Column(Modifier.weight(1f)) {
                    Text(t.title, color = paletteColor(Palette.MODAL_TEXT), fontSize = 14.sp, lineHeight = 19.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    com.musicd.mallard.client.AppAlbumFacts.trackLine(t, album)?.let { Text(it, Modifier.padding(top = 1.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp, lineHeight = 17.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                }
                lengths.getOrNull(i)?.let { Text(it, color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, lineHeight = 20.sp) }
                // a Qobuz or TIDAL album's tracks: no plugin More (item 104), Play now / Play next / Add to queue stay
                val shown = if (album.streamingAlbum) t.copy(more = null) else t
                if (shown.insert != null || shown.add != null || shown.more != null) Box {
                    Icon(painterResource(R.drawable.np_more), contentDescription = "More", tint = paletteColor(Palette.TEXT_DIM),
                        modifier = Modifier.clip(CircleShape).clickable { open = true }.size(20.dp))
                    RowMenu(shown, open, { open = false }, onAct, onMore)
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        }
    }
}

/**
 * Listen Later for an album an app's row names (owner, 2 Dec, bug-list item 100): null while Lyrion hasn't the plugin, else
 * what saves [row]'s album onto a list ("later" or "wishlist") and says so. Asked once per screen (ListenLater.installed).
 */
@Composable
internal fun rememberAppLater(client: () -> ServerClient?): ((AppRow, String) -> Unit)? {
    var has by remember { mutableStateOf(com.musicd.mallard.client.ListenLater.installed) }
    LaunchedEffect(Unit) { client()?.let { c -> withContext(Dispatchers.IO) { runCatching { c.listenLaterInstalled() } }.onSuccess { has = it } } }
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val context = LocalContext.current
    if (!has) return null
    return { row, list ->
        client()?.let { c ->
            scope.launch {
                withContext(Dispatchers.IO) { runCatching { c.listenLaterAddAlbum(row, list) } }
                    .fold({ android.widget.Toast.makeText(context, it, android.widget.Toast.LENGTH_SHORT).show() },
                        { android.widget.Toast.makeText(context, Failure.said(it, "Couldn't reach the server"), android.widget.Toast.LENGTH_SHORT).show() })
            }
        }
    }
}
