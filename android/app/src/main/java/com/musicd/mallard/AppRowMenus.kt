package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.musicd.mallard.client.AlbumSummary
import com.musicd.mallard.client.AppRow
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.WallPrefs

/* A plugin row's ⋯ menu and an album grid's tile, out of AppsScreen.kt (its 400-line watch): the Apps screen, the one
 * search and the plugin album page all use them. */

@Composable
internal fun RowMenu(row: AppRow, open: Boolean, onDismiss: () -> Unit, onAct: (String?, String?) -> Unit, onMore: (String) -> Unit, serviceWords: String? = null, onService: () -> Unit = {},
                     later: ((String) -> Unit)? = null) {
    DropdownMenu(expanded = open, onDismissRequest = onDismiss, containerColor = paletteColor(Palette.BG_ELEV_2)) {
        row.play?.let { t -> DropdownMenuItem(text = { Text("Play now") }, onClick = { onDismiss(); onAct(t, null) }) }
        row.insert?.let { t -> DropdownMenuItem(text = { Text("Play next") }, onClick = { onDismiss(); onAct(t, "Playing next") }) }
        row.add?.let { t -> DropdownMenuItem(text = { Text("Add to queue") }, onClick = { onDismiss(); onAct(t, "Added to queue") }) }
        row.more?.let { t -> DropdownMenuItem(text = { Text("More…") }, onClick = { onDismiss(); onMore(t) }) }; serviceWords?.let { w -> DropdownMenuItem(text = { Text(w) }, onClick = { onDismiss(); onService() }) }
        // an album not in the library onto Listen Later or its Wish List, as a library album's ⋯ (owner, 2 Dec, item 100)
        if (later != null) for ((list, words) in com.musicd.mallard.client.ListenLater.LISTS) DropdownMenuItem(text = { Text(words) }, onClick = { onDismiss(); later(list) })
    }
}

internal fun AppRow.hasMenu() = play != null || add != null || insert != null || more != null

/** An album of an album grid: the Library's own tile (an album only in a service with its mark, item 206), a tap as the row's, a long press or ⋯ at its cover's bottom right its menu (the plugin's Move, Remove). */
@Composable
internal fun AppAlbumTile(row: AppRow, prefs: WallPrefs, coverPx: Int, client: () -> ServerClient?, onTap: () -> Unit, onAct: (String?, String?) -> Unit, onMore: (String) -> Unit,
                          later: ((String) -> Unit)? = null) {
    var open by remember { mutableStateOf(false) }
    val menu = (if (row.streamingAlbum) row.copy(more = null) else row).hasMenu() || later != null
    // an album only in a service wears its mark at the top right as the Library's (item 206), so ⋯ sits at the cover's bottom right
    BoxWithConstraints {
        AlbumTile(AlbumSummary(row.albumOffset ?: -1L, row.title, row.subtitle.orEmpty(), row.imageKey, null, null, null, row.source.takeIf { row.albumOffset == null }), prefs, coverPx, client,
            onLongPress = { if (menu) open = true }, onOpen = { if (row.tap != null) onTap() else if (menu) open = true })
        if (menu) Box(Modifier.align(Alignment.TopEnd).padding(top = (maxWidth - 36.dp).coerceAtLeast(6.dp), end = 6.dp).size(30.dp).clip(CircleShape).background(androidx.compose.ui.graphics.Color(0x8C000000))
            .clickable { open = true }, contentAlignment = Alignment.Center) {
            Icon(painterResource(R.drawable.np_more), contentDescription = "More", tint = androidx.compose.ui.graphics.Color.White, modifier = Modifier.size(16.dp))
        }
        RowMenu(if (row.streamingAlbum) row.copy(more = null) else row, open, { open = false }, onAct, onMore, later = later)
    }
}
