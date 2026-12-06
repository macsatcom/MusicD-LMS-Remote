package com.musicd.mallard

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Dock
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import androidx.compose.material3.IconButton
import androidx.compose.runtime.LaunchedEffect

/**
 * The mini player while Music on device plays on this phone (item 47; LocalNow): its cover and words, play/pause and the
 * meter on the phone's own player; a tap opens Now playing on this phone's room (LocalPlay, item 173); Play on chooses a room again, stopping the phone's music. Lyrion's room comes back when it plays to this phone again.
 */
@Composable
internal fun LocalMini(client: () -> ServerClient?, onPage: (String, String?) -> Unit, onRoom: (String) -> Unit, modifier: Modifier = Modifier) {
    val brass = MaterialTheme.colorScheme.primary
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    fun act(block: (ServerClient) -> Unit) { val c = client() ?: return; scope.sendTap(context, c, block) }
    val cover = rememberCover(LocalNow.imageKey.value, 120, client)
    var fraction by remember { mutableStateOf(0f) }
    LaunchedEffect(Unit) { while (true) { val d = LocalNow.duration(); fraction = if (d > 0) (LocalNow.position().toFloat() / d).coerceIn(0f, 1f) else 0f; kotlinx.coroutines.delay(500) } }
    // Docked (item 258): the dock's height, its words and buttons centred in it.
    Column(modifier.fillMaxWidth().then(if (LocalDocked.current) Modifier.height(Dock.HEIGHT_DP.dp) else Modifier).background(paletteColor(Palette.BG))) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(paletteColor(Palette.BORDER)))
        Meter(fraction, brass, Modifier.fillMaxWidth().padding(start = 14.dp, top = 9.dp, end = 14.dp).height(4.dp))
        Row(Modifier.fillMaxWidth().padding(start = 14.dp, top = 7.dp, end = 14.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            FilledIconButton(onClick = { LocalNow.command("toggle") }, shape = CircleShape,
                colors = IconButtonDefaults.filledIconButtonColors(containerColor = brass, contentColor = MaterialTheme.colorScheme.onPrimary), modifier = Modifier.size(48.dp)) {
                Icon(painterResource(if (LocalNow.playing.value) R.drawable.np_pause else R.drawable.np_play), contentDescription = null, modifier = Modifier.size(30.dp))
            }
            Row(Modifier.weight(1f).clickable { onPage("now-playing", LocalPlay.room(context)) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.size(64.dp).clip(RoundedCornerShape(10.dp)).background(MaterialTheme.colorScheme.surfaceVariant)) {
                    cover?.let { Image(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.size(64.dp)) }
                }
                Column(Modifier.weight(1f)) {
                    Text("ON THIS PHONE", Modifier.padding(bottom = 1.dp), color = MaterialTheme.colorScheme.secondary, fontSize = 11.5.sp, lineHeight = 15.7.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.16.em, maxLines = 1)
                    Text(LocalNow.title.value.ifEmpty { "—" }, color = MaterialTheme.colorScheme.onSurface, fontSize = 17.sp, lineHeight = 23.2.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(listOf(LocalNow.artist.value, LocalNow.album.value).filter { it.isNotEmpty() }.joinToString(" · "), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, lineHeight = 19.1.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            // Play on (item 173): a room chosen stops the phone's own music, and the bar is that room's again
            PlayOnMenu(LocalPlay.room(context), client, ::act, { id ->
                PhoneStreamService.stop(context)
                AppLog.line("PHONE", "music on the phone stopped: a room chosen")
                onRoom(id)
            }, size = 46.dp, iconSize = 28.dp)
            IconButton(onClick = { LocalNow.command("next") }, modifier = Modifier.size(46.dp)) {
                Icon(painterResource(R.drawable.np_next), contentDescription = "Next", tint = MaterialTheme.colorScheme.onSurface, modifier = Modifier.size(26.dp))
            }
        }
    }
}
