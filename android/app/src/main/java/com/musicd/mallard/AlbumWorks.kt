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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import com.musicd.mallard.client.Album
import com.musicd.mallard.client.AlbumWorks
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.NowPlayingView
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.Work

/**
 * A classical album's tracks as works and movements (owner, 3 Dec, bug-list item 131; Mandarin's AlbumWorks.kt; the web
 * page's album-works.js draws the same, core AlbumWorks lays it out): "Works" over the list; a set's discs heading it; a
 * work's row with a brass ring that plays it, its name, who it is by where the album has several composers and who
 * performs it, and its length — a tap opens Play now, Play next and Queue for the whole work ([onPlayWork]: its tracks,
 * how they are played, what to say); its movements under it as [TrackRow]s, indented; a one-track work its row alone.
 * [only]: one disc's tracks (the Discs tab), its works and movements without the disc headings.
 */
internal fun LazyListScope.albumWorks(a: Album, lines: List<AlbumWorks.Line>, playingId: Long?, playing: Boolean, picks: List<Int>?, onPick: (Int) -> Unit,
                                      onPlay: (Int, String, String) -> Unit, onPlayWork: (List<Int>, String, String) -> Unit, head: Boolean = true, only: List<Int>? = null) {
    if (head) tracksHead("Works")
    val several = AlbumWorks.severalComposers(a)
    for (l in lines) when (l) {
        is AlbumWorks.Line.Disc -> if (only == null) item { DiscHead(l.n) }
        is AlbumWorks.Line.Head -> if (only == null || l.tracks.first() in only) item { WorkRow(l.work, l.tracks, several, onPlayWork) }
        is AlbumWorks.Line.Row -> if (only == null || l.i in only) item {
            TrackRow(l.i, a.tracks[l.i], l.title, l.movement, true, playingId, playing, picks, onPick, onPlay, number = l.number)
        }
    }
}

/** A disc's heading over its works, as the page's (`.t-disc`): small capitals tracked out. */
@Composable
private fun DiscHead(n: Long) {
    Text("Disc $n".uppercase(), Modifier.parity("album.disc-head").fillMaxWidth().padding(start = 4.dp, top = 14.dp, bottom = 4.dp),
        color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.sp, fontWeight = FontWeight.W600, letterSpacing = 0.12.em)
}

/** A work's row (`.t-work`): the ring, its name, who it is by and who performs it, its length; a tap opens its buttons. */
@Composable
private fun WorkRow(w: Work, tracks: List<Int>, several: Boolean, onPlayWork: (List<Int>, String, String) -> Unit) {
    val title = w.title ?: return
    var open by remember(title, tracks) { mutableStateOf(false) }
    val white = paletteColor(Palette.MODAL_TEXT)
    val dim = MaterialTheme.colorScheme.onSurfaceVariant
    val brass = MaterialTheme.colorScheme.primary
    val composer = w.composer
    val who = w.performers + listOfNotNull(w.conductor)
    Column(Modifier.parity("album.work", Contract.label("album.work", 0, title)).fillMaxWidth()
        .let { m -> if (open) m.clip(RoundedCornerShape(10.dp)).background(paletteColor(Palette.ROW_OPEN)) else m }
        .clickable { open = !open }) {
        Row(Modifier.fillMaxWidth().padding(horizontal = if (open) 8.dp else 4.dp, vertical = 10.dp), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            // The brass ring (`.t-work-play`): the work played now.
            Box(Modifier.parity("album.work-play", Contract.label("album.work-play", 0, title)).size(22.dp).clip(CircleShape).border(1.5.dp, brass, CircleShape)
                .clickable { onPlayWork(tracks, "play_now", "Playing $title") }, contentAlignment = Alignment.Center) {
                Icon(painterResource(R.drawable.np_play), contentDescription = null, tint = brass, modifier = Modifier.size(10.dp))
            }
            Column(Modifier.weight(1f)) {
                Text(title, color = white, fontSize = 14.sp, fontWeight = FontWeight.W600, lineHeight = 20.sp)
                if ((several && composer != null) || who.isNotEmpty()) Row(Modifier.padding(top = 1.dp)) {
                    if (several && composer != null) Text(composer + (if (who.isNotEmpty()) " · " else ""), Modifier.parity("album.work-composer"), color = brass, fontSize = 12.sp)
                    if (who.isNotEmpty()) Text(who.joinToString(", "), Modifier.parity("album.work-performers"), color = dim, fontSize = 12.sp)
                }
            }
            Text(NowPlayingView.clock(w.length), Modifier.parity("album.work-length"), color = dim, fontSize = 13.sp, lineHeight = 20.sp)
        }
        if (open) {
            // Its buttons, as a track row's: Play now in brass, the other two on the raised ground.
            val primary = ButtonDefaults.buttonColors(containerColor = brass, contentColor = MaterialTheme.colorScheme.onPrimary)
            val plain = ButtonDefaults.buttonColors(containerColor = paletteColor(Palette.BG_ELEV_2), contentColor = MaterialTheme.colorScheme.onSurface)
            val edge = Modifier.border(1.dp, MaterialTheme.colorScheme.outline, ButtonDefaults.shape)
            val pad = PaddingValues(horizontal = 18.dp, vertical = 9.dp)
            Row(Modifier.fillMaxWidth().padding(start = 42.dp, end = 8.dp, bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for ((key, kind, said) in listOf(Triple("album.work-play-now", "play_now", "Playing $title"), Triple("album.work-play-next", "play_next", "Playing next: $title"),
                    Triple("album.work-queue", "queue", "Queued $title"))) {
                    Button(onClick = { open = false; onPlayWork(tracks, kind, said) }, colors = if (kind == "play_now") primary else plain, contentPadding = pad,
                        modifier = Modifier.parity(key, Contract.label(key)).defaultMinSize(minHeight = 38.dp).let { if (kind == "play_now") it else it.then(edge) }) {
                        Text(Contract.label(key), fontSize = 12.5.sp, fontWeight = FontWeight.W600)
                    }
                }
            }
        }
        if (!open) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
    }
}
