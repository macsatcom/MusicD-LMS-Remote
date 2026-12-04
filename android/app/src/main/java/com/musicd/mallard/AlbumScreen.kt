package com.musicd.mallard

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.albumTags
import com.musicd.mallard.client.serviceLibrary
import com.musicd.mallard.client.setServiceLibrary
import com.musicd.mallard.client.Album
import com.musicd.mallard.client.AlbumDiscs
import com.musicd.mallard.client.AlbumWorks
import com.musicd.mallard.client.AlbumWords
import com.musicd.mallard.client.AlbumExtras
import com.musicd.mallard.client.ArtistAct
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.albumVersions
import com.musicd.mallard.client.makeMainVersion
import com.musicd.mallard.client.FavouriteKey
import com.musicd.mallard.client.LibraryClient
import com.musicd.mallard.client.NavList
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.listenLaterAdd
import com.musicd.mallard.client.listenLaterInstalled
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * An album's page, natively, drawn as Mandarin's sleeve: the cover's glow behind the top, the cover with the title, the
 * artists (each a link), the date, rate and length; the heart, Play Now, Queue and ⋯; Tracks and About; the mini player
 * and the row along the foot ([lit], the row's button lit under it).
 *
 * Its buttons play in [zoneId], or the room chosen since on the mini player's Play on ([onRoom]). A track is the album's
 * offset and its place in the list — MusicD LMS never hands out track ids — so a page whose offset has moved on (the
 * library was re-indexed) says so and is closed by Back rather than playing the wrong album.
 *
 * [phone]: one of the phone's own albums instead (item 171, AlbumPhoneSource.kt), drawn the same, played on this phone.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun AlbumScreen(offset: Long, zoneId: String, lit: String, client: () -> ServerClient?, list: NavList?, onStepTo: (Long, String, NavList) -> Unit,
                         onBack: () -> Unit, onPage: (String, String?) -> Unit,
                         onNowPlaying: (String) -> Unit, onRoom: (String) -> Unit, onNav: (String) -> Unit, onAlbum: (Long, String) -> Unit,
                         chrome: Boolean = true, phone: String? = null) {
    val page: Any = phone ?: offset   // what the page's state is kept for
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var zone by remember(page) { mutableStateOf(zoneId) }
    var tab by remember(page) { mutableStateOf("tracks") }
    var discChosen by remember(page) { mutableStateOf(0) }   // the Discs tab's disc (item 91): 0 = its first
    // Versions (item 33; AlbumVersions.kt): read when first shown, the Versions tab or three columns
    var versions by remember(page) { mutableStateOf<List<com.musicd.mallard.client.AlbumVersion>?>(null) }
    var versionsFailed by remember(page) { mutableStateOf<String?>(null) }
    val wantVersions = phone == null && (tab == "versions" || albumWide())
    LaunchedEffect(page, wantVersions) {
        if (!wantVersions || versions != null) return@LaunchedEffect
        val c = client() ?: return@LaunchedEffect
        versionsFailed = null
        withContext(Dispatchers.IO) { runCatching { c.albumVersions(offset, zone) } }.fold({ versions = it }, { versionsFailed = Failure.said(it, "the server didn't answer") })
    }
    // As it was last drawn, at once (AlbumKept, item 56), and asked again behind
    val kept = remember(page) { if (phone == null) AlbumKept.kept.get(offset) else null }
    var album by remember(page) { mutableStateOf<Album?>(kept?.album ?: phone?.let(PhonePages::album)) }
    var extras by remember(page) { mutableStateOf<AlbumExtras?>(kept?.extras) }
    var more by remember(page) { mutableStateOf<AlbumMore?>(kept?.more) }
    var picks by remember(page) { mutableStateOf<List<Int>?>(null) }   // selecting tracks: their places, in order of picking
    var failed by remember(page) { mutableStateOf<String?>(null) }
    var favourite by remember(page) { mutableStateOf(kept?.favourite ?: false) }
    var service by remember(page) { mutableStateOf<com.musicd.mallard.client.ServiceLibrary?>(kept?.service) }   // its service's library (bug-list item 30)
    // What it shows when left (the heart may have changed), kept for the next time, its time as it was
    androidx.compose.runtime.DisposableEffect(page) { onDispose { if (phone == null) album?.let { a -> AlbumKept.kept.update(offset, AlbumKept.Page(a, favourite, extras, more, service)) { AlbumKept.Page(a, favourite, extras, more, service) } } } }
    var sharing by remember(page) { mutableStateOf(false) }   // its Share card open
    var editing by remember(page) { mutableStateOf(false) }   // the editor open (AlbumEditSheet.kt)
    var loads by remember(page) { mutableIntStateOf(0) }
    // Not reached, or the server's own trouble: asked again at once when it answers again, else in a while.
    var again by remember(page) { mutableStateOf(false) }
    val room = followRoom(zone, client)
    BackHandler(onBack = onBack)

    AskAgain(again) { loads++ }
    LaunchedEffect(page, loads) {
        if (phone != null) { album = PhonePages.album(phone); if (album == null) failed = PhonePages.GONE }   // read from the phone
        val c = client() ?: return@LaunchedEffect
        val lib = LibraryClient { c.getJson(it) }
        if (phone != null) {   // its About, as any album's: asked of the server by its title and artist
            val a = album ?: return@LaunchedEffect
            withContext(Dispatchers.IO) { runCatching { lib.albumExtras(a.album.title, a.album.subtitle) }.getOrNull() }?.let { extras = it }
            withContext(Dispatchers.IO) { runCatching { loadMore(lib, a) }.getOrNull() }?.let { more = it }
            return@LaunchedEffect
        }
        val got = withContext(Dispatchers.IO) { runCatching { lib.album(offset) } }
            .onSuccess { album = it; LibraryWall.coverIs(offset, it.album.imageKey) }
            .onFailure { if (it is ServerClient.ServerException && it.stale) { album = null; AlbumKept.kept.clear() }   // what was kept is another album now
                failed = if (it is ServerClient.ServerException && it.stale) "That album has moved — the library was rescanned. Go back and open it again."
                                  else Failure.said(it, "Couldn't load the album") + if (Failure.worthAgain(it)) ". Trying again…" else "" }
        again = album == null && got.exceptionOrNull()?.let(Failure::worthAgain) == true
        val a = album ?: return@LaunchedEffect
        val aboutFresh = loads == 0 && AlbumKept.kept.fresh(offset) && extras != null   // its About kept ten minutes (item 56)
        // The heart, as the server's favourites have it (keyed on title and artist, so it survives a rescan).
        withContext(Dispatchers.IO) { runCatching { c.favouriteKeys() }.getOrNull() }?.let { keys -> favourite = FavouriteKey.of(a.album.title, a.album.subtitle) in keys }
        if (!aboutFresh) {
            withContext(Dispatchers.IO) { runCatching { lib.albumExtras(a.album.title, a.album.subtitle) }.getOrNull() }?.let { extras = it }
            withContext(Dispatchers.IO) { runCatching { loadMore(lib, a) }.getOrNull() }?.let { more = it }
        }
        withContext(Dispatchers.IO) { runCatching { c.serviceLibrary(com.musicd.mallard.client.ServiceLibraryRef.library(offset)) }.getOrNull() }?.takeIf { it.known }?.let { service = it }
        if (!aboutFresh) AlbumKept.kept.put(offset, AlbumKept.Page(a, favourite, extras, more, service))
    }
    // A write-up's page: the phone's browser.
    fun openUrl(url: String) { runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } }
    val cover = rememberCover(album?.album?.imageKey, 640, client)
    val glow by androidx.compose.runtime.produceState<androidx.compose.ui.graphics.ImageBitmap?>(null, cover) { value = cover?.let { albumGlowOf(it) } }
    fun toast(text: String) = Toast.makeText(context, text, Toast.LENGTH_SHORT).show()
    val download = rememberDownload(album, phone)   // ⋯'s Download (item 172)
    // To the room: what came of it said; nothing when [said] is empty (Play Now: the mini player shows what plays),
    // unless it failed. One at a time, the buttons dimmed till it is answered.
    var starting by remember(page) { mutableStateOf(false) }
    fun play(said: String, block: (ServerClient) -> JSONObject?) {
        val c = client() ?: return
        if (zone.isEmpty()) { toast("Pick a player first"); return }
        if (starting) return else starting = true
        scope.launch {
            try {
                val r = withContext(Dispatchers.IO) { runCatching { block(c) } }
                val err = r.exceptionOrNull()?.message
                if (err != null) toast(err) else if (said.isNotEmpty()) toast(said)
            } finally { starting = false }
        }
    }
    // The album or one of its tracks played: on this phone's own player for a phone album, else in the room.
    fun playAlbum(kind: String, said: String) {
        if (phone == null) { play(said) { it.playAlbum(offset, zone, kind) }; return }
        if (PhoneStreamService.playPhone(context, phone, -1, kind) && said.isNotEmpty()) toast("$said → This phone")
    }
    fun playTrack(i: Int, kind: String, said: String, title: String) {
        if (phone == null) { play("$said: $title") { it.playTrack(offset, i, zone, kind) }; return }
        if (PhoneStreamService.playPhone(context, phone, i, kind) && said.isNotEmpty()) toast("$said: $title → This phone")
    }
    // Listen Later (its LMS plugin): the menu offers its two lists while LMS has it, asked once a page.
    var listenLater by remember { mutableStateOf(com.musicd.mallard.client.ListenLater.installed) }
    LaunchedEffect(Unit) { if (phone == null) client()?.let { c -> withContext(Dispatchers.IO) { runCatching { c.listenLaterInstalled() } }.onSuccess { listenLater = it } } }
    // One tile per album (item 64): this copy made its album's main version, the one the Library shows
    fun makeMain() {
        val c = client() ?: return
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { c.makeMainVersion(offset) } }
                .onSuccess { album = album?.copy(mainVersion = true); versions = null; toast("This is now the main version — the Library shows it") }
                .onFailure { toast(Failure.said(it, "Couldn't change that")) }
        }
    }
    fun addLater(list: String) {
        val c = client() ?: return
        scope.launch { toast(withContext(Dispatchers.IO) { runCatching { c.listenLaterAdd(offset, list) } }.getOrElse { Failure.said(it, "Listen Later couldn't save it") }) }
    }
    // The heart: set on the server (and mirrored into LMS's own Favorites, best-effort); what LMS made of it said only
    // when it is worth saying.
    fun setFavourite(a: Album, on: Boolean) {
        val c = client() ?: return
        favourite = on
        scope.launch {
            val r = withContext(Dispatchers.IO) { runCatching { c.favourite(a.album, on) } }
            r.onFailure { favourite = !on; toast(Failure.said(it, "Couldn't reach the server")) }
            r.onSuccess { j -> favourite = j.optBoolean("favourite", on); toast(FavouriteKey.said(favourite, j.optString("lms_reason", ""))) }
        }
    }

    // Added to (or removed from) its service's library, through LMS (lib/streaminglib.js)
    fun setService(add: Boolean) {
        val c = client() ?: return
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { c.setServiceLibrary(com.musicd.mallard.client.ServiceLibraryRef.library(offset), add) } }
                .onSuccess { service = it.takeIf { s -> s.known } ?: service; toast(it.said()) }.onFailure { toast(Failure.said(it, "Couldn't reach the server")) }
        }
    }

    val bg = MaterialTheme.colorScheme.background
    val dim = MaterialTheme.colorScheme.onSurfaceVariant
    val brass = MaterialTheme.colorScheme.primary
    val disc = IconButtonDefaults.filledIconButtonColors(containerColor = brass, contentColor = MaterialTheme.colorScheme.onPrimary,
        disabledContainerColor = brass, disabledContentColor = MaterialTheme.colorScheme.onPrimary)
    val tagPills = rememberTagPills(offset.takeIf { it >= 0 }, client) { it.albumTags(offset) }
    Surface(Modifier.fillMaxSize(), color = bg) {
        Box(Modifier.fillMaxSize()) {
            // The cover's colours washing the top of the page: blurred once, small, faint, fading out downwards.
            cover?.let {
                Box(Modifier.parity("album.glow").fillMaxWidth().height(420.dp)) {
                    glow?.let { g -> Image(g, contentDescription = null, contentScale = ContentScale.Crop,
                        filterQuality = androidx.compose.ui.graphics.FilterQuality.Low, modifier = Modifier.fillMaxSize().alpha(0.26f)) }
                    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Color.Transparent, 0.6f to bg.copy(alpha = 0.4f), 1f to bg)))
                }
            }
            fun LazyListScope.actionItem(a: Album) {
                item { Column {
                    // The heart, Play Now and Queue in brass, and ⋯, 42 tall.
                    Row(Modifier.fillMaxWidth().padding(top = 20.dp, bottom = 22.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (phone != null) PhoneShuffleButton { playAlbum(com.musicd.mallard.client.PhoneShuffle.KIND, "Shuffled") }
                        else AlbumHeartButton(service?.service, service?.inLibrary, favourite, onLike = { setFavourite(a, !favourite) }, onAdd = { setService(true) })
                        val pill = ButtonDefaults.buttonColors(containerColor = brass, contentColor = MaterialTheme.colorScheme.onPrimary)
                        Button(onClick = { playAlbum("play_now", "") }, enabled = !starting, colors = pill, contentPadding = PaddingValues(horizontal = 8.dp),
                            modifier = Modifier.parity("album.play-now", Contract.label("album.play-now")).weight(1f).height(42.dp)) { Text(Contract.label("album.play-now"), fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.Bold, maxLines = 1) }
                        Button(onClick = { playAlbum("queue", "Queued") }, enabled = !starting, colors = pill, contentPadding = PaddingValues(horizontal = 8.dp),
                            modifier = Modifier.parity("album.queue", Contract.label("album.queue")).weight(1f).height(42.dp)) { Text(Contract.label("album.queue"), fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.Bold, maxLines = 1) }
                        MoreMenu(a, onPlay = { kind, said -> playAlbum(kind, said) }, onPage = onPage,
                            onListenLater = if (listenLater) { list -> addLater(list) } else null, service = service, onService = { setService(service?.inLibrary != true) }, onMakeMain = { makeMain() }, download = download)
                    }
                    TagPills(tagPills, Modifier.padding(top = 2.dp, bottom = 24.dp)) { onPage("tag", it) }   // its tags (item 165)
                } }
            }
            fun LazyListScope.trackItems(a: Album, head: Boolean = true, only: List<Int>? = null) {
                // The track playing, found by its title on this album (MusicD LMS says no track id for what plays).
                val v = room.view
                // a phone album's: what the phone's own player plays of it (LocalNow)
                val local = phone != null && LocalNow.active.value && LocalNow.key.value == phone
                val playingId = if (phone != null) (if (local) a.tracks.indexOfFirst { it.title == LocalNow.title.value }.takeIf { it >= 0 }?.let { a.tracks[it].id } else null)
                    else if (v != null && v.album == a.album.title) a.tracks.indexOfFirst { it.title == v.title }.takeIf { it >= 0 }?.toLong() else null
                val isPlaying = if (phone != null) local && LocalNow.playing.value else room.view?.playing == true
                val onPick = { i: Int -> if (phone == null) { val p = picks; picks = if (p == null) listOf(i) else if (i in p) (p - i).ifEmpty { null } else p + i } }
                val onPlay = { i: Int, kind: String, said: String -> if (kind == "tags") { if (offset >= 0) TagsAsk.track(offset, i, a.tracks[i].title, a.album.title) } else playTrack(i, kind, said, a.tracks[i].title) }
                // a classical album: its works (item 131), each played whole in the album's order
                val works = AlbumWorks.lines(a)
                if (works != null) albumWorks(a, works, playingId, isPlaying, picks, onPick, onPlay, { ts, kind, said -> play(said) { it.playTracks(offset, ts, zone, kind) } }, head, only)
                else albumTracks(a, playingId, isPlaying, picks, onPick, onPlay, head, only, canTag = phone == null)
            }
            val a = album
            // The foot keeps room for the mini player and the row; the head starts below the corner discs.
            val foot = if (chrome) 176.dp else 32.dp
            val pad = PaddingValues(top = 64.dp, bottom = foot)
            if (a == null) LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp), contentPadding = pad) {
                item { Text(failed ?: "Loading…", Modifier.parity("album.notice").padding(vertical = 24.dp), color = dim) }
            }
            // A tablet held sideways, or a fold opened: the Shelf's three columns, each scrolling on its own, measured as
            // the web page's (core's AlbumWords): the head and the buttons at the left, About in the middle, the tracks at the right.
            else if (albumWide()) BoxWithConstraints(Modifier.fillMaxSize()) {
                val cols = AlbumWords.columns(maxWidth.value.toInt())
                Row(Modifier.fillMaxSize().padding(horizontal = cols.edge.dp), horizontalArrangement = Arrangement.spacedBy(cols.gap.dp)) {
                    LazyColumn(Modifier.width(cols.left.dp).fillMaxHeight(), contentPadding = pad) {
                        item { WideHead(a, cover, extras, onPage, badges = { SourceBadge(a.album.source, Modifier.align(Alignment.BottomStart)) }) { discs -> onStepTo(discs.items[discs.index].offset, zone, discs) } }
                        item { Column {
                            WideButtons(favourite, !starting, listenLater && phone == null, onPlayNow = { playAlbum("play_now", "") },
                                onQueue = { playAlbum("queue", "Queued") }, onLater = { addLater(it) }, onLike = { setFavourite(a, !favourite) },
                                serviceAdd = service?.takeIf { it.inLibrary == false }?.let { "Add to ${it.name} library" }, onServiceAdd = { setService(true) },
                                shuffle = if (phone != null) { { playAlbum(com.musicd.mallard.client.PhoneShuffle.KIND, "Shuffled") } } else null) { trigger ->
                                MoreMenu(a, onPlay = { kind, said -> playAlbum(kind, said) }, onPage = onPage,
                                    onListenLater = if (listenLater) { list -> addLater(list) } else null, trigger = trigger, service = service, onService = { setService(service?.inLibrary != true) }, onMakeMain = { makeMain() }, download = download)
                            }
                            TagPills(tagPills, Modifier.padding(top = 20.dp, bottom = 4.dp)) { onPage("tag", it) }   // its tags (item 165)
                        } }
                        aboutHead(a, extras, onPage)
                        albumAbout(null, more, client, onAlbum = { id -> onAlbum(id, zone) }, onArtist = { onPage("artist", it) }, onUrl = ::openUrl)
                        albumVersions(versions, versionsFailed, client, onAlbum = { id -> onAlbum(id, zone) }, onPage = onPage)   // under More, as the page's
                    }
                    AlbumWordsColumn(a.album.title, a.album.subtitle, extras?.review, client, ::openUrl, Modifier.weight(1f).fillMaxHeight().padding(top = 64.dp, bottom = foot))
                    LazyColumn(Modifier.width(cols.right.dp).fillMaxHeight(), contentPadding = pad) { trackItems(a) }
                }
            }
            // A phone held upright: the head, then the tabs, held at the top as the page scrolls, and the one open.
            else BoxWithConstraints(Modifier.fillMaxSize()) {
                val listState = androidx.compose.foundation.lazy.rememberLazyListState()
                val topPx = with(androidx.compose.ui.platform.LocalDensity.current) { 64.dp.roundToPx() }   // pad's top: the corner buttons' room
                val held = rememberHeldTabs(listState, topPx)
                val discList = AlbumDiscs.list(a.tracks.map { it.disc })   // a set's discs: the Discs tab (item 91)
                val shown = discChosen.takeIf { it in discList } ?: discList.firstOrNull() ?: 0
                LaunchedEffect(discList.isEmpty()) { if (discList.isEmpty() && tab == "discs") tab = "tracks" }
                LazyColumn(Modifier.fillMaxSize().clipUnderTabs(held).padding(horizontal = 18.dp), state = listState, contentPadding = pad) {
                    item { PhoneHead(a, cover, minOf(maxWidth * 0.67f, 300.dp), extras, onPage, badges = {
                        SourceBadge(a.album.source, Modifier.align(Alignment.BottomStart))
                    }) { discs -> onStepTo(discs.items[discs.index].offset, zone, discs) } }
                    actionItem(a)
                    phoneTabs(tab, versions?.size ?: 0, discList.isNotEmpty()) { tab = it }
                    when (tab) {
                        "versions" -> albumVersions(versions, versionsFailed, client, onAlbum = { id -> onAlbum(id, zone) }, onPage = onPage)
                        "about" -> { aboutHead(a, extras, onPage); albumAbout(extras?.review, more, client, onAlbum = { id -> onAlbum(id, zone) }, onArtist = { onPage("artist", it) }, onUrl = ::openUrl) }
                        "discs" -> if (discList.isEmpty()) trackItems(a, head = false) else {
                            discPills(discList, shown) { discChosen = it }
                            trackItems(a, head = false, only = AlbumDiscs.tracks(a.tracks.map { it.disc }, shown))
                        }
                        else -> trackItems(a, head = false)
                    }
                }
                HeldTabs(held, topPx, 64.dp, tab, versions?.size ?: 0, discList.isNotEmpty()) { tab = it }
            }
            // Back at the corner, over the glow.
            FilledIconButton(onClick = onBack, colors = disc, modifier = Modifier.parity("album.back", Contract.label("album.back")).padding(start = 12.dp, top = 12.dp).size(40.dp).align(Alignment.TopStart)) {
                Icon(painterResource(R.drawable.np_back), contentDescription = null, modifier = Modifier.size(22.dp))
            }
            Row(Modifier.align(Alignment.TopEnd).padding(end = 12.dp, top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                // Edit, left of Share, as the page's .modal-chrome has them (the pencil, #modal-edit-btn).
                if (album != null && picks == null && phone == null) FilledIconButton(onClick = { editing = true }, colors = disc, modifier = Modifier.size(40.dp)) {
                    Icon(painterResource(R.drawable.np_edit), contentDescription = "Edit album", modifier = Modifier.size(18.dp))
                }
                // Share at the corner, as the page's .modal-chrome has it: the album's Share card.
                if (album != null) FilledIconButton(onClick = { sharing = true }, colors = disc,
                    modifier = Modifier.parity("album.share", Contract.label("album.share")).size(40.dp)) {
                    Icon(painterResource(R.drawable.np_share), contentDescription = null, modifier = Modifier.size(20.dp))
                }
                // Selecting tracks, their menu at the corner.
                val p = picks
                val al = album
                if (p != null && al != null) SelectMenu(p, onAct = { act ->
                    if (act == "clear") picks = null
                    else if (act == "tags") { if (al.album.offset >= 0) TagsAsk.tracks(al.album.offset, p) }
                    else if (act == "playlist") PlaylistAdd.open(com.musicd.mallard.client.PlaylistAdds.tracks(al.album.offset, p.sorted()), com.musicd.mallard.client.PlaylistAdds.describeTracks(p.size)) { picks = null }
                    else {
                        val c = client()
                        if (c == null || zone.isEmpty()) toast("Pick a player first")
                        else scope.launch { toast(withContext(Dispatchers.IO) { playPicks(c, al, p, zone, act) }); picks = null }
                    }
                })
            }
            // The editor: what it saved shown at once here and on the walls (as the page's applySaved).
            if (editing) album?.let { al -> AlbumEditSheet(al.album, al.edited, client, onClose = { editing = false }) { e ->
                album = al.copy(album = al.album.copy(title = e.album.title, subtitle = e.album.subtitle, year = e.album.year, imageKey = e.album.imageKey), edited = e.edited)
                LibraryWall.coverIs(offset, e.album.imageKey)
            } }
            // The Share card, over the screen, above the mini player and the nav when they are shown.
            if (sharing) album?.let { ShareSheet(it.album.title, it.album.subtitle, it.album.imageKey, if (chrome) 144.dp else 0.dp, client, it.album.source) { sharing = false } }
            if (chrome) Column(Modifier.align(Alignment.BottomCenter)) {
                MiniPlayer(zone, room, client, onOpen = { onNowPlaying(zone) }, onRoom = { id -> zone = id; onRoom(id) }, onPage = onPage)
                TouchNav(lit, onTap = onNav)
            }
        }
    }
}
