package com.musicd.mallard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.VolumeHold
import com.musicd.mallard.client.VolumeScale
import kotlinx.coroutines.delay

/*
 * The volume at the foot of the mini player's zone picker (owner, 6 Dec, item 257: "Add the volume bar (when not set to
 * fixed 100%) to the bottom of the zones selector … across all the UI for the mini transport bars"), as the web page's
 * zone-volume.js puts the volume panel there: over a hairline, "VOLUME", the speaker and the level in brass with − and +
 * at the right, and the slider the full width under them (the picker is too narrow for the sheet's single row). A room
 * whose volume is fixed has none, and the picker shows nothing for it. The slider and the steps are the sheet's own
 * ([VolumeSlider], [step]), so the two can't drift.
 */

/** The picker's − and + this far apart, as the page's .zone-volume (zone-views.css). */
private val STEP_GAP = 16.dp

/** The level's row lifted this far clear of the slider, as the page's. */
private val SLIDER_GAP = 14.dp

/** The picker's volume, for [zoneId] on its scale [s]. */
@Composable
internal fun ZoneVolume(zoneId: String, room: VolumeScale, act: ((ServerClient) -> Unit) -> Unit) {
    val (s, send) = heldVolume(zoneId, room, act)
    val brass = MaterialTheme.colorScheme.primary
    var dragging by remember { mutableStateOf<Double?>(null) }
    PopHairline()
    PopTitle("Volume", Modifier.parity("mini-player.volume-title"))
    Column(Modifier.fillMaxWidth().padding(horizontal = 8.dp)) {
        // − and + a little apart (STEP_GAP) and lifted clear of the slider (SLIDER_GAP): the owner, 6 Dec (item 261).
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Icon(painterResource(R.drawable.np_volume), contentDescription = null, tint = brass, modifier = Modifier.size(22.dp))
            Text((dragging ?: s.value)?.let { Math.round(it).toString() } ?: "—", Modifier.parity("mini-player.volume-level").widthIn(min = 34.dp),
                fontSize = 18.sp, fontWeight = FontWeight.W600, color = brass, maxLines = 1)
            Spacer(Modifier.weight(1f))
            VolumeStep(zoneId, s, -1, act, send, 38.dp)
            Spacer(Modifier.width(STEP_GAP - 8.dp))
            VolumeStep(zoneId, s, 1, act, send, 38.dp)
        }
        if (!s.incremental) VolumeSlider(s, dragging, { dragging = it }, send,
            Modifier.parity("mini-player.volume-slider", Contract.label("mini-player.volume-slider")).padding(top = SLIDER_GAP, bottom = 22.dp).fillMaxWidth())
    }
}

/**
 * The room's scale [room] as the volume shows it, and how it sends a level: the level sent is held, and the steps go from
 * it, until the room answers (core VolumeHold, item 265: the slider sprang back to the room's last read and − and + went
 * from it again); the room is read again at once once the server has it.
 */
@Composable
internal fun heldVolume(zoneId: String, room: VolumeScale, act: ((ServerClient) -> Unit) -> Unit): Pair<VolumeScale, (Double) -> Unit> {
    var sent by remember(zoneId) { mutableStateOf<VolumeHold.Sent?>(null) }
    LaunchedEffect(sent) { if (sent != null) { delay(VolumeHold.HOLD_MS); sent = null } }
    val shown = VolumeHold.scale(room, sent, System.currentTimeMillis())
    val send: (Double) -> Unit = { level ->
        sent = VolumeHold.Sent(level, room.value, System.currentTimeMillis())
        act { it.zoneVolume(zoneId, level); android.os.Handler(android.os.Looper.getMainLooper()).post { RoomPoke.poke() } }
    }
    return shown to send
}

/**
 * The slider on the room's scale [s]: a 6dp track, brass to the thumb, the scale's ends written under it; the thumb can't
 * hang off either end, as the page's can't. [dragging] is the level under the finger (shown by the caller as it moves),
 * sent by [onSet] as the drag ends, or at once for a tap.
 */
@Composable
internal fun VolumeSlider(s: VolumeScale, dragging: Double?, onDragging: (Double?) -> Unit, onSet: (Double) -> Unit, modifier: Modifier) {
    val brass = MaterialTheme.colorScheme.primary
    val span = (s.max - s.min).takeIf { it > 0 } ?: 1.0
    fun at(x: Float, width: Float, thumbW: Float): Double = s.min + span * (if (width <= thumbW) 0f else ((x - thumbW / 2) / (width - thumbW)).coerceIn(0f, 1f))
    var held by remember { mutableStateOf<Double?>(null) }
    Box(modifier.height(30.dp)
            .pointerInput(s) {
                val thumbW = 22.dp.toPx()
                detectDragGestures(
                    onDragStart = { held = at(it.x, size.width.toFloat(), thumbW); onDragging(held) },
                    onDrag = { change, _ -> held = at(change.position.x, size.width.toFloat(), thumbW); onDragging(held) },
                    onDragEnd = { val d = held; held = null; onDragging(null); if (d != null) onSet(d) },
                    onDragCancel = { held = null; onDragging(null) }
                )
            }
            .pointerInput(s) {
                val thumbW = 22.dp.toPx()
                detectTapGestures { onSet(at(it.x, size.width.toFloat(), thumbW)) }
            }) {
        val rest = paletteColor(Palette.BORDER)
        val level = ((dragging ?: s.value ?: s.min) - s.min) / span
        Canvas(Modifier.fillMaxSize()) {
            val thumbW = 22.dp.toPx(); val trackH = 6.dp.toPx(); val top = (size.height - trackH) / 2
            val head = thumbW / 2 + level.toFloat().coerceIn(0f, 1f) * (size.width - thumbW)
            drawRoundRect(rest, Offset(0f, top), Size(size.width, trackH), CornerRadius(trackH / 2))
            drawRoundRect(brass, Offset(0f, top), Size(head, trackH), CornerRadius(trackH / 2))
            drawCircle(Color.Black.copy(alpha = 0.45f), thumbW / 2, Offset(head, size.height / 2 + 1.dp.toPx()))
            drawCircle(brass, thumbW / 2, Offset(head, size.height / 2))
        }
        Row(Modifier.fillMaxWidth().align(Alignment.TopStart).offset(y = 33.dp).padding(horizontal = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(Math.round(s.min).toString(), fontSize = 14.sp, color = brass)
            Text(Math.round(s.max).toString(), fontSize = 14.sp, color = brass)
        }
    }
}

/** A step down ([direction] -1) or up: a brass ring of [size] on the raised ground, the glyph at the page's weight. Outlined: a plain
 *  button's border modifier lay outside its 48 touch target and drew the ring 48 wide (bug list item 54). */
@Composable
internal fun VolumeStep(zoneId: String, s: VolumeScale, direction: Int, act: ((ServerClient) -> Unit) -> Unit, send: (Double) -> Unit, size: Dp = 44.dp) {
    val brass = MaterialTheme.colorScheme.primary
    val ring = IconButtonDefaults.outlinedIconButtonColors(containerColor = paletteColor(Palette.BG_ELEV_2), contentColor = brass)
    val key = if (direction < 0) "volume-down" else "volume-up"
    OutlinedIconButton(onClick = { step(zoneId, s, direction, act, send) }, colors = ring, border = BorderStroke(1.dp, brass),
        modifier = Modifier.parity("now-playing.$key mini-player.$key", Contract.label("now-playing.$key")).size(size)) {
        Icon(painterResource(if (direction < 0) R.drawable.np_minus else R.drawable.np_plus), contentDescription = null, modifier = Modifier.size(size / 2))
    }
}

/** A step of the room's volume: on its scale from the level shown (sent by [send]), or a nudge where it has none. */
internal fun step(zoneId: String, s: VolumeScale, direction: Int, act: ((ServerClient) -> Unit) -> Unit, send: (Double) -> Unit) {
    if (s.incremental) act { it.zoneVolumeStep(zoneId, direction) }
    else s.stepped(direction)?.let(send)
}
