package com.musicd.mallard

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.Tag
import com.musicd.mallard.client.Tags
import com.musicd.mallard.client.albumTags
import com.musicd.mallard.client.setTags
import com.musicd.mallard.client.tags
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Mallard's own tags on albums (owner, 2 Dec, bug-list item 83; the page's public/tags.js), two sheets over whichever
 * screen asked (NativeShell hosts [TagsOver] once):
 *  - an album's (its ⋯ → Tags…): its tags ticked, every other tag to tick, "+ New tag…"; each tick saved at once;
 *  - a selection's (its menu → Tags…): each tag with Add / Remove for every album chosen, "+ New tag…";
 *  - a page's (an album grid's ⋯ with nothing chosen, item 155; PageMenu): the same for every album on it — on the
 *    Library, every album its view shows, loaded or not (the server reads the view).
 * The list of every tag is a screen of its own (the side menu's Tags; MarksScreens.kt, item 153).
 * The server keeps them (/api/tags); core Tags says what the page says.
 */
internal object TagsAsk {
    /** [kind] "album" (its ⋯), "selection" or "page"; [offsets] the albums asked about, or a Library [view] ([count] albums);
     *  [title]/[artist] the album's. */
    class Ask(val kind: String, val offsets: List<Long>, val title: String = "", val artist: String = "",
              val view: org.json.JSONObject? = null, val count: Int = offsets.size)
    val ask = mutableStateOf<Ask?>(null)
    fun album(offset: Long, title: String, artist: String) { ask.value = Ask("album", listOf(offset), title, artist) }
    fun selection(offsets: List<Long>) { if (offsets.isNotEmpty()) ask.value = Ask("selection", offsets) }
    fun page(p: com.musicd.mallard.client.Page) { if (p.view != null || !p.offsets.isNullOrEmpty()) ask.value = Ask("page", p.offsets ?: emptyList(), view = p.view, count = p.count) }
}

/** The sheet. */
@Composable
internal fun TagsOver(client: () -> ServerClient?) {
    val a = TagsAsk.ask.value ?: return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val one = a.kind == "album"
    val many = a.kind == "selection" || a.kind == "page"
    var mine by remember(a) { mutableStateOf<Set<String>>(emptySet()) }
    var all by remember(a) { mutableStateOf<List<Tag>?>(null) }
    var failed by remember(a) { mutableStateOf<String?>(null) }
    var asks by remember(a) { mutableStateOf(0) }
    var naming by remember(a) { mutableStateOf(false) }
    val seen = remember(a) { mutableListOf<String>() }
    fun close() { TagsAsk.ask.value = null }
    LaunchedEffect(a, asks) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) {
            runCatching { if (one) c.albumTags(a.offsets[0]).let { it.mine to it.all } else emptyList<String>() to c.tags() }
        }.fold({ (m, l) -> mine = m.map { it.lowercase() }.toSet(); all = Tags.keep(seen, l); failed = null },
            { failed = Failure.said(it, "no answer") })
    }
    fun change(add: List<String>, remove: List<String>, name: String) {
        val c = client() ?: return
        scope.launch {
            // How many the server tagged (a page's view is counted there): what it says.
            withContext(Dispatchers.IO) { runCatching { c.setTags(a.offsets, add, remove, a.view) } }.fold({ j ->
                if (many) setupToast(context, (if (add.isNotEmpty()) "Tagged " else "Untagged ") + Tags.albums(j.optInt("count", a.count)) + " “$name”"); asks++
            }, { setupToast(context, Failure.said(it, "Couldn't reach the server")) })
        }
    }
    SheetPanel(onClose = ::close, head = {
        SheetTitle(Tags.TITLE, Modifier)
        SheetClose(Modifier.clip(CircleShape).clickable(onClick = ::close))
    }, foot = null) {
        if (one) Column(Modifier.padding(start = 4.dp, bottom = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(a.title, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
            if (a.artist.isNotEmpty()) Text(a.artist, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.5.sp, lineHeight = 17.sp)
        }
        if (many) Text(if (a.kind == "page") Tags.forPage(a.count) else Tags.forChosen(a.offsets.size), Modifier.padding(start = 4.dp, bottom = 10.dp), color = paletteColor(Palette.TEXT_DIM), fontSize = 13.sp, lineHeight = 18.sp)
        if (one || many) {
            Text("+  " + Tags.NEW + "…", Modifier.fillMaxWidth().clickable { naming = true }.padding(horizontal = 4.dp, vertical = 12.dp),
                color = MaterialTheme.colorScheme.secondary, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
            HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        }
        val got = all
        when {
            failed != null && got == null -> Text("Couldn't read the tags: $failed", Modifier.padding(vertical = 12.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)
            got == null -> {}
            got.isEmpty() -> Text(if (one) Tags.EMPTY_ALBUM else Tags.EMPTY_SELECTION, Modifier.padding(horizontal = 4.dp, vertical = 12.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, lineHeight = 20.sp)
            else -> got.forEach { t ->
                val on = t.name.lowercase() in mine
                Row(Modifier.fillMaxWidth().then(if (one) Modifier.clickable { change(if (on) emptyList() else listOf(t.name), if (on) listOf(t.name) else emptyList(), t.name) } else Modifier),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (one) Checkbox(on, onCheckedChange = { change(if (it) listOf(t.name) else emptyList(), if (it) emptyList() else listOf(t.name), t.name) },
                        colors = CheckboxDefaults.colors(checkedColor = MaterialTheme.colorScheme.primary, checkmarkColor = MaterialTheme.colorScheme.onPrimary))
                    Column(Modifier.weight(1f).padding(horizontal = 4.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(t.name, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
                        Text(Tags.albums(t.count), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.5.sp, lineHeight = 17.sp)
                    }
                    if (many) { SmallPill("Add", MaterialTheme.colorScheme.onSurfaceVariant) { change(listOf(t.name), emptyList(), t.name) }; SmallPill("Remove", MaterialTheme.colorScheme.onSurfaceVariant) { change(emptyList(), listOf(t.name), t.name) } }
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
}
