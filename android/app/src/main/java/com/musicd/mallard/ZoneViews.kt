package com.musicd.mallard

import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/*
 * Group zones and Device power INSIDE the zone picker (owner, 5 Dec, item 214: "They popup in the same position as the
 * selector. Tap group zone and the zone selector changes to the group zone popup. Same for power popup"), drawn as the
 * page's (public/zone-views.js, zone-views.css): Back and the view's title, the rows, a foot of pill buttons. Against
 * Lyrion's own model: a group is LMS's sync group (one player's queue heard on several), power each player's own on/off.
 */

private fun toast(context: Context, text: String) = Toast.makeText(context, text, Toast.LENGTH_SHORT).show()

private data class Other(val id: String, val name: String)
private data class PowerRow(val id: String, val name: String, val on: Boolean?)

/** A view's head (.zp-head): Back, a 30 circle with a brass chevron on the raised ground and a brass edge; the title in small capitals. */
@Composable
private fun ZpHead(title: String, back: Modifier, titleMod: Modifier, onBack: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Box(back.size(30.dp).clip(CircleShape).background(paletteColor(Palette.BG_ELEV)).border(1.dp, paletteColor(Palette.GLASS_EDGE), CircleShape)
            .clickable(onClick = onBack), contentAlignment = Alignment.Center) {
            Icon(painterResource(R.drawable.np_back), contentDescription = null, tint = paletteColor(Palette.ACCENT_TEXT), modifier = Modifier.size(16.dp))
        }
        Text(title.uppercase(), titleMod, fontSize = 11.sp, lineHeight = 15.sp, letterSpacing = 0.08.em, color = paletteColor(Palette.TEXT_FAINT))
    }
}

/** The small print (.zp-note): 11.5, faint. */
@Composable
private fun ZpNote(text: String, modifier: Modifier = Modifier) {
    Text(text, modifier.padding(start = 8.dp, end = 8.dp, top = 8.dp), color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.5.sp, lineHeight = 16.7.sp)
}

/** The foot (.zp-foot): a hairline, then its pill buttons 6 apart. */
@Composable
private fun ZpFoot(content: @Composable RowScope.() -> Unit) {
    Box(Modifier.padding(top = 8.dp).fillMaxWidth().height(1.dp).background(paletteColor(Palette.PANEL_HAIRLINE)))
    Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, top = 10.dp, bottom = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), content = content)
}

/** A foot button (.zp-btn): a pill 36 tall, 13/600; [primary] brass with the ground's ink, the rest the raised ground with a brass edge. */
@Composable
private fun RowScope.ZpButton(word: String, primary: Boolean, enabled: Boolean, modifier: Modifier, onClick: () -> Unit) {
    Box(modifier.weight(1f).defaultMinSize(minHeight = 36.dp).clip(CircleShape)
        .background(paletteColor(if (primary) Palette.ACCENT else Palette.BG_ELEV))
        .border(1.dp, paletteColor(if (primary) Palette.ACCENT else Palette.GLASS_EDGE), CircleShape)
        .clickable(enabled = enabled, onClick = onClick).alpha(if (enabled) 1f else 0.55f), contentAlignment = Alignment.Center) {
        Text(word, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600, maxLines = 1,
            color = paletteColor(if (primary) Palette.ON_ACCENT else Palette.TEXT))
    }
}

private val ROW = RoundedCornerShape(8.dp)

/** A player's row (.zp-row): 15, corners of 8; ticked, brass and bold on the soft brass, its box filled brass with the tick. */
@Composable
private fun GroupRow(modifier: Modifier, name: String, on: Boolean, note: String) {
    val ink = paletteColor(if (on) Palette.ACCENT_TEXT else Palette.TEXT)
    Row(modifier.fillMaxWidth().background(if (on) paletteColor(Palette.ACCENT_SOFT) else Color.Transparent).padding(horizontal = 10.dp, vertical = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        val box = RoundedCornerShape(6.dp)
        Box(Modifier.size(20.dp).clip(box).background(if (on) paletteColor(Palette.ACCENT) else Color.Transparent)
            .border(1.5.dp, paletteColor(if (on) Palette.ACCENT else Palette.TEXT_FAINT), box), contentAlignment = Alignment.Center) {
            if (on) Icon(painterResource(R.drawable.dv_tick), contentDescription = null, tint = paletteColor(Palette.ON_ACCENT), modifier = Modifier.size(13.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(name, color = ink, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = if (on) FontWeight.W600 else FontWeight.W400, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (note.isNotEmpty()) Text(note, Modifier.parity("group.row-note"), color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, lineHeight = 16.sp)
        }
    }
}

/**
 * Group zones with [zoneId] ([roomName] said under the title): a row for every other player, ticked when it is in
 * [zoneId]'s sync group (it plays what [zoneId] plays). Apply joins the newly ticked to [zoneId]'s group and takes the
 * unticked out of it, one LMS call each; [zoneId] itself keeps playing. [scope] outlives the menu. [onDone] is told
 * whether anything changed.
 */
@Composable
internal fun ColumnScope.GroupView(zoneId: String, roomName: String?, client: () -> ServerClient?, scope: CoroutineScope, onBack: () -> Unit, onDone: (Boolean) -> Unit) {
    val context = LocalContext.current
    var others by remember { mutableStateOf<List<Other>?>(null) }
    var members by remember { mutableStateOf(emptySet<String>()) }
    var picked by remember { mutableStateOf(emptySet<String>()) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(zoneId) {
        val c = client()
        val j = if (c == null) null else withContext(Dispatchers.IO) { runCatching { c.playerSettings(zoneId) }.getOrNull() }
        val sync = j?.optJSONObject("sync")
        val o = sync?.optJSONArray("others")
        others = if (o == null) emptyList() else (0 until o.length()).mapNotNull { o.optJSONObject(it) }.map { Other(it.optString("id"), it.optString("name")) }.filter { it.id.isNotEmpty() }
        val m = sync?.optJSONArray("members")
        members = if (m == null) emptySet() else (0 until m.length()).map { m.optString(it) }.filter { it.isNotEmpty() }.toSet()
        picked = members
    }
    ZpHead("Group zones", Modifier.parity("group.close", Contract.label("group.close")), Modifier.parity("group.title"), onBack)
    if (!roomName.isNullOrEmpty()) Text(buildAnnotatedString {
        append("With ")
        withStyle(SpanStyle(color = paletteColor(Palette.ACCENT_TEXT), fontWeight = FontWeight.W600)) { append(roomName) }
    }, Modifier.padding(start = 8.dp, end = 8.dp, bottom = 8.dp), color = paletteColor(Palette.TEXT), fontSize = 13.sp, lineHeight = 18.sp)
    val list = others
    if (list == null) { ZpNote("Loading…"); return }
    if (list.isEmpty()) ZpNote("There are no other players to group with.", Modifier.parity("group.empty"))
    else {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            for (o in list) {
                val on = o.id in picked
                GroupRow(Modifier.parity("group.row", Contract.label("group.row", 0, o.name)).clip(ROW).clickable(enabled = !busy) {
                    picked = if (on) picked - o.id else picked + o.id
                }, o.name, on, if (o.id in members) "In this group" else "")
            }
        }
        ZpNote("Grouped players play the same music in sync. Each keeps its own volume.", Modifier.parity("group.limit"))
    }
    ZpFoot {
        ZpButton(Contract.label("group.cancel"), false, !busy, Modifier.parity("group.cancel", Contract.label("group.cancel")), onBack)
        ZpButton(Contract.label("group.apply"), true, !busy, Modifier.parity("group.apply", Contract.label("group.apply"))) {
            val join = picked - members
            val leave = members - picked
            val c = client()
            if ((join.isEmpty() && leave.isEmpty()) || c == null) onDone(false) else scope.launch {
                busy = true
                val failed = withContext(Dispatchers.IO) {
                    runCatching {
                        for (id in leave) c.playerSync(id, null)
                        for (id in join) c.playerSync(id, zoneId)
                    }.exceptionOrNull()
                }
                busy = false
                if (failed != null) { toast(context, failed.message ?: "Couldn't change the group"); return@launch }
                toast(context, "Players updated")
                onDone(true)
            }
        }
    }
}

/**
 * Device power: each room with its power (LMS's own), a round button lit while on; a tap switches it, and the list is
 * read again a moment later, so the states are the players', not what was asked.
 */
@Composable
internal fun ColumnScope.PowerView(client: () -> ServerClient?, onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var all by remember { mutableStateOf<List<PowerRow>?>(null) }
    var reads by remember { mutableStateOf(0) }
    LaunchedEffect(reads) {
        val c = client()
        all = (if (c == null) null else withContext(Dispatchers.IO) {
            runCatching {
                c.rooms().map { r -> PowerRow(r.id, r.name, runCatching { c.playerSettings(r.id) }.getOrNull()?.let { j -> if (j.isNull("power")) null else j.optBoolean("power") }) }
            }.getOrNull()
        }) ?: all ?: emptyList()
    }
    ZpHead("Device power", Modifier.parity("device-power.close", Contract.label("device-power.close")), Modifier.parity("device-power.title"), onBack)
    val list = all
    if (list == null) ZpNote("Loading…")
    else if (list.isEmpty()) ZpNote("No players found.", Modifier.parity("device-power.empty"))
    else Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        for (p in list) {
            val lit = p.on == true
            Row(Modifier.parity("device-power.control").fillMaxWidth().padding(horizontal = 10.dp, vertical = 7.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(p.name, color = paletteColor(Palette.TEXT), fontSize = 15.sp, lineHeight = 20.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(when (p.on) { true -> "On"; false -> "Off"; null -> "Unknown" }, color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, lineHeight = 16.sp)
                }
                Box(Modifier.parity("device-power.standby", Contract.label("device-power.standby", if (lit) 1 else 0, p.name)).size(34.dp).clip(CircleShape)
                    .background(if (lit) paletteColor(Palette.ACCENT) else Color.Transparent)
                    .border(1.dp, paletteColor(if (lit) Palette.ACCENT else Palette.BORDER), CircleShape)
                    .clickable {
                        val c = client() ?: return@clickable
                        scope.launch {
                            val failed = withContext(Dispatchers.IO) { runCatching { c.power(p.id, !lit) }.exceptionOrNull() }
                            if (failed != null) toast(context, failed.message ?: "Couldn't reach the server")
                            delay(600); reads++
                        }
                    }, contentAlignment = Alignment.Center) {
                    Icon(painterResource(R.drawable.mn_power), contentDescription = null, tint = paletteColor(if (lit) Palette.ON_ACCENT else Palette.TEXT_FAINT), modifier = Modifier.size(17.dp))
                }
            }
        }
    }
    ZpFoot { ZpButton(Contract.label("device-power.done"), true, true, Modifier.parity("device-power.done", Contract.label("device-power.done")), onBack) }
}
