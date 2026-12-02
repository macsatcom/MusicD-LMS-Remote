package com.musicd.mallard

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.LibraryView
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.Tag
import com.musicd.mallard.client.Tags
import com.musicd.mallard.client.albumTags
import com.musicd.mallard.client.deleteTag
import com.musicd.mallard.client.renameTag
import com.musicd.mallard.client.setTags
import com.musicd.mallard.client.tags
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Mallard's own tags on albums (owner, 2 Dec, bug-list item 83; the page's public/tags.js), three sheets over whichever
 * screen asked (NativeShell hosts [TagsOver] once):
 *  - an album's (its ⋯ → Tags…): its tags ticked, every other tag to tick, "+ New tag…"; each tick saved at once;
 *  - a selection's (its menu → Tags…): each tag with Add / Remove for every album chosen, "+ New tag…";
 *  - the list (the side menu's Tags row, under Smart Picks and Bookmarks): each tag and its count — a tap opens
 *    the Library on it, Rename (into another tag merges them) and Delete beside.
 * The server keeps them (/api/tags); core Tags says what the page says.
 */
internal object TagsAsk {
    /** [kind] "album" (its ⋯), "selection" or "list"; [offsets] the albums asked about; [title]/[artist] the album's. */
    class Ask(val kind: String, val offsets: List<Long>, val title: String = "", val artist: String = "")
    val ask = mutableStateOf<Ask?>(null)
    fun album(offset: Long, title: String, artist: String) { ask.value = Ask("album", listOf(offset), title, artist) }
    fun selection(offsets: List<Long>) { if (offsets.isNotEmpty()) ask.value = Ask("selection", offsets) }
    fun list() { ask.value = Ask("list", emptyList()) }
    /** The side menu's Bookmarks (owner, 2 Dec): the Library's bookmarks sheet over whatever is on screen. */
    val bookmarks = mutableStateOf(false)
}

/** The bookmarks sheet from the side menu: "Bookmark this view" is the Library's view as last kept; a bookmark opens the Library. */
@Composable
internal fun BookmarksOver(client: () -> ServerClient?, view: () -> String, onLibrary: (LibraryView) -> Unit) {
    if (!TagsAsk.bookmarks.value) return
    BookmarksSheet(LibraryView.parse(view()), client, onOpen = { v -> TagsAsk.bookmarks.value = false; onLibrary(v.copy(prefix = "")) }, onClose = { TagsAsk.bookmarks.value = false })
}

/** The sheet; [onLibrary] opens the Library on a view (the list's tap). */
@Composable
internal fun TagsOver(client: () -> ServerClient?, onLibrary: (LibraryView) -> Unit) {
    val a = TagsAsk.ask.value ?: return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val one = a.kind == "album"
    val many = a.kind == "selection"
    var mine by remember(a) { mutableStateOf<Set<String>>(emptySet()) }
    var all by remember(a) { mutableStateOf<List<Tag>?>(null) }
    var failed by remember(a) { mutableStateOf<String?>(null) }
    var asks by remember(a) { mutableStateOf(0) }
    var naming by remember(a) { mutableStateOf(false) }
    var renaming by remember(a) { mutableStateOf<Tag?>(null) }
    var deleting by remember(a) { mutableStateOf<Tag?>(null) }
    val seen = remember(a) { mutableListOf<String>() }
    fun close() { TagsAsk.ask.value = null }
    LaunchedEffect(a, asks) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) {
            runCatching { if (one) c.albumTags(a.offsets[0]).let { it.mine to it.all } else emptyList<String>() to c.tags() }
        }.fold({ (m, l) -> mine = m.map { it.lowercase() }.toSet(); all = Tags.keep(seen, l); failed = null },
            { failed = Failure.said(it, "no answer") })
    }
    fun write(said: String?, call: (ServerClient) -> Any) {
        val c = client() ?: return
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { call(c) } }.fold({ said?.let { setupToast(context, it) }; asks++ }, { setupToast(context, Failure.said(it, "Couldn't reach the server")) })
        }
    }
    fun change(add: List<String>, remove: List<String>, name: String) =
        write(if (many) (if (add.isNotEmpty()) "Tagged " else "Untagged ") + Tags.albums(a.offsets.size) + " “$name”" else null) { it.setTags(a.offsets, add, remove) }
    SheetPanel(onClose = ::close, head = {
        SheetTitle(Tags.TITLE, Modifier)
        SheetClose(Modifier.clip(CircleShape).clickable(onClick = ::close))
    }, foot = null) {
        if (one) Column(Modifier.padding(start = 4.dp, bottom = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(a.title, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
            if (a.artist.isNotEmpty()) Text(a.artist, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.5.sp, lineHeight = 17.sp)
        }
        if (many) Text("For the " + Tags.albums(a.offsets.size) + " you chose", Modifier.padding(start = 4.dp, bottom = 10.dp), color = paletteColor(Palette.TEXT_DIM), fontSize = 13.sp, lineHeight = 18.sp)
        if (one || many) {
            Text("+  " + Tags.NEW + "…", Modifier.fillMaxWidth().clickable { naming = true }.padding(horizontal = 4.dp, vertical = 12.dp),
                color = MaterialTheme.colorScheme.secondary, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
            HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        }
        val got = all
        when {
            failed != null && got == null -> Text("Couldn't read the tags: $failed", Modifier.padding(vertical = 12.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)
            got == null -> {}
            got.isEmpty() -> Text(if (one) Tags.EMPTY_ALBUM else if (many) Tags.EMPTY_SELECTION else Tags.EMPTY_LIST, Modifier.padding(horizontal = 4.dp, vertical = 12.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, lineHeight = 20.sp)
            else -> got.forEach { t ->
                val on = t.name.lowercase() in mine
                Row(Modifier.fillMaxWidth().then(if (one) Modifier.clickable { change(if (on) emptyList() else listOf(t.name), if (on) listOf(t.name) else emptyList(), t.name) } else Modifier),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (one) Checkbox(on, onCheckedChange = { change(if (it) listOf(t.name) else emptyList(), if (it) emptyList() else listOf(t.name), t.name) },
                        colors = CheckboxDefaults.colors(checkedColor = MaterialTheme.colorScheme.primary, checkmarkColor = MaterialTheme.colorScheme.onPrimary))
                    Column(Modifier.weight(1f).then(if (!one && !many) Modifier.clickable { close(); onLibrary(Tags.view(t.name)) } else Modifier).padding(horizontal = 4.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(t.name, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
                        Text(Tags.albums(t.count), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.5.sp, lineHeight = 17.sp)
                    }
                    if (many) { SmallPill("Add", MaterialTheme.colorScheme.onSurfaceVariant) { change(listOf(t.name), emptyList(), t.name) }; SmallPill("Remove", MaterialTheme.colorScheme.onSurfaceVariant) { change(emptyList(), listOf(t.name), t.name) } }
                    if (!one && !many) { SmallPill("Rename", MaterialTheme.colorScheme.onSurfaceVariant) { renaming = t }; SmallPill("Delete", MaterialTheme.colorScheme.error) { deleting = t } }
                }
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            }
        }
    }
    if (naming) NameDialog(Tags.NEW, "", ok = "Add", onCancel = { naming = false }) { n ->
        naming = false
        val name = Tags.clean(n)
        if (name.isEmpty()) setupToast(context, "Give it a name first") else change(listOf(name), emptyList(), name)
    }
    renaming?.let { t ->
        NameDialog("Rename the tag “${t.name}”", t.name, onCancel = { renaming = null }) { n ->
            renaming = null
            val name = Tags.clean(n)
            if (name.isNotEmpty() && name != t.name) write(null) { it.renameTag(t.name, name) }
        }
    }
    deleting?.let { t ->
        AlertDialog(onDismissRequest = { deleting = null }, text = { Text("Delete the tag “${t.name}” from ${Tags.albums(t.count)}? The albums stay where they are.") },
            confirmButton = { TextButton(onClick = { deleting = null; write(null) { it.deleteTag(t.name) } }) { Text("Delete", color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } })
    }
}
