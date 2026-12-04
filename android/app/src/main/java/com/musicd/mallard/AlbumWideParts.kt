package com.musicd.mallard

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Album
import com.musicd.mallard.client.AlbumExtras
import com.musicd.mallard.client.ArtistAct
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.ListenLater
import com.musicd.mallard.client.NavList
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.albumLength

/*
 * The left column of the album's three (AlbumScreen.kt; the owner's reference, the Shelf's album view, shelf-open.css,
 * and the web page's album-page.css): the cover as wide as the column, the title in Young Serif, the artists, the facts
 * in small capitals, then the buttons two by two — Play Now in brass and Queue, Listen Later and Wish List while LMS has
 * the plugin, the heart and ⋯ quiet.
 */

/** The cover, the title, the artists (a tap: their page) and the date, rate and length, at the column's left. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun WideHead(a: Album, cover: ImageBitmap?, extras: AlbumExtras?, onPage: (String, String?) -> Unit,
                      badges: @Composable BoxScope.() -> Unit, onDisc: (NavList) -> Unit) {
    val dim = MaterialTheme.colorScheme.onSurfaceVariant
    Column(Modifier.fillMaxWidth()) {
        Box(Modifier.parity("album.cover").fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(3.dp)).background(MaterialTheme.colorScheme.surfaceVariant)) {
            cover?.let { Image(it, contentDescription = a.album.title, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
            badges()
        }
        Text(a.album.baseTitle ?: a.album.title, Modifier.parity("album.title").padding(top = 18.dp), fontFamily = youngSerif, fontSize = 30.sp, lineHeight = 34.sp,
            color = paletteColor(Palette.MODAL_TEXT), maxLines = 3, overflow = TextOverflow.Ellipsis)
        FlowRow(Modifier.padding(top = 6.dp)) {
            val names = if (a.composers.isNotEmpty()) a.composers else a.artists.ifEmpty { listOf(a.album.subtitle) }
            names.forEachIndexed { i, name ->
                if (i > 0) Text(" · ", color = dim, fontSize = 17.sp)
                // brass 600, as the phone's album page (item 123: the artist in brass in every album view)
                Text(name, Modifier.parity("album.artist", Contract.label("album.artist", 0, name)).clickable { onPage("artist", if (i == 0 && a.composers.isEmpty()) ArtistAct.of(name, a.album.artistId) else name) },
                    color = MaterialTheme.colorScheme.secondary, fontSize = 17.sp, fontWeight = FontWeight.W600, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        val facts = listOfNotNull(extras?.date()?.ifEmpty { null } ?: a.album.year?.toString(), a.album.quality, albumLength(a.tracks).ifEmpty { null }, a.genres.firstOrNull())   // + its main genre (item 78)
        if (facts.isNotEmpty()) Text(facts.joinToString(" · ").uppercase(), Modifier.parity("album.facts").padding(top = 8.dp), color = paletteColor(Palette.TEXT_FAINT),
            fontSize = 12.5.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.1.em)
        HeadNotes(a, onDisc)
    }
}

/**
 * The buttons two by two, 46 tall, 10 apart: Play Now (brass) and Queue; Listen Later and Wish List ([later] while LMS
 * has the plugin); the heart ([favourite]) and ⋯, whose menu [more] draws with the pill it is handed.
 */
@Composable
internal fun WideButtons(favourite: Boolean, enabled: Boolean, later: Boolean, onPlayNow: () -> Unit, onQueue: () -> Unit,
                         onLater: (String) -> Unit, onLike: () -> Unit,
                         serviceAdd: String? = null, onServiceAdd: () -> Unit = {}, shuffle: (() -> Unit)? = null,
                         more: @Composable (trigger: @Composable (onOpen: () -> Unit) -> Unit) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(top = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Pill(Contract.label("album.play-now"), R.drawable.np_play, BRASS, Modifier.parity("album.play-now", Contract.label("album.play-now")).weight(1f), enabled, onClick = onPlayNow)
            Pill(Contract.label("album.queue"), R.drawable.rp_queue, FILLED, Modifier.parity("album.queue", Contract.label("album.queue")).weight(1f), enabled, onClick = onQueue)
        }
        if (later) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for ((list, words) in ListenLater.LISTS)
                Pill(words.removePrefix("Add to "), R.drawable.np_plus, QUIET, Modifier.weight(1f), onClick = { onLater(list) })
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            // the service hasn't it: its Add in the favourite's place (AlbumHeart's ⊕), the heart once added
            // a phone album (item 171): Shuffle in the heart's place, the phone keeping no favourites of its own
            if (shuffle != null) Pill("Shuffle", R.drawable.np_shuffle, QUIET, Modifier.parity("album.shuffle", "Shuffle").weight(1f), onClick = shuffle)
            else if (serviceAdd != null) Pill(serviceAdd, R.drawable.np_plus, QUIET, Modifier.parity("album.service-add").weight(1f), onClick = onServiceAdd)
            else Pill("Favourite", if (favourite) R.drawable.np_heart_on else R.drawable.np_heart, QUIET,
                Modifier.parity("album.favourite", Contract.label("album.favourite", if (favourite) 1 else 0)).weight(1f),
                tint = if (favourite) paletteColor(Palette.HEART) else null, onClick = onLike)
            Box(Modifier.weight(1f)) {
                more { onOpen -> Pill("More", R.drawable.np_more, QUIET, Modifier.parity("album.more", Contract.label("album.more")).fillMaxWidth(), onClick = onOpen) }
            }
        }
    }
}

private const val BRASS = 0
private const val FILLED = 1
private const val QUIET = 2

/** A pill: brass (Play Now), filled (Queue) or quiet, an outline only; its icon and its word, 15 bold. */
@Composable
private fun Pill(text: String, icon: Int, kind: Int, modifier: Modifier, enabled: Boolean = true, tint: Color? = null, onClick: () -> Unit) {
    val shape = RoundedCornerShape(999.dp)
    val scheme = MaterialTheme.colorScheme
    val fg = if (kind == BRASS) scheme.onPrimary else paletteColor(Palette.MODAL_TEXT)
    val bg = when (kind) { BRASS -> scheme.primary; FILLED -> scheme.surfaceVariant; else -> Color.Transparent }
    Row(modifier.height(46.dp).clip(shape).background(bg).then(if (kind == BRASS) Modifier else Modifier.border(1.dp, scheme.outline, shape))
        .clickable(enabled = enabled, onClick = onClick).alpha(if (enabled) 1f else 0.6f).padding(horizontal = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(18.dp), tint = tint ?: fg)
        Text(text, color = fg, fontSize = 15.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}
