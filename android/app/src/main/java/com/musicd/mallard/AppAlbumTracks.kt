package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.AppAlbumFacts
import com.musicd.mallard.client.AppAlbumWorks
import com.musicd.mallard.client.AppRow
import com.musicd.mallard.client.NowPlayingView
import com.musicd.mallard.client.NowTrack
import com.musicd.mallard.client.Palette

/**
 * A plugin album page's tracks (AppAlbumPage), as the library album page's rows: the number, the title, a line under it
 * where its artist isn't the album's (never the album's own name: AppAlbumFacts.trackLine), its length from [secs]; a tap
 * plays it, ⋯ its menu. A classical album (owner, 3 Dec, item 138) as its works and movements, as the library page's
 * (AlbumWorks.kt's look): a work's row with the brass ring playing it — its own row's tokens —, its composer where the
 * album has several, who plays its movements and its length; the movements under it, indented. The web's app-album.js
 * draws the same (core AppAlbumWorks = app-album-rules.js works).
 */
internal fun LazyListScope.appTrackLines(rows: List<AppRow>, secs: List<Double?>, album: AppRow, note: String?, onAct: (String?, String?) -> Unit, onMore: (String) -> Unit, now: NowTrack? = null) {
    val nowAt = now?.rowOf(rows.map { it.title }) ?: -1   // the disc's row (item 196): the first of that name
    note?.let { item { Text(it, Modifier.padding(vertical = 18.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) } }
    val numbers = AppAlbumFacts.numbers(rows)   // a track is numbered, a heading isn't
    val lines = AppAlbumWorks.lines(rows) ?: rows.indices.map { AppAlbumWorks.Line.Row(it, false) }
    val several = AppAlbumWorks.severalComposers(lines)
    for (l in lines) when (l) {
        is AppAlbumWorks.Line.Disc -> item {
            Text("Disc ${l.n}".uppercase(), Modifier.fillMaxWidth().padding(start = 4.dp, top = 14.dp, bottom = 4.dp),
                color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.sp, fontWeight = FontWeight.W600, letterSpacing = 0.12.em)
        }
        is AppAlbumWorks.Line.Head -> item {
            val who = l.tracks.mapNotNull { AppAlbumFacts.trackLine(rows[it], album, l.work.title) }.distinct()
            val all = l.tracks.map { secs.getOrNull(it) }
            WorkRow(l.work, several, who, if (all.isNotEmpty() && all.all { it != null }) all.sumOf { it ?: 0.0 } else null, onAct)
        }
        is AppAlbumWorks.Line.Row -> item {
            val t = rows[l.i]
            TrackRow(t, numbers[l.i], if (l.movement) null else AppAlbumFacts.trackLine(t, album), secs.getOrNull(l.i)?.let { NowPlayingView.clock(it) },
                l.movement, album, onAct, onMore, if (l.i == nowAt) now?.playing else null)
        }
    }
}

@Composable
private fun TrackRow(t: AppRow, number: Int?, line: String?, length: String?, movement: Boolean, album: AppRow, onAct: (String?, String?) -> Unit, onMore: (String) -> Unit, playing: Boolean? = null) {
    var open by remember { mutableStateOf(false) }
    Column {
        Row(Modifier.fillMaxWidth().clickable(enabled = t.play != null || t.add != null) { onAct(t.play ?: t.add, "Playing ${t.title}") }
            .padding(start = if (movement) 38.dp else 4.dp, end = 4.dp, top = 10.dp, bottom = 10.dp),
            verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            // the number in a box of 22; the track playing wears the disc where the library page's does (AlbumTracks.kt TrackRow)
            var figures by remember { mutableIntStateOf(0) }
            Box(Modifier.width(22.dp).height(20.dp)) {
                Text(number?.toString().orEmpty(), color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, lineHeight = 20.sp, onTextLayout = { figures = it.size.width })
                if (playing != null) {
                    val w = with(LocalDensity.current) { figures.toDp() }
                    NowDisc(playing, Modifier.align(Alignment.CenterEnd).offset(x = 13.dp - (22.dp - w.coerceAtMost(22.dp)) / 2), "album.track-playing")
                }
            }
            Column(Modifier.weight(1f)) {
                Text(t.title, color = paletteColor(Palette.MODAL_TEXT), fontSize = 14.sp, lineHeight = 19.sp, maxLines = if (movement) 2 else 1, overflow = TextOverflow.Ellipsis)
                line?.let { Text(it, Modifier.padding(top = 1.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp, lineHeight = 17.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
            length?.let { Text(it, color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, lineHeight = 20.sp) }
            // a Qobuz or TIDAL album's tracks: no plugin More (item 104), Play now / Play next / Add to queue stay
            val shown = if (album.streamingAlbum) t.copy(more = null) else t
            if (shown.insert != null || shown.add != null || shown.more != null) Box {
                Icon(painterResource(R.drawable.np_more), contentDescription = "More", tint = paletteColor(Palette.TEXT_DIM),
                    modifier = Modifier.clip(CircleShape).clickable { open = true }.size(20.dp))
                RowMenu(shown, open, { open = false }, onAct, onMore)
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
    }
}

/** A work's row: the ring (its own row's play), its name, composer and who plays it, its length; a tap opens its buttons. */
@Composable
private fun WorkRow(w: AppAlbumWorks.Work, several: Boolean, who: List<String>, length: Double?, onAct: (String?, String?) -> Unit) {
    var open by remember(w) { mutableStateOf(false) }
    val brass = MaterialTheme.colorScheme.primary
    val dim = MaterialTheme.colorScheme.onSurfaceVariant
    val plays = w.play ?: w.add
    Column(Modifier.fillMaxWidth().let { m -> if (open) m.clip(RoundedCornerShape(10.dp)).background(paletteColor(Palette.ROW_OPEN)) else m }
        .clickable(enabled = plays != null) { open = !open }) {
        Row(Modifier.fillMaxWidth().padding(horizontal = if (open) 8.dp else 4.dp, vertical = 10.dp), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (plays != null) Box(Modifier.size(22.dp).clip(CircleShape).border(1.5.dp, brass, CircleShape).clickable { onAct(plays, "Playing ${w.title}") },
                contentAlignment = Alignment.Center) {
                Icon(painterResource(R.drawable.np_play), contentDescription = "Play ${w.title}", tint = brass, modifier = Modifier.size(10.dp))
            } else Box(Modifier.width(22.dp))
            Column(Modifier.weight(1f)) {
                Text(w.title, color = paletteColor(Palette.MODAL_TEXT), fontSize = 14.sp, fontWeight = FontWeight.W600, lineHeight = 20.sp)
                val composer = w.composer?.takeIf { several }
                if (composer != null || who.isNotEmpty()) Row(Modifier.padding(top = 1.dp)) {
                    if (composer != null) Text(composer + (if (who.isNotEmpty()) " · " else ""), color = brass, fontSize = 12.sp)
                    if (who.isNotEmpty()) Text(who.joinToString(", "), color = dim, fontSize = 12.sp)
                }
            }
            length?.let { Text(NowPlayingView.clock(it), color = dim, fontSize = 13.sp, lineHeight = 20.sp) }
        }
        if (open) {
            val primary = ButtonDefaults.buttonColors(containerColor = brass, contentColor = MaterialTheme.colorScheme.onPrimary)
            val plain = ButtonDefaults.buttonColors(containerColor = paletteColor(Palette.BG_ELEV_2), contentColor = MaterialTheme.colorScheme.onSurface)
            val edge = Modifier.border(1.dp, MaterialTheme.colorScheme.outline, ButtonDefaults.shape)
            Row(Modifier.fillMaxWidth().padding(start = 42.dp, end = 8.dp, bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for ((label, token, said) in listOf(Triple("Play now", plays, "Playing "), Triple("Play next", w.insert, "Playing next: "), Triple("Queue", w.add, "Queued "))) {
                    if (token == null) continue
                    Button(onClick = { open = false; onAct(token, said + w.title) }, colors = if (label == "Play now") primary else plain,
                        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 9.dp),
                        modifier = Modifier.defaultMinSize(minHeight = 38.dp).let { if (label == "Play now") it else it.then(edge) }) {
                        Text(label, fontSize = 12.5.sp, fontWeight = FontWeight.W600)
                    }
                }
            }
        }
        if (!open) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
    }
}
