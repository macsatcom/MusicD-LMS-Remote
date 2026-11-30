package com.musicd.mallard

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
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
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.Pick
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.SmartWhy
import com.musicd.mallard.client.Tune
import com.musicd.mallard.client.TuneView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt
import java.text.DateFormat
import java.util.Date

/*
 * Smart Picks' Tune (owner, 2026-11-30: "implement the weighting Tune options", Rouen's): the web's
 * public/smart-picks-tune.js in the Library's sheet (SheetPanel, as the page's openLibSheet). The whole Tune — the
 * Listening window and Adventure, five stops each; each genre and decade of the listening Never / Less / As I listen /
 * More; the artists set to More from and Never start from, each with ✕ — Reset and Save along the foot, Save rebuilding
 * today's picks. Opened from Settings → Smart Picks → Tune and from the Smart Picks screen's head. A pick's own Tune
 * (its card's Tune): the artists it came from, each More from / Never start from, saved at the tap.
 */

private val LEVELS = TuneView.LEVELS

/** The whole Tune; [onClose] when it is done with. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun TuneSheet(client: () -> ServerClient?, onClose: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var view by remember { mutableStateOf<TuneView?>(null) }
    var draft by remember { mutableStateOf(Tune.DEFAULT) }
    var saving by remember { mutableStateOf(false) }
    fun toast(s: String) = Toast.makeText(context, s, Toast.LENGTH_SHORT).show()
    LaunchedEffect(Unit) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { c.smartTune() } }
            .onSuccess { view = it; draft = it.tune }.onFailure { toast("Couldn't read Tune: " + Failure.said(it, "no answer")); onClose() }
    }
    SheetPanel(onClose, head = {
        SheetTitle("Tune Smart Picks", Modifier)
        SheetClose(Modifier.clip(CircleShape).clickable(onClick = onClose))
    }, foot = {
        val pad = PaddingValues(horizontal = 14.dp, vertical = 9.dp)
        Button(onClick = { draft = Tune.DEFAULT; toast("Back to “As I listen”. Save to keep it.") }, colors = footColors(false), contentPadding = pad,
            modifier = Modifier.weight(1f).defaultMinSize(minHeight = 40.dp)) { Text("Reset", fontSize = 13.sp, fontWeight = FontWeight.W700) }
        Button(onClick = {
            val c = client() ?: return@Button
            saving = true
            scope.launch {
                val r = withContext(Dispatchers.IO) { runCatching { c.saveSmartTune(draft) } }
                saving = false
                r.onSuccess { toast(it.note ?: "Saved. Today's picks are being rebuilt — they appear in a minute or two."); onClose() }
                    .onFailure { toast("Couldn't save: " + Failure.said(it, "no answer")) }
            }
        }, enabled = !saving && view != null, colors = footColors(true), contentPadding = pad,
            modifier = Modifier.weight(1f).defaultMinSize(minHeight = 40.dp)) { Text("Save", fontSize = 13.sp, fontWeight = FontWeight.W700) }
    }) {
        val v = view
        if (v == null) { TuneNote("Reading…"); return@SheetPanel }
        TuneNote("Where Smart Picks starts from, and how far it goes. Left at 3 months, Far and “As I listen”, it works as it does untuned.")
        TuneSlider("Listening window", v.windows, draft.window) { draft = draft.copy(window = it) }
        TuneSlider("Adventure", v.adventures, draft.adventure) { draft = draft.copy(adventure = it) }
        for ((group, title, none) in listOf(Triple("genres", "Genres", "None yet: they come from albums played."), Triple("decades", "Decades", "None yet."))) {
            TuneLabel(title)
            val items = v.items(group, draft)
            if (items.isEmpty()) TuneNote(none)
            for (item in items) {
                Text(item.name + if (item.share > 0) "  " + (item.share * 100).roundToInt() + "%" else "", Modifier.padding(top = 6.dp, bottom = 6.dp),
                    color = MaterialTheme.colorScheme.onSurface, fontSize = 14.sp, fontWeight = FontWeight.W600)
                FlowRow(Modifier.fillMaxWidth().padding(bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(7.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    val cur = draft.level(group, item.name)
                    for ((lv, word) in LEVELS) TuneChip(word, cur == lv) { draft = draft.withLevel(group, item.name, lv) }
                }
            }
        }
        for ((which, title) in listOf("more" to "More from", "never" to "Never start from")) {
            TuneLabel(title)
            val list = if (which == "more") draft.more else draft.never
            if (list.isEmpty()) TuneNote("None. A pick's Tune button adds one.")
            for (name in list) Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(name, Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurface, fontSize = 14.sp)
                SheetClose(Modifier.clip(CircleShape).clickable { draft = draft.without(which, name) })
            }
        }
    }
}

/** [pick]'s own Tune: the artists it came from, each More from / Never start from, saved at the tap; [onAll] opens the whole Tune. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PickTuneSheet(pick: Pick, client: () -> ServerClient?, onClose: () -> Unit, onAll: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var view by remember { mutableStateOf<TuneView?>(null) }
    var busy by remember { mutableStateOf(false) }
    fun toast(s: String) = Toast.makeText(context, s, Toast.LENGTH_SHORT).show()
    LaunchedEffect(pick) {
        val c = client() ?: return@LaunchedEffect
        if (pick.seeds.isEmpty()) return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { c.smartTune(pick.seeds) } }.onSuccess { view = it }.onFailure { toast("Couldn't read this pick's starting artists: " + Failure.said(it, "no answer")) }
    }
    SheetPanel(onClose, head = {
        SheetTitle("Tune: " + pick.artist, Modifier.weight(1f))
        SheetClose(Modifier.clip(CircleShape).clickable(onClick = onClose))
    }, foot = {
        Button(onClick = onAll, colors = footColors(false), contentPadding = PaddingValues(horizontal = 14.dp, vertical = 9.dp),
            modifier = Modifier.defaultMinSize(minHeight = 40.dp)) { Text("All Tune settings", fontSize = 13.sp, fontWeight = FontWeight.W700) }
    }) {
        if (pick.seeds.isEmpty()) { TuneNote("Where this pick came from is kept from the next build on, and a stretch pick comes from no one artist. Rebuild today's picks, or use All Tune settings."); return@SheetPanel }
        val v = view
        if (v == null) { TuneNote("Reading…"); return@SheetPanel }
        TuneNote(pick.artist + " was suggested because you play " + pick.seeds.joinToString(" and ") + ". Each change rebuilds today's picks.")
        for (name in pick.seeds) {
            val state = v.states[name] ?: "none"
            Text(name, Modifier.padding(top = 10.dp, bottom = 6.dp), color = MaterialTheme.colorScheme.onSurface, fontSize = 14.sp, fontWeight = FontWeight.W600)
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(7.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                for ((asWhat, word) in listOf("more" to "More from $name", "never" to "Never start from $name")) {
                    val on = state == asWhat
                    TuneChip(word, on) {
                        val c = client() ?: return@TuneChip
                        if (busy) return@TuneChip   // one change at a time: two in flight could answer out of order
                        busy = true
                        scope.launch {
                            val r = withContext(Dispatchers.IO) { runCatching { c.smartTuneArtist(name, if (on) "none" else asWhat, pick.seeds) } }
                            busy = false
                            r.onSuccess { view = it; toast(it.note ?: "Saved. Today's picks are being rebuilt.") }.onFailure { toast("Couldn't save: " + Failure.said(it, "no answer")) }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Why these picks (Rouen's; the web's smart-picks-why.js): the last build's starting artists by genre, each with its
 * facts and what it came from, then the next in line and the numbers; the Tune it was built with at the top. Opened
 * beside Tune at the head of the Smart Picks screen.
 */
@Composable
internal fun WhySheet(client: () -> ServerClient?, onClose: () -> Unit) {
    val context = LocalContext.current
    var why by remember { mutableStateOf<SmartWhy?>(null) }
    var read by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { c.smartWhy() } }
            .onSuccess { why = it; read = true }.onFailure { Toast.makeText(context, "Couldn't read why these picks: " + Failure.said(it, "no answer"), Toast.LENGTH_SHORT).show(); onClose() }
    }
    SheetPanel(onClose, head = {
        SheetTitle("Why these picks", Modifier)
        SheetClose(Modifier.clip(CircleShape).clickable(onClick = onClose))
    }, foot = null) {
        if (!read) { TuneNote("Reading…"); return@SheetPanel }
        val w = why
        if (w == null) { TuneNote("Why these picks appears after the next build. Rebuild today's picks to see it now."); return@SheetPanel }
        TuneNote("Built " + DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(w.at)) +
            ". Smart Picks starts from these artists of yours, shared out by genre as you listen, and looks for artists near them.")
        if (w.tuned.isNotEmpty()) Text("Tuned: " + w.tuned.joinToString("; ") + ".", Modifier.padding(top = 10.dp), color = MaterialTheme.colorScheme.onSurface, fontSize = 13.sp)
        for ((group, list) in w.groups()) {
            TuneLabel(group + " · " + list.size + (if (list.size == 1) " seed" else " seeds"))
            for (seed in list) Column(Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text(seed.name, color = MaterialTheme.colorScheme.onSurface, fontSize = 14.sp, fontWeight = FontWeight.W600)
                    seed.facts().takeIf { it.isNotEmpty() }?.let { Text("  $it", color = paletteColor(Palette.TEXT_FAINT), fontSize = 14.sp) }
                }
                seed.words().takeIf { it.isNotEmpty() }?.let { WhyLine(it) }
                if (seed.albums.isNotEmpty()) WhyLine(seed.albums.joinToString(", "))
            }
        }
        if (w.left.isNotEmpty()) { TuneLabel("Next in line, not chosen today"); WhyLine(w.nextInLine()) }
        Text(w.numbersNote(), Modifier.padding(top = 16.dp), color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.5.sp, lineHeight = 17.sp)
    }
}

@Composable
private fun WhyLine(text: String) {
    Text(text, Modifier.padding(top = 2.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp, lineHeight = 17.sp)
}

/** A section's heading, as the Focus sheet's (10.5, capitals, spaced). */
@Composable
private fun TuneLabel(text: String, modifier: Modifier = Modifier.padding(top = 18.dp, bottom = 8.dp)) {
    Text(text.uppercase(), modifier, color = paletteColor(Palette.TEXT_FAINT), fontSize = 10.5.sp, lineHeight = 14.sp, fontWeight = FontWeight.W700, letterSpacing = 0.14.em)
}

@Composable
private fun TuneNote(text: String) {
    Text(text, Modifier.padding(top = 6.dp), color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.5.sp, lineHeight = 17.sp)
}

/** A five-stop slider: its name and stop over it, the two ends under it (the page's .tune-slider). */
@Composable
private fun TuneSlider(name: String, stops: List<String>, value: Int, onChange: (Int) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
        TuneLabel(name, Modifier.weight(1f).padding(top = 18.dp, bottom = 2.dp))
        Text(stops.getOrElse(value) { "" }, Modifier.padding(bottom = 2.dp), color = MaterialTheme.colorScheme.secondary, fontSize = 13.sp, fontWeight = FontWeight.W700)
    }
    Slider(value = value.toFloat(), onValueChange = { onChange(it.roundToInt().coerceIn(0, 4)) }, valueRange = 0f..4f, steps = 3,
        colors = SliderDefaults.colors(thumbColor = MaterialTheme.colorScheme.primary, activeTrackColor = MaterialTheme.colorScheme.primary))
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(stops.firstOrNull() ?: "", color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.5.sp)
        Text(stops.lastOrNull() ?: "", color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.5.sp)
    }
}

/** A chip (the page's .lib-chip): [on] in brass. */
@Composable
private fun TuneChip(label: String, on: Boolean, onTap: () -> Unit) {
    val pill = RoundedCornerShape(999.dp)
    Box(Modifier.clip(pill).background(if (on) paletteColor(Palette.ACCENT_SOFT) else paletteColor(Palette.BG_ELEV_2))
        .border(1.dp, if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline, pill)
        .clickable(onClick = onTap).padding(horizontal = 12.dp, vertical = 7.dp)) {
        Text(label, color = if (on) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.5.sp, lineHeight = 17.sp, fontWeight = FontWeight.W600)
    }
}
