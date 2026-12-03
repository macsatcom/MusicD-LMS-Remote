package com.musicd.mallard

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.AlbumSummary
import com.musicd.mallard.client.Page
import com.musicd.mallard.client.PageMenu
import com.musicd.mallard.client.Palette

/*
 * An album grid's ⋯, always there (owner, 3 Dec, bug-list item 155; the page's page-menu.js): the Library, a wall, a
 * label and an artist's page carry it top right while nothing is chosen — Play all, Add all to queue, Tags… (every album
 * on the page; on the Library every album its view shows), Select albums. What it offers is core PageMenu's.
 */

/** The 40 brass disc and its menu; [page] what the page holds (null or no rows: nothing drawn); [onRow] a row's id. */
@Composable
internal fun PageMenuButton(page: Page?, onRow: (String) -> Unit, modifier: Modifier = Modifier) {
    if (page == null || page.rows.isEmpty()) return
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        FilledIconButton(onClick = { open = !open }, colors = barDisc(), modifier = Modifier.parity("page.menu", "Page actions").size(40.dp)) {
            Icon(painterResource(R.drawable.np_more), contentDescription = null, modifier = Modifier.size(20.dp))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            Text(PageMenu.heading(page.count, page.noun), Modifier.padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 8.dp),
                color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.sp, lineHeight = 15.sp, letterSpacing = 0.08.em)
            for (id in page.rows) DropdownMenuItem(text = { Text(PageMenu.LABELS[id] ?: id, fontSize = 15.sp) }, onClick = { open = false; onRow(id) },
                modifier = Modifier.parity("page.$id"))
        }
    }
}

/** A page's [id] done: Play all / Add all to queue through [act] (the selection's own, given the page's [albums]), Tags…
 *  for the page, Select albums by [select]. */
internal fun pageRow(id: String, page: Page?, albums: List<AlbumSummary>, act: (String, List<AlbumSummary>) -> Unit, select: () -> Unit) {
    when (id) {
        "play" -> act("play_now", albums.filter { it.offset >= 0 })
        "queue" -> act("queue", albums.filter { it.offset >= 0 })
        "tags" -> page?.let { TagsAsk.page(it) }
        "artist" -> page?.artist?.let { TagsAsk.artist(it) }
        "select" -> select()
    }
}
