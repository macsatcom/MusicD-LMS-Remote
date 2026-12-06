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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.ShelfCase
import com.musicd.mallard.client.ShelfRows
import kotlin.math.floor
import kotlin.math.roundToInt

/*
 * The Shelf as rows on a phone held upright (bug-list item 250, the owner: "the shelf albums to be horizontal so you swipe
 * up and down … on the far left will be a small album cover, then two lines of text for artist (top) and album name
 * (bottom) on the far right the quality (top) and date (bottom). Off centred to the right would be the genre … No big
 * album cover … Tapping one opens to the main album view"; then, 6 Dec: the genre over "quality • date" at the right edge).
 * ShelfScreen draws this in the stage's place while core ShelfRows.on says the screen is a normal phone upright; the
 * web's shelf-rows.js draws the same rows. The album in front is marked, and a spin (the bar's Spin) is followed: the
 * list keeps the album in front in its middle until the shelf lands.
 */

/** The shelf's albums in its order, one row each; a tap opens that album's page, as a tap on the case in front does. */
@Composable
internal fun ShelfRowsList(shelf: ShelfControl, client: () -> ServerClient?, onTouch: () -> Unit, modifier: Modifier = Modifier) {
    val list = shelf.list
    shelfClock(shelf)   // the stage isn't drawn: the shelf's motion (a spin) runs from here
    // entering, the album in front is at the top
    val state = rememberLazyListState(ShelfRows.front(shelf.p, shelf.n))
    LaunchedEffect(state.isScrollInProgress) { if (state.isScrollInProgress) onTouch() }
    // A spin, followed frame by frame: the album in front in the middle, gliding between albums, held at either end.
    LaunchedEffect(state) {
        snapshotFlow { shelf.p }.collect { p ->
            val n = shelf.n
            val info = state.layoutInfo
            val first = info.visibleItemsInfo.firstOrNull()
            if (shelf.mode != "spin" || n == 0 || first == null) return@collect
            val rowPx = (first.size + info.mainAxisItemSpacing).coerceAtLeast(1)
            val shown = ((info.viewportEndOffset - info.viewportStartOffset) / rowPx).coerceAtLeast(1)
            val top = ShelfRows.topFor(ShelfRows.front(p, n), n, shown)
            val at = if (top > 0 && top < n - shown) top + (p - p.roundToInt()) else top.toFloat()
            val i = floor(at).toInt()
            state.scrollToItem(i, ((at - i) * rowPx).roundToInt())
        }
    }
    val front = ShelfRows.front(shelf.p, shelf.n)
    LazyColumn(modifier, state = state, contentPadding = PaddingValues(start = 12.dp, end = 12.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        itemsIndexed(list, key = { i, a -> "${a.offset}:$i" }) { i, a -> ShelfRow(shelf, a, i, i == front, client, onTouch) }
    }
}

@Composable
private fun ShelfRow(shelf: ShelfControl, a: ShelfCase, i: Int, front: Boolean, client: () -> ServerClient?, onTouch: () -> Unit) {
    val shape = RoundedCornerShape(8.dp)
    val genre = remember(a, shelf.lib) { shelf.lib?.spineGenre(a).orEmpty() }
    // the album in front (where the bar's count stands, where a spin lands): brass-edged
    Row(Modifier.parity("shelf.row", "${a.baseTitle} by ${a.artist}").fillMaxWidth().height(60.dp).clip(shape)
        .background(paletteColor(if (front) Palette.ACCENT_SOFT else Palette.BG_ELEV)).border(1.dp, if (front) SHELF_BRASS_DIM else paletteColor(Palette.BORDER), shape)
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
        // on the right, both lines to its edge: the genre over "quality • year" (owner, 6 Dec)
        Column(Modifier.widthIn(max = 160.dp), horizontalAlignment = Alignment.End) {
            Text(genre, color = paletteColor(Palette.TEXT_DIM), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.End)
            Text(buildAnnotatedString {
                a.format?.takeIf { it.isNotEmpty() }?.let { withStyle(SpanStyle(color = paletteColor(Palette.ACCENT_TEXT), fontWeight = FontWeight.W700)) { append(it) } }
                if (!a.format.isNullOrEmpty() && a.year != null) append(" • ")
                a.year?.let { append(it.toString()) }
            }, color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, maxLines = 1, textAlign = TextAlign.End)
        }
    }
}
