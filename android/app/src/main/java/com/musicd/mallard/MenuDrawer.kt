package com.musicd.mallard

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import com.musicd.mallard.client.AppEntry
import com.musicd.mallard.client.AppList
import com.musicd.mallard.client.CollectionRoute
import com.musicd.mallard.client.services
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Features
import com.musicd.mallard.client.Menu
import com.musicd.mallard.client.features
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.ShellRoute
import com.musicd.mallard.client.WallPrefs
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * The side menu over the native screens, opened by the row's Menu ([NativeShell.menuOpen]) and drawn as Mandarin's
 * drawer: from the left over the screen dimmed, Mallard's mark and name, then MusicD LMS Remote's own list — Home,
 * Random albums, Favourites, Apps and Radio (every LMS plugin), Pitchfork; Rescan library; Settings. A tap beside it closes it. Composed
 * by the shell, whose coroutines a rescan is followed on (MenuRescanRun), so its last word comes when the menu has long gone.
 */
@Composable
internal fun MenuOver(nav: NavHostController, client: () -> ServerClient?) {
    val open by NativeShell.menuOpen
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    // Drawn while open and while it slides away after: it goes once the screen chosen has been drawn under it.
    var drawn by remember { mutableStateOf(false) }
    LaunchedEffect(open) { if (open) drawn = true }
    if (open) BackHandler { NativeShell.menuOpen.value = false }
    if (open || drawn) MenuDrawer(WallPrefs.parse(NativeShell.prefs).menu, client, scope, open, onGone = { drawn = false }, onClose = { NativeShell.menuOpen.value = false },
        onItem = { what ->
            if (NativeShell.menuOpen.value) {
                if (what != "rescan") menuTap(nav, what, context)
                else { NativeShell.menuOpen.value = false; client()?.let { MenuRescanRun.start(context, it, scope) } }
            }
        })
}

/**
 * The plugins the side menu's rows open, read with the menu (the page's apps-browser.js standIn does the same): Pitchfork
 * Reviews for the Pitchfork row while LMS has it, else the built-in screen; Qobuz's and TIDAL's own pages for their rows
 * (owner, 2026-11-30: "Make Qobuz look similar to Tidal … Tidal must show on the side menu"), as Apps opens them. An app's
 * page is opened by a token the server's engine keeps 30 minutes, so a list older than 25 is not used.
 */
internal object MenuStandIns {
    @Volatile private var apps: AppList? = null
    @Volatile private var at = 0L
    fun set(list: AppList) { apps = list; at = System.currentTimeMillis() }
    /** Plugin [tag] among this player's apps, while its token is good. */
    fun app(tag: String): AppEntry? = apps?.takeIf { System.currentTimeMillis() - at < 25 * 60 * 1000L }?.app(tag)
}

/**
 * What the menu's rows depend on, kept for the app's life (owner, 2026-11-30, bug-list item 46: "it re-renders/fetches
 * every time I open it … this must be cached"): the LMS server's name, the server's switches (Labels, Smart Picks; the
 * Shelf's bottom bar), Qobuz's name while usable, the Pitchfork stand-in. The menu draws from it at once; it is read
 * again in the background, each request on its own, when the app comes on screen (NativeShell's Shell), after a setting
 * is saved ([stale]), or when an opening finds it five minutes old — and an answer never blanks what is shown.
 * WITHIN SECONDS OF AN UPDATE (item 57): the service rows are kept on the phone too ([load]: drawn at once after a
 * restart), asked again on an opening half a minute on, and while the server doesn't know yet (it or Lyrion just
 * updated or restarted: `services()` null, or no apps listed) nothing changes and it is asked again every 3 s.
 */
internal object MenuKept {
    val features = mutableStateOf(Features(setOf("shelf")))
    val qobuz = mutableStateOf<String?>(null)
    val tidal = mutableStateOf<String?>(null)
    /** Listening History's plugin is among this player's apps: its row (item 39). */
    val history = mutableStateOf(false)
    /** Lyrion lists radio for this player: the Radio row (owner, 2 Dec: removed the radio plugin, the row stayed). */
    val radio = mutableStateOf(true)
    @Volatile private var at = 0L
    @Volatile private var servicesAt = 0L
    @Volatile private var busy = false
    @Volatile private var store: Context? = null
    fun stale() { at = 0L }

    /** The service rows last known on this phone, drawn before any answer. */
    fun load(context: Context) {
        if (store != null) return
        store = context.applicationContext
        val j = runCatching { org.json.JSONObject(Store.menuServices(context) ?: return) }.getOrNull() ?: return
        qobuz.value = j.optString("qobuz").ifEmpty { null }; tidal.value = j.optString("tidal").ifEmpty { null }; history.value = j.optBoolean("history"); radio.value = j.optBoolean("radio", true)
    }
    private fun save() = store?.let { Store.setMenuServices(it, org.json.JSONObject().put("qobuz", qobuz.value ?: "").put("tidal", tidal.value ?: "").put("history", history.value).put("radio", radio.value).toString()) }

    suspend fun refresh(c: ServerClient, force: Boolean = false) {
        if (OfflineMode.on.value) return   // offline (item 174): the rows as kept, read again once online (OfflineMode.back)
        val now = System.currentTimeMillis()
        val all = force || now - at >= FRESH_MS
        if (busy || (!all && now - servicesAt < SERVICES_FRESH_MS)) return
        busy = true
        try {
            var services = false; var apps = false
            for (attempt in 0 until 20) {
                kotlinx.coroutines.coroutineScope {
                    if (all && attempt == 0) {
                        launch { withContext(Dispatchers.IO) { runCatching { c.features() }.getOrNull() }?.let { features.value = it; NavShelf.set(it.on("shelf")) } }
                    }
                    // Qobuz and TIDAL, while the server's plugin is there and signed in (the page's /api/services), under their own names
                    if (!services) launch { withContext(Dispatchers.IO) { runCatching { c.services() } }.getOrNull()?.let { s -> qobuz.value = s.firstOrNull { it.tag == "qobuz" && it.usable }?.name; tidal.value = s.firstOrNull { it.tag == "tidal" && it.usable }?.name; services = true } }
                    // The plugins the rows open (MenuStandIns); none listed is Lyrion starting, not "none"
                    if (!apps) launch { withContext(Dispatchers.IO) { runCatching { c.apps(NativeShell.zone) } }.getOrNull()?.takeIf { it.apps.isNotEmpty() }?.let { MenuStandIns.set(it); history.value = it.app(AppList.LISTENING_HISTORY) != null; radio.value = it.radio.isNotEmpty(); apps = true } }
                }
                if (services && apps) break
                kotlinx.coroutines.delay(3_000)
            }
            if (services || apps) save()
            if (services) { servicesAt = System.currentTimeMillis(); if (all) at = servicesAt }
        } finally { busy = false }
    }

    private const val FRESH_MS = 5 * 60 * 1000L
    private const val SERVICES_FRESH_MS = 30 * 1000L
}

/** An item of the menu chosen ([what]): the menu closes and, as the row's buttons do, the screen opens over Home. */
internal fun menuTap(nav: NavHostController, what: String, context: android.content.Context) {
    AppLog.line("MENU", "item $what")
    if (OfflineMode.on.value && what in STREAMING) { OfflineToast.show(); return }   // offline, a streaming service says so; the menu stays (item 174)
    NativeShell.menuOpen.value = false
    val z = NativeShell.zone
    when (what) {
        "labels" -> overHome(nav, CollectionRoute.labels(z))
        "qobuz" -> MenuStandIns.app("qobuz")?.let { overHome(nav, ShellRoute.appMenu(it.go, it.name, z)) } ?: overHome(nav, CollectionRoute.qobuz(z))
        "tidal" -> MenuStandIns.app("tidal")?.let { overHome(nav, ShellRoute.appMenu(it.go, it.name, z)) } ?: overHome(nav, ShellRoute.apps("app", z))   // else Apps, which lists it
        "apps" -> overHome(nav, ShellRoute.apps("app", z))
        "shelf" -> overHome(nav, ShellRoute.shelf(z))
        "radio" -> overHome(nav, ShellRoute.apps("radio", z))
        "history" -> MenuStandIns.app(AppList.LISTENING_HISTORY)?.let { overHome(nav, ShellRoute.appMenu(it.go, it.name, z)) } ?: overHome(nav, ShellRoute.apps("app", z))   // else Apps, which lists it
        "pitchfork" -> MenuStandIns.app(AppList.PITCHFORK_REVIEWS)?.let { overHome(nav, ShellRoute.appMenu(it.go, it.name, z)) } ?: overHome(nav, ShellRoute.pitchfork("", z))
        "picks" -> overHome(nav, ShellRoute.picks(z))
        "merges" -> overHome(nav, CollectionRoute.merges(z))
        "tags" -> overHome(nav, CollectionRoute.tags(z))             // screens of their own (item 153)
        "bookmarks" -> overHome(nav, CollectionRoute.bookmarks(z))
        "liveplaylists" -> overHome(nav, CollectionRoute.livePlaylists(z))
        "playlists" -> overHome(nav, CollectionRoute.playlists(z))
        "settings" -> overHome(nav, ShellRoute.settings())
    }
}

/** The side menu's streaming services: offline, a tap on one says "Offline" (item 174). */
private val STREAMING = setOf("qobuz", "tidal", "radio")

/** The page's slide (menuSlideIn: .24s, cubic-bezier(.2,.8,.2,1)); out, the same curve in .2s. */
private val SLIDE = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f)
private const val SLIDE_OUT_MS = 200

@Composable
private fun MenuDrawer(zoom: Double, client: () -> ServerClient?, scope: CoroutineScope, open: Boolean, onGone: () -> Unit, onClose: () -> Unit, onItem: (String) -> Unit) {
    val context = LocalContext.current
    val density = LocalDensity.current
    // min(82vw, 320px); its insides at the UI Settings' menu size.
    val width = minOf(LocalConfiguration.current.screenWidthDp * 0.82f, 320f).dp
    val widthPx = with(density) { width.toPx() }
    val slide = remember { Animatable(-1f) }
    // In as it opens; out once closed, two frames on, so a screen chosen from it is drawn under it first.
    LaunchedEffect(open) {
        if (open) slide.animateTo(0f, tween(240, easing = SLIDE))
        else { withFrameNanos { }; withFrameNanos { }; slide.animateTo(-1f, tween(SLIDE_OUT_MS, easing = SLIDE)); onGone() }
    }
    // The rows' facts as kept (MenuKept): drawn at once, read again behind only when five minutes old.
    val features by MenuKept.features
    val qobuz by MenuKept.qobuz
    val tidal by MenuKept.tidal
    LaunchedEffect(Unit) { client()?.let { MenuKept.refresh(it) } }
    Box(Modifier.fillMaxSize().parity("menu.close", Contract.label("menu.close")).pointerInput(widthPx, open) {
        detectTapGestures { at -> if (!open) return@detectTapGestures; if (at.x > widthPx) onClose() }
    }) {
        Box(Modifier.fillMaxSize().graphicsLayer { alpha = 1f + slide.value }.background(Color.Black.copy(alpha = 0.5f)))   // the dim comes and goes with it
        val border = paletteColor(Palette.BORDER)
        Box(Modifier.width(width).fillMaxHeight().graphicsLayer { translationX = slide.value * size.width }
            .drawBehind {
                drawRect(Brush.horizontalGradient(listOf(Color.Black.copy(alpha = 0.26f), Color.Transparent), size.width, size.width + 48.dp.toPx()), Offset(size.width, 0f), Size(48.dp.toPx(), size.height))
            }
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .drawBehind { drawRect(border, Offset(size.width - 1.dp.toPx(), 0f), Size(1.dp.toPx(), size.height)) }) {
            CompositionLocalProvider(LocalDensity provides Density(density.density * zoom.toFloat(), density.fontScale)) {
                Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                    Column {
                        MenuHead()
                        MenuList(features, qobuz, tidal, MenuKept.history.value, onItem = onItem)
                    }
                }
            }
        }
    }
}

/** Mallard's mark and name (Young Serif, 20). */
@Composable
private fun MenuHead() {
    Row(Modifier.fillMaxWidth().padding(start = 14.dp, top = 14.dp, end = 14.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.parity("menu.brand"), verticalAlignment = Alignment.CenterVertically) {
            Image(painterResource(R.drawable.menu_brand), contentDescription = null, modifier = Modifier.size(30.dp))
            Spacer(Modifier.width(10.dp))
            Text("Mallard", color = MaterialTheme.colorScheme.onSurface, fontFamily = youngSerif, fontSize = 20.sp, lineHeight = 28.sp, maxLines = 1)
        }
    }
}

/**
 * The list, as the web app's menu (public/index.html), in the owner's order (bug-list item 39): the services, Smart Picks,
 * Bookmarks, Tags (owner, 2 Dec), Listening History, Pitchfork, the playlists; then what shows only when needed (Labels while on, Merged albums once an
 * album is), Apps and Radio; under the line Rescan library (item 162: Lyrion's everyday scan, then Mallard's library) and Settings. Home, Random albums and Favourites are Home's and the bottom bar's; Import
 * a playlist is at the Playlists screen's top right; the Shelf is the bottom bar's (item 37).
 */
@Composable
private fun MenuList(features: Features, qobuz: String?, tidal: String?, history: Boolean, onItem: (String) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(start = 8.dp, top = 4.dp, end = 8.dp, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        OfflineRow()
        MenuSep()
        if (qobuz != null) MenuItem(Modifier.clip(ITEM).clickable { onItem("qobuz") }, R.drawable.mn_qobuz, qobuz)
        if (tidal != null) MenuItem(Modifier.clip(ITEM).clickable { onItem("tidal") }, R.drawable.mn_tidal, tidal)
        if (features.on("smartPicks")) MenuItem(Modifier.clip(ITEM).clickable { onItem("picks") }, R.drawable.mn_picks, "Smart Picks")
        // Bookmarks, then Tags (owner, 2 Dec: under Smart Picks; items 82, 83): each a sheet over whatever is on screen
        MenuItem(Modifier.clip(ITEM).clickable { onItem("bookmarks") }, R.drawable.mn_bookmarks, "Bookmarks")
        MenuItem(Modifier.clip(ITEM).clickable { onItem("tags") }, R.drawable.mn_tags, "Tags")
        if (history) MenuItem(Modifier.clip(ITEM).clickable { onItem("history") }, R.drawable.mn_history, "Listening History")
        MenuItem(Modifier.parity("menu.pitchfork", Contract.label("menu.pitchfork")).clip(ITEM).clickable { onItem("pitchfork") }, R.drawable.mn_pitchfork, Contract.label("menu.pitchfork"))
        MenuItem(Modifier.clip(ITEM).clickable { onItem("playlists") }, R.drawable.mn_playlists, "Playlists")
        MenuItem(Modifier.clip(ITEM).clickable { onItem("liveplaylists") }, R.drawable.mn_live, "Dynamic Playlists")
        if (features.on("labels")) MenuItem(Modifier.clip(ITEM).clickable { onItem("labels") }, R.drawable.mn_labels, "Labels")
        if (features.merged) MenuItem(Modifier.clip(ITEM).clickable { onItem("merges") }, R.drawable.mn_merged, "Merged albums")
        MenuItem(Modifier.clip(ITEM).clickable { onItem("apps") }, R.drawable.mn_apps, "Apps")
        if (MenuKept.radio.value) MenuItem(Modifier.clip(ITEM).clickable { onItem("radio") }, R.drawable.np_device, "Radio")   // while Lyrion lists radio
        MenuSep()
        MenuItem(Modifier.parity("menu.rescan", Contract.label("menu.rescan")).clip(ITEM).clickable { onItem("rescan") }, R.drawable.mn_rescan, Contract.label("menu.rescan"))
        MenuItem(Modifier.parity("menu.settings", Contract.label("menu.settings")).clip(ITEM).clickable { onItem("settings") }, R.drawable.mn_settings, Contract.label("menu.settings"))
    }
}

/** Offline Mode's switch (item 174), first under the head where Mandarin has it: its icon, "Offline Mode - On/Off", the switch. */
@Composable
private fun OfflineRow() {
    val context = LocalContext.current
    val on = OfflineMode.switch.value
    Row(Modifier.parity("menu.offline", Contract.label("menu.offline")).fillMaxWidth().clip(ITEM).clickable { OfflineMode.set(context, !on) }.padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(R.drawable.mn_offline), contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(22.dp))
        Text(Menu.offlineSub(on), Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, lineHeight = 21.sp, maxLines = 1)
        OfflineSwitch(on)
    }
}

/** A line between the groups (style.css: .menu-sep, 1px of the border colour, 8 in from every side). */
@Composable
private fun MenuSep() {
    Box(Modifier.fillMaxWidth().padding(8.dp).height(1.dp).background(MaterialTheme.colorScheme.outline))
}

/** An item's shape when pressed (style.css: .menu-item, radius 10). */
private val ITEM = RoundedCornerShape(10.dp)

/** An item: its icon (22, in the brass) and its [word] (15), 12 all round, 14 between; its line under the word if it has one. */
@Composable
private fun MenuItem(modifier: Modifier, icon: Int, word: String, sub: String = "") {
    Row(modifier.padding(12.dp), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(icon), contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(22.dp))
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(word, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, lineHeight = 21.sp, maxLines = 1)
            }
            if (sub.isNotEmpty()) Text(sub, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp, lineHeight = 15.6.sp)
        }
    }
}
