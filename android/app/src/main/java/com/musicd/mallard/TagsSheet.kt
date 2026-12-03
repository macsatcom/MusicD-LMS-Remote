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
import com.musicd.mallard.client.AlbumTags
import com.musicd.mallard.client.albumTags
import com.musicd.mallard.client.artistTags
import com.musicd.mallard.client.setArtistTags
import com.musicd.mallard.client.setArtistsTags
import com.musicd.mallard.client.setTags
import com.musicd.mallard.client.setTrackTags
import com.musicd.mallard.client.tags
import com.musicd.mallard.client.trackTags
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Mallard's own tags on albums (owner, 2 Dec, bug-list item 83; the page's public/tags.js), two sheets over whichever
 * screen asked (NativeShell hosts [TagsOver] once):
 *  - an album's (its ⋯ → Tags…): its tags ticked, every other tag to tick, "+ New tag…"; each tick saved at once;
 *  - a selection's (its menu → Tags…): each tag with Add / Remove for every album chosen, "+ New tag…";
 *  - a page's (an album grid's ⋯ with nothing chosen, item 155; PageMenu): the same for every album on it — on the
 *    Library, every album its view shows, loaded or not (the server reads the view);
 *  - an artist's (their page's ⋯ → Tag this artist…), a track's (its row's Tags…) and chosen tracks' (their menu → Tags…),
 *    item 156, Roon's: tags on artists and tracks as well;
 *  - several artists' (the Artists wall's ⋯ → Tags…, or its chosen artists' Options → Tags…, item 163).
 * The list of every tag is a screen of its own (the side menu's Tags; MarksScreens.kt, item 153).
 * The server keeps them (/api/tags); core Tags says what the page says.
 */
internal object TagsAsk {
    /** [kind] "album" (its ⋯), "selection", "page", "artist", "track" or "tracks"; [offsets] the albums asked about, or a
     *  Library [view] ([count] albums); [title]/[artist] the album's (an artist's: the name; a track's: it and its album);
     *  [places] the tracks' places on the album [offsets] names. */
    class Ask(val kind: String, val offsets: List<Long>, val title: String = "", val artist: String = "",
              val view: org.json.JSONObject? = null, val count: Int = offsets.size, val places: List<Int> = emptyList(),
              val names: List<String> = emptyList())
    val ask = mutableStateOf<Ask?>(null)
    fun album(offset: Long, title: String, artist: String) { ask.value = Ask("album", listOf(offset), title, artist) }
    fun selection(offsets: List<Long>) { if (offsets.isNotEmpty()) ask.value = Ask("selection", offsets) }
    fun artist(name: String) { if (name.isNotBlank()) ask.value = Ask("artist", emptyList(), name, "Artist") }
    fun track(offset: Long, place: Int, title: String, album: String) { ask.value = Ask("track", listOf(offset), title, album, places = listOf(place)) }
    fun tracks(offset: Long, places: List<Int>) { if (places.isNotEmpty()) ask.value = Ask("tracks", listOf(offset), places = places.sorted(), count = places.size) }
    /** Several artists (item 163): [names], headed [words] (ArtistsWall.forAll / forChosen). */
    fun artists(names: List<String>, words: String) { val l = names.filter { it.isNotBlank() }; if (l.isNotEmpty()) ask.value = Ask("artists", emptyList(), words, names = l, count = l.size) }
    fun page(p: com.musicd.mallard.client.Page) { if (p.view != null || !p.offsets.isNullOrEmpty()) ask.value = Ask("page", p.offsets ?: emptyList(), view = p.view, count = p.count) }
}

/** The sheet. */
@Composable
internal fun TagsOver(client: () -> ServerClient?) {
    val a = TagsAsk.ask.value ?: return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val one = a.kind == "album" || a.kind == "artist" || a.kind == "track"
    val many = a.kind == "selection" || a.kind == "page" || a.kind == "tracks" || a.kind == "artists"
    var mine by remember(a) { mutableStateOf<Set<String>>(emptySet()) }
    var file by remember(a) { mutableStateOf<Set<String>>(emptySet()) }   // the music file's (item 157): ticked, fixed
    var all by remember(a) { mutableStateOf<List<Tag>?>(null) }
    var failed by remember(a) { mutableStateOf<String?>(null) }
    var asks by remember(a) { mutableStateOf(0) }
    var naming by remember(a) { mutableStateOf(false) }
    val seen = remember(a) { mutableListOf<String>() }
    fun close() { TagsAsk.ask.value = null }
    LaunchedEffect(a, asks) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) {
            runCatching {
                when (a.kind) {
                    "album" -> c.albumTags(a.offsets[0])
                    "artist" -> c.artistTags(a.title)
                    "track" -> c.trackTags(a.offsets[0], a.places[0])
                    else -> AlbumTags(emptyList(), c.tags())
                }
            }
        }.fold({ t -> mine = t.mine.map { it.lowercase() }.toSet(); file = t.file.map { it.lowercase() }.toSet(); all = Tags.keep(seen, t.all); failed = null },
            { failed = Failure.said(it, "no answer") })
    }
    fun change(add: List<String>, remove: List<String>, name: String) {
        val c = client() ?: return
        scope.launch {
            // How many the server tagged (a page's view is counted there): what it says.
            withContext(Dispatchers.IO) { runCatching { when (a.kind) {
                "artist" -> c.setArtistTags(a.title, add, remove)
                "artists" -> c.setArtistsTags(a.names, add, remove)
                "track", "tracks" -> c.setTrackTags(a.offsets[0], a.places, add, remove)
                else -> c.setTags(a.offsets, add, remove, a.view)
            } } }.fold({ j ->
                val n = j.optInt("count", a.count)
                if (many) setupToast(context, (if (add.isNotEmpty()) "Tagged " else "Untagged ") + (when (a.kind) { "tracks" -> Tags.tracks(n); "artists" -> com.musicd.mallard.client.ArtistsWall.say(n); else -> Tags.albums(n) }) + " “$name”"); asks++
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
        if (many) Text(when (a.kind) { "page" -> Tags.forPage(a.count); "tracks" -> Tags.forTracks(a.places.size); "artists" -> a.title; else -> Tags.forChosen(a.offsets.size) }, Modifier.padding(start = 4.dp, bottom = 10.dp), color = paletteColor(Palette.TEXT_DIM), fontSize = 13.sp, lineHeight = 18.sp)
        if (one || many) {
            Text("+  " + Tags.NEW + "…", Modifier.fillMaxWidth().clickable { naming = true }.padding(horizontal = 4.dp, vertical = 12.dp),
                color = MaterialTheme.colorScheme.secondary, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
            HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        }
        val got = all
        when {
            failed != null && got == null -> Text("Couldn't read the tags: $failed", Modifier.padding(vertical = 12.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)
            got == null -> {}
            got.isEmpty() -> Text(when (a.kind) { "album" -> Tags.EMPTY_ALBUM; "artist" -> Tags.EMPTY_ARTIST; "track" -> Tags.EMPTY_TRACK; else -> Tags.EMPTY_SELECTION }, Modifier.padding(horizontal = 4.dp, vertical = 12.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, lineHeight = 20.sp)
            else -> got.forEach { t ->
                val on = t.name.lowercase() in mine
                val fixed = t.name.lowercase() in file
                Row(Modifier.fillMaxWidth().then(if (one && !fixed) Modifier.clickable { change(if (on) emptyList() else listOf(t.name), if (on) listOf(t.name) else emptyList(), t.name) } else Modifier),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (one) Checkbox(on, enabled = !fixed, onCheckedChange = { change(if (it) listOf(t.name) else emptyList(), if (it) emptyList() else listOf(t.name), t.name) },
                        colors = CheckboxDefaults.colors(checkedColor = MaterialTheme.colorScheme.primary, checkmarkColor = MaterialTheme.colorScheme.onPrimary))
                    Column(Modifier.weight(1f).padding(horizontal = 4.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(t.name, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
                        Text(Tags.rowWords(t, fixed), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.5.sp, lineHeight = 17.sp)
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
