package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.ArtistsWall
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.ArtistPage

/*
 * Artists chosen on the Artists wall (owner, 3 Dec, bug-list item 163; the page's artists-wall.js): a long press on a
 * tile starts choosing, with that artist the first; a tap then chooses or lets go. The ⋯ with the count, top right,
 * offers Tags… (a tag added to, or taken off, every artist chosen), Select all shown, Clear selection. The wall's own ⋯
 * (nothing chosen) offers Tags… for every artist it shows and Select artists (core ArtistsWall.page).
 */

/** The ⋯ with how many artists are chosen, and its menu; [onAct]: tags, all, clear. */
@Composable
internal fun ArtistSelectMenu(n: Int, onAct: (String) -> Unit, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        Row(Modifier.parity("artists.select-menu", "Artist actions").height(40.dp).clip(RoundedCornerShape(999.dp))
            .background(MaterialTheme.colorScheme.surfaceVariant).border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(999.dp))
            .clickable { open = !open }.padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("$n", Modifier.defaultMinSize(minWidth = 20.dp).height(20.dp).clip(RoundedCornerShape(10.dp)).background(MaterialTheme.colorScheme.primary).padding(horizontal = 5.dp),
                color = MaterialTheme.colorScheme.onPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold, lineHeight = 20.sp)
            Icon(painterResource(R.drawable.np_select_more), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(22.dp))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            Text(ArtistsWall.selected(n), Modifier.padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 8.dp),
                color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.sp, lineHeight = 15.sp, letterSpacing = 0.08.em)
            DropdownMenuItem(text = { Text("Tags…", fontSize = 15.sp) }, onClick = { open = false; onAct("tags") }, modifier = Modifier.parity("artists.select-tags"))
            DropdownMenuItem(text = { Text("Select all shown", fontSize = 15.sp) }, onClick = { open = false; onAct("all") }, modifier = Modifier.parity("artists.select-all"))
            DropdownMenuItem(text = { Text("Clear selection", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 15.sp) }, onClick = { open = false; onAct("clear") },
                modifier = Modifier.parity("artists.select-clear"))
        }
    }
}

/** Every artist the wall shows (found by [find]), read 500 at a time, A to Z: who Tags… on the wall's ⋯ is for. Off the main thread. */
internal fun allArtists(c: ServerClient, find: String): List<String> {
    val out = mutableListOf<String>()
    var at = 0
    while (at < 20_000) {
        val p = ArtistPage.parse(c.getJson(ArtistsWall.allPath(at, find), 30_000))
        out += p.artists.map { it.name }
        at += ArtistsWall.ALL
        if (p.artists.isEmpty() || at >= p.total) break
    }
    return out.distinct()
}
