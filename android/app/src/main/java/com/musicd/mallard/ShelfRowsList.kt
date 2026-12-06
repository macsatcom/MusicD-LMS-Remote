package com.musicd.mallard

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.ShelfCase
import com.musicd.mallard.client.ShelfMotion
import com.musicd.mallard.client.ShelfRows
import kotlin.math.roundToInt

/*
 * The Shelf as rows on a phone held upright (bug-list item 250, the owner: "the shelf albums to be horizontal so you swipe
 * up and down … on the far left will be a small album cover, then two lines of text for artist (top) and album name
 * (bottom) on the far right the quality (top) and date (bottom). Off centred to the right would be the genre … No big
 * album cover … Tapping one opens to the main album view"; the genre then moved up to the quality and date). ShelfScreen draws this in the stage's place while core
 * ShelfRows.on says the screen is a normal phone upright; the web's shelf-rows.js draws the same rows.
 */

/** The shelf's albums in its order, one row each; a tap opens that album's page, as a tap on the case in front does. */
@Composable
internal fun ShelfRowsList(shelf: ShelfControl, client: () -> ServerClient?, onTouch: () -> Unit, modifier: Modifier = Modifier) {
    val list = shelf.list
    // entering, the album in front is at the top
    val state = rememberLazyListState(if (shelf.n == 0) 0 else ShelfMotion.mod(shelf.p.roundToInt(), shelf.n))
    LaunchedEffect(state.isScrollInProgress) { if (state.isScrollInProgress) onTouch() }
    LazyColumn(modifier, state = state, contentPadding = PaddingValues(start = 12.dp, end = 12.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        itemsIndexed(list, key = { i, a -> "${a.offset}:$i" }) { i, a -> ShelfRow(shelf, a, i, client, onTouch) }
    }
}

@Composable
private fun ShelfRow(shelf: ShelfControl, a: ShelfCase, i: Int, client: () -> ServerClient?, onTouch: () -> Unit) {
    val shape = RoundedCornerShape(8.dp)
    val genre = remember(a, shelf.lib) { ShelfRows.genreLines(shelf.lib?.spineGenre(a).orEmpty()) }
    Row(Modifier.parity("shelf.row", "${a.baseTitle} by ${a.artist}").fillMaxWidth().height(60.dp).clip(shape)
        .background(paletteColor(Palette.BG_ELEV)).border(1.dp, paletteColor(Palette.BORDER), shape)
        .clickable { onTouch(); shelf.bringTo(i, open = true) }.padding(start = 4.dp, end = 12.dp, top = 4.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        val cover = rememberCover(a.imageKey, 120, client)
        Box(Modifier.size(52.dp).clip(RoundedCornerShape(4.dp)).background(paletteColor(Palette.BG_ELEV_2))) {
            cover?.let { c -> Image(c, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.size(52.dp)) }
        }
        Column(Modifier.weight(1f)) {
            Text(a.artist, color = paletteColor(Palette.TEXT), fontSize = 15.sp, fontWeight = FontWeight.W700, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(a.baseTitle, color = paletteColor(Palette.TEXT_DIM), fontSize = 13.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        // the genre hugs the quality and year (owner, 6 Dec): right-aligned, 8 from them
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.width(88.dp), horizontalAlignment = Alignment.End) {
                for (line in genre) Text(line, color = paletteColor(Palette.TEXT_DIM), fontSize = 11.5.sp, lineHeight = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.End)
            }
            Column(Modifier.widthIn(min = 43.dp), horizontalAlignment = Alignment.End) {   // as wide as "16/44.1" on every row
                Text(a.format.orEmpty(), color = paletteColor(Palette.ACCENT_TEXT), fontSize = 12.sp, fontWeight = FontWeight.W700, maxLines = 1, textAlign = TextAlign.End)
                Text(a.year?.toString().orEmpty(), color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, maxLines = 1, textAlign = TextAlign.End)
            }
        }
    }
}

