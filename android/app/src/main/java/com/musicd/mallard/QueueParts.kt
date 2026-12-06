package com.musicd.mallard

import android.graphics.BitmapFactory
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedIconButton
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.QueueMenu
import com.musicd.mallard.client.ServerClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * The Queue's head (item 193): its summary — or, selecting, how many are chosen — then Done (selecting) and the ⋯, the
 * album page's outlined disc and menu (AlbumHeadParts.kt MoreMenu), its rows from core QueueMenu, as the web page's
 * queue-edit.js. [picked] is null while not selecting; [inPlayed]: choosing among the [played] tracks (item 253).
 */
@Composable
internal fun QueueHead(summary: String, picked: Int?, upcoming: Int, onRun: (String) -> Unit, played: Int = 0, inPlayed: Boolean = false) {
    var open by remember { mutableStateOf(false) }
    val selecting = picked != null
    val rows = QueueMenu.rows(selecting, picked ?: 0, upcoming, played, inPlayed)
    Row(Modifier.fillMaxWidth().padding(top = 36.dp, bottom = 10.dp).defaultMinSize(minHeight = 42.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (picked != null) Text(QueueMenu.heading(true, picked), Modifier.parity("queue.select-title").weight(1f), fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600, color = paletteColor(Palette.MODAL_TEXT))
        else Text(summary, Modifier.parity("queue.summary").weight(1f), fontSize = 13.sp, lineHeight = 18.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        // Done: the brass pill (the web's .queue-done)
        if (selecting) Box(Modifier.parity("queue.done", Contract.label("queue.done")).height(42.dp).clip(RoundedCornerShape(999.dp)).background(paletteColor(Palette.ACCENT))
            .clickable { onRun("done") }.padding(horizontal = 18.dp), contentAlignment = Alignment.Center) {
            Text(Contract.label("queue.done"), color = paletteColor(Palette.ON_ACCENT), fontSize = 14.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600, maxLines = 1)
        }
        if (rows.isNotEmpty()) Box {
            OutlinedIconButton(onClick = { open = !open }, shape = RoundedCornerShape(999.dp), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                colors = IconButtonDefaults.outlinedIconButtonColors(contentColor = paletteColor(Palette.MODAL_TEXT)),
                modifier = Modifier.parity("queue.select-menu", Contract.label("queue.select-menu")).size(40.dp, 42.dp)) {
                Icon(painterResource(R.drawable.np_more), contentDescription = null, modifier = Modifier.size(22.dp))
            }
            DropdownMenu(expanded = open, onDismissRequest = { open = false }, shape = RoundedCornerShape(10.dp), containerColor = paletteColor(Palette.BG_ELEV_2),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline), modifier = Modifier.width(206.dp)) {
                Text(QueueMenu.heading(selecting, picked ?: 0), Modifier.padding(horizontal = 10.dp, vertical = 6.dp), fontSize = 12.sp, lineHeight = 16.sp, color = paletteColor(Palette.TEXT_FAINT))
                for (id in rows) DropdownMenuItem(text = { Text(QueueMenu.LABELS.getValue(id), fontSize = 15.sp, lineHeight = 21.sp) }, contentPadding = PaddingValues(10.dp),
                    modifier = Modifier.parity("queue.$id"), onClick = { open = false; onRun(id) })
            }
        }
    }
}

/**
 * One row of the queue: [tick] (selecting: a ring, brass with a tick when [picked]), its cover, its number on its album,
 * title and artist, its length, and [grip], the grab pad (as Home Screen settings' handle: ⠿ in 32 by 44), on every row
 * but the playing one.
 */
@Composable
internal fun QueueRow(client: () -> ServerClient?, imageKey: String?, title: String, sub: String, length: String, tick: Modifier?, picked: Boolean, trackNum: Int?, grip: Modifier?, modifier: Modifier,
                      now: Boolean = false, playing: Boolean = false, tickSpace: Boolean = false) {
    var cover by remember(imageKey) { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(imageKey) {
        val c = client() ?: return@LaunchedEffect
        if (imageKey == null) return@LaunchedEffect
        cover = withContext(Dispatchers.IO) { runCatching { c.bytes(c.imageUrl(imageKey, 120)).let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() } }.getOrNull() }
    }
    // The page's row (.queue-list li): 10 of padding round a 52 cover with corners of 3, 14 to the number, the title 15px at 600 over the rest at 12, the length 12 faint.
    Row(modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        if (tick != null) Tick(picked, tick) else if (tickSpace) Spacer(Modifier.width(28.dp))   // the playing row, selecting: its place kept
        Box(Modifier.size(52.dp).clip(RoundedCornerShape(3.dp)).background(MaterialTheme.colorScheme.surfaceVariant)) {
            cover?.let { Image(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.size(52.dp)) }
        }
        // Its number on its album (issue #345), then the disc's place, then its name (owner, 4 Dec, item 198: "Align all
        // track numbers to the track being played. Move the track name details over slightly as room for double digits
        // is needed"): every row has both places, so the numbers stand in one column, right-aligned in the width of two
        // figures, and every name starts at one place; the disc (item 196) only on the track playing; 8 between each.
        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.width(20.dp), contentAlignment = Alignment.CenterEnd) {
                if (trackNum != null) Text("$trackNum", Modifier.wrapContentWidth(Alignment.End, unbounded = true),
                    fontSize = 13.sp, lineHeight = 21.sp, color = paletteColor(Palette.TEXT_FAINT), textAlign = TextAlign.End, maxLines = 1, softWrap = false)
            }
            Box(Modifier.size(14.dp)) { if (now) NowDisc(playing, Modifier, "queue.track-playing") }
            Column(Modifier.weight(1f)) {
                Text(title, fontSize = 15.sp, lineHeight = 21.sp, fontWeight = FontWeight.W600, color = paletteColor(Palette.MODAL_TEXT), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(sub, fontSize = 12.sp, lineHeight = 17.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        Text(length, fontSize = 12.sp, lineHeight = 17.sp, color = paletteColor(Palette.TEXT_FAINT))
        if (grip != null) Grip(grip) else Spacer(Modifier.width(32.dp))   // the playing row has no pad: its length in line with the rest's
    }
}

/** The tick box (the web's .q-check): a 22 ring, filled brass with a dark tick when chosen. */
@Composable
private fun Tick(on: Boolean, modifier: Modifier) {
    val brass = paletteColor(Palette.ACCENT); val ink = paletteColor(Palette.ON_ACCENT); val faint = paletteColor(Palette.TEXT_FAINT)
    Box(modifier.size(28.dp, 44.dp), contentAlignment = Alignment.Center) {
        Box(Modifier.size(22.dp).clip(CircleShape).let { if (on) it.background(brass) else it.border(2.dp, faint, CircleShape) }, contentAlignment = Alignment.Center) {
            if (on) Canvas(Modifier.size(14.dp)) {
                val s = size.width / 24f
                val p = Path().apply { moveTo(5 * s, 12.5f * s); lineTo(9.2f * s, 16.7f * s); lineTo(19 * s, 7 * s) }
                drawPath(p, ink, style = Stroke(width = 2.6f * s, cap = StrokeCap.Round))
            }
        }
    }
}

/** The grab pad: Home Screen settings' handle, the page's ⠿ in 18 — two columns of three faint dots in 32 by 44. */
@Composable
private fun Grip(modifier: Modifier) {
    val faint = paletteColor(Palette.TEXT_FAINT)
    Canvas(modifier.size(32.dp, 44.dp)) {
        val r = 1.3.dp.toPx(); val gx = 3.2.dp.toPx(); val gy = 4.4.dp.toPx()
        for (cx in listOf(-gx, gx)) for (cy in listOf(-gy, 0f, gy)) drawCircle(faint, r, Offset(size.width / 2 + cx, size.height / 2 + cy))
    }
}
