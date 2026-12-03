package com.musicd.mallard

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Bookmark
import com.musicd.mallard.client.Bookmarks
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.LibraryView
import com.musicd.mallard.client.Marks
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.Tag
import com.musicd.mallard.client.Tags
import com.musicd.mallard.client.WallPrefs
import com.musicd.mallard.client.bookmarks
import com.musicd.mallard.client.deleteBookmark
import com.musicd.mallard.client.deleteTag
import com.musicd.mallard.client.markCovers
import com.musicd.mallard.client.renameTag
import com.musicd.mallard.client.saveBookmark
import com.musicd.mallard.client.tags
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

/*
 * Bookmarks and Tags as SCREENS (owner, 3 Dec, bug-list item 153: "like album grid screens", the rows kept, a small
 * cover at the far left of each from the first four albums of the bookmark or tag; the page's public/marks-screen.js).
 * Each is a screen as Playlists is (CollectionFrame, the serif heading), its rows the sheets' were — a bookmark's name
 * and view, a tag's name and count, Rename and Delete — with a 2 × 2 of the first four albums its view shows, asked of
 * the Library wall itself (core Marks). The side menu opens both; the Library's bookmark button opens Bookmarks over it.
 */

/** What the screens last showed: drawn at once when opened again, then asked again behind (bug-list item 56). */
private object MarksKept {
    @Volatile var bookmarks: List<Bookmark>? = null
    @Volatile var tags: List<Tag>? = null
    val covers = ConcurrentHashMap<String, List<String>>()
    /** Three covers asked at a time: a long list of tags must not stand in front of everything else the screen asks. */
    val gate = Semaphore(3)
}

/** A row's 2 × 2: as last seen at once, then asked again. */
@Composable
private fun MarkCover(view: LibraryView, client: () -> ServerClient?) {
    val path = remember(view) { Marks.path(view) }
    var keys by remember(path) { mutableStateOf(MarksKept.covers[path].orEmpty()) }
    LaunchedEffect(path) {
        val c = client() ?: return@LaunchedEffect
        val got = withContext(Dispatchers.IO) { MarksKept.gate.withPermit { runCatching { c.markCovers(view) }.getOrNull() } } ?: return@LaunchedEffect
        MarksKept.covers[path] = got
        if (got != keys) keys = got
    }
    CoverMosaic(keys, 56.dp, client)
}

/** A row: the cover, its name and line (a tap opens it), then Rename and Delete. */
@Composable
private fun MarkRow(view: LibraryView, name: String, sub: String, client: () -> ServerClient?, tag: String, onOpen: () -> Unit, onRename: () -> Unit, onDelete: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(Modifier.parity(tag).weight(1f).clip(RoundedCornerShape(10.dp)).clickable(onClick = onOpen), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            MarkCover(view, client)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(name, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, fontWeight = FontWeight.W600, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(sub, color = paletteColor(Palette.TEXT_DIM), fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            SmallPill("Rename", MaterialTheme.colorScheme.onSurfaceVariant, onRename)
            SmallPill("Delete", MaterialTheme.colorScheme.error, onDelete)
        }
    }
}

/** The screen's list: its heading, [top] under it, then each row with a hairline between. */
private fun <T> LazyListScope.marks(title: String, top: (@Composable () -> Unit)?, rows: List<T>?, failed: String?, empty: String, row: @Composable (T) -> Unit) {
    item { WallHead(title, WallPrefs(), (failed?.takeIf { rows == null } ?: if (rows != null && rows.isEmpty()) empty else null)?.let { it to (failed != null && rows == null) }) }
    if (top != null) item { top() }
    if (rows == null && failed == null) item { ListNote("Loading…") }
    itemsIndexed(rows.orEmpty()) { i, r ->
        row(r)
        if (i < rows!!.lastIndex) HorizontalDivider(color = paletteColor(Palette.PANEL_HAIRLINE))
    }
}

/** The Library's bookmarks: "Bookmark this view" (the Library's view as last kept), then each bookmark; a tap opens the Library. */
@Composable
internal fun BookmarksScreen(zoneId: String, client: () -> ServerClient?, nav: CollectionNav, onLibrary: (LibraryView) -> Unit) {
    val scope = rememberCoroutineScope()
    val toast = rememberToast()
    val view = remember { LibraryView.parse(NativeShell.libraryView) }
    var rows by remember { mutableStateOf(MarksKept.bookmarks) }
    var failed by remember { mutableStateOf<String?>(null) }
    var asks by remember { mutableStateOf(0) }
    var adding by remember { mutableStateOf(false) }
    var renaming by remember { mutableStateOf<Bookmark?>(null) }
    var deleting by remember { mutableStateOf<Bookmark?>(null) }
    LaunchedEffect(asks) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { c.bookmarks() } }.fold({ if (it != rows) rows = it; MarksKept.bookmarks = it; failed = null }, { failed = Failure.said(it, "no answer") })
    }
    fun write(said: String?, call: (ServerClient) -> JSONObject) {
        val c = client() ?: return
        scope.launch { withContext(Dispatchers.IO) { runCatching { call(c) } }.fold({ said?.let(toast); asks++ }, { toast(Failure.said(it, "Couldn't reach the server")) }) }
    }
    CollectionFrame(zoneId, client, nav) {
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp), contentPadding = PaddingValues(top = 64.dp, bottom = 176.dp)) {
            marks(Bookmarks.TITLE, top = {
                Column(Modifier.parity("library.bookmarks-add").fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { adding = true }.padding(vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(Bookmarks.ADD, color = MaterialTheme.colorScheme.secondary, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
                    Text(Bookmarks.summary(view), color = paletteColor(Palette.TEXT_DIM), fontSize = 13.sp, lineHeight = 17.sp)
                }
                HorizontalDivider(color = paletteColor(Palette.PANEL_HAIRLINE))
            }, rows = rows, failed = failed?.let { "Couldn't read your bookmarks: $it" }, empty = Bookmarks.EMPTY) { b ->
                MarkRow(b.view, b.name, Bookmarks.summary(b.view), client, "library.bookmark", onOpen = { onLibrary(b.view) }, onRename = { renaming = b }, onDelete = { deleting = b })
            }
        }
    }
    if (adding) NameDialog("Name this bookmark", Bookmarks.summary(view), onCancel = { adding = false }) { n ->
        adding = false
        if (n.isBlank()) toast("Give it a name first") else write("Bookmarked “${n.trim()}”") { it.saveBookmark(Bookmarks.body(n.trim(), view)) }
    }
    renaming?.let { b ->
        NameDialog("Rename this bookmark", b.name, onCancel = { renaming = null }) { n ->
            renaming = null
            if (n.isNotBlank() && n.trim() != b.name) write(null) { it.saveBookmark(Bookmarks.body(n.trim(), b.view, b.id)) }
        }
    }
    deleting?.let { b ->
        AlertDialog(onDismissRequest = { deleting = null }, text = { Text("Delete the bookmark “${b.name}”? The albums stay where they are.") },
            confirmButton = { TextButton(onClick = { deleting = null; write(null) { it.deleteBookmark(b.id) } }) { Text("Delete", color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } })
    }
}

/** Every tag and how many albums wear it; a tap opens the Library on it, Rename (into another tag merges them) and Delete beside. */
@Composable
internal fun TagsScreen(zoneId: String, client: () -> ServerClient?, nav: CollectionNav, onLibrary: (LibraryView) -> Unit) {
    val scope = rememberCoroutineScope()
    val toast = rememberToast()
    var rows by remember { mutableStateOf(MarksKept.tags) }
    var failed by remember { mutableStateOf<String?>(null) }
    var asks by remember { mutableStateOf(0) }
    var renaming by remember { mutableStateOf<Tag?>(null) }
    var deleting by remember { mutableStateOf<Tag?>(null) }
    LaunchedEffect(asks) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { c.tags() } }.fold({ if (it != rows) rows = it; MarksKept.tags = it; failed = null }, { failed = Failure.said(it, "no answer") })
    }
    fun write(call: (ServerClient) -> JSONObject) {
        val c = client() ?: return
        scope.launch { withContext(Dispatchers.IO) { runCatching { call(c) } }.fold({ asks++ }, { toast(Failure.said(it, "Couldn't reach the server")); asks++ }) }
    }
    CollectionFrame(zoneId, client, nav) {
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp), contentPadding = PaddingValues(top = 64.dp, bottom = 176.dp)) {
            marks(Tags.TITLE, top = null, rows = rows, failed = failed?.let { "Couldn't read the tags: $it" }, empty = Tags.EMPTY_LIST) { t ->
                MarkRow(Tags.view(t.name), t.name, Tags.albums(t.count), client, "tags.row", onOpen = { onLibrary(Tags.view(t.name)) }, onRename = { renaming = t }, onDelete = { deleting = t })
            }
        }
    }
    renaming?.let { t ->
        NameDialog("Rename the tag “${t.name}”", t.name, onCancel = { renaming = null }) { n ->
            renaming = null
            val name = Tags.clean(n)
            if (name.isNotEmpty() && name != t.name) write { it.renameTag(t.name, name) }
        }
    }
    deleting?.let { t ->
        AlertDialog(onDismissRequest = { deleting = null }, text = { Text("Delete the tag “${t.name}” from ${Tags.albums(t.count)}? The albums stay where they are.") },
            confirmButton = { TextButton(onClick = { deleting = null; write { it.deleteTag(t.name) } }) { Text("Delete", color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } })
    }
}

/** A small outlined pill (the page's .bm-act; the Tags sheets' too). */
@Composable
internal fun SmallPill(word: String, colour: Color, onTap: () -> Unit) {
    Text(word, Modifier.clip(RoundedCornerShape(999.dp)).border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(999.dp)).clickable(onClick = onTap)
        .padding(horizontal = 12.dp, vertical = 5.dp), color = colour, fontSize = 12.5.sp, lineHeight = 17.sp)
}
