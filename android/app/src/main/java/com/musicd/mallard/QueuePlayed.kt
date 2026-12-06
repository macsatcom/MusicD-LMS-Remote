package com.musicd.mallard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.QueueMenu

/**
 * The Queue's played tracks (item 253, as the web's queue-edit.js): Lyrion keeps what has played in its list, and the
 * Queue shows it above "Now playing" behind a fold, "N played earlier", shut until opened (kept for the app's life, as
 * the page keeps it on the device). A tap on a played track opens its options in the zone picker's look — Play next,
 * Play from here, Add to queue (core QueueMenu.ONE) — and a long press, or the ⋯'s "Select played tracks", chooses
 * among them as the upcoming tracks are chosen.
 */
internal object PlayedFold {
    var open by mutableStateOf(false)
}

/** "3 played earlier" with its chevron (the web's .queue-played-toggle): 13 dim, the chevron 16, turned down when open. */
@Composable
internal fun PlayedToggle(count: Int, open: Boolean, onToggle: () -> Unit) {
    val words = "$count played earlier"
    Row(Modifier.parity("queue.history-toggle", Contract.label("queue.history-toggle", 0, "$count")).fillMaxWidth().defaultMinSize(minHeight = 40.dp)
            .clickable(onClick = onToggle).padding(bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(painterResource(R.drawable.dl_chevron), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.size(16.dp).rotate(if (open) 90f else 0f))
        Text(words, fontSize = 13.sp, lineHeight = 18.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/**
 * A played track's options (the web's #queue-again-pop): the zone picker's popover — 252 wide on its darker ground, the
 * brass edge, corners of 14 — the track's name as its title, then the three boxed buttons of All zones' row.
 */
@Composable
internal fun PlayedOptions(title: String, expanded: Boolean, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    DropdownMenu(expanded = expanded, onDismissRequest = onDismiss, shape = RoundedCornerShape(14.dp), containerColor = paletteColor(Palette.PICKER_BG),
        border = BorderStroke(1.dp, paletteColor(Palette.GLASS_EDGE)), modifier = Modifier.width(252.dp).padding(horizontal = 10.dp, vertical = 2.dp)) {
        PopTitle(title, Modifier.parity("queue.history-track", Contract.label("queue.history-track", 0, title)))
        PopButtons {
            for (id in QueueMenu.ONE) {
                val (icon, key) = when (id) {
                    "again-next" -> R.drawable.queue_again_next to "queue.history-play-next"
                    "again-from" -> R.drawable.queue_again_from to "queue.history-play-from"
                    else -> R.drawable.queue_again_end to "queue.history-add"
                }
                PopButton(icon, QueueMenu.LABELS.getValue(id), Modifier.parity(key, Contract.label(key))) { onDismiss(); onPick(id) }
            }
        }
    }
}
