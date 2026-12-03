package com.musicd.mallard

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.serviceLibrary
import com.musicd.mallard.client.setServiceLibrary
import com.musicd.mallard.client.Album
import com.musicd.mallard.client.AlbumWords
import com.musicd.mallard.client.AlbumExtras
import com.musicd.mallard.client.ArtistAct
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.albumVersions
import com.musicd.mallard.client.FavouriteKey
import com.musicd.mallard.client.LibraryClient
import com.musicd.mallard.client.NavList
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.listenLaterAdd
import com.musicd.mallard.client.listenLaterInstalled
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * One of the phone's own albums (Music on device, item 47; Mandarin's AlbumScreen with `phone`): the album page's look —
 * the cover's glow, its head, Play Now, Shuffle and Queue, its tracks — read from the phone (LocalMusic), and every play
 * on this phone's own player (PhoneStreamService's local mode): a track tapped plays the album from it. Nothing is asked
 * of the server but its mini player's room.
 */
@Composable
internal fun PhoneAlbumScreen(key: String, zoneId: String, client: () -> ServerClient?, onBack: () -> Unit, onPage: (String, String?) -> Unit,
                              onNowPlaying: (String) -> Unit, onRoom: (String) -> Unit, onNav: (String) -> Unit) {
    val context = LocalContext.current
    var zone by remember { mutableStateOf(zoneId) }
    val room = followRoom(zone, client)
    BackHandler(onBack = onBack)
    val album = remember(key) { LocalMusic.album(key)?.let { com.musicd.mallard.client.PhoneMusic.view(LocalMusic.phone(it)) } }
    val cover = rememberCover(album?.album?.imageKey, 640, client)
    val glow by androidx.compose.runtime.produceState<androidx.compose.ui.graphics.ImageBitmap?>(null, cover) { value = cover?.let { albumGlowOf(it) } }
    fun play(index: Int, kind: String, said: String) {
        if (PhoneStreamService.playPhone(context, key, index, kind) && said.isNotEmpty()) Toast.makeText(context, "$said → This phone", Toast.LENGTH_SHORT).show()
    }
    val bg = MaterialTheme.colorScheme.background
    val brass = MaterialTheme.colorScheme.primary
    val disc = IconButtonDefaults.filledIconButtonColors(containerColor = brass, contentColor = MaterialTheme.colorScheme.onPrimary)
    Surface(Modifier.fillMaxSize(), color = bg) {
        Box(Modifier.fillMaxSize()) {
            cover?.let {
                Box(Modifier.fillMaxWidth().height(420.dp)) {
                    glow?.let { g -> Image(g, contentDescription = null, contentScale = ContentScale.Crop, filterQuality = androidx.compose.ui.graphics.FilterQuality.Low, modifier = Modifier.fillMaxSize().alpha(0.26f)) }
                    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Color.Transparent, 0.6f to bg.copy(alpha = 0.4f), 1f to bg)))
                }
            }
            BoxWithConstraints(Modifier.fillMaxSize()) {
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp), contentPadding = PaddingValues(top = 64.dp, bottom = 176.dp)) {
                    if (album == null) item { Text("That album isn't on this phone any more.", Modifier.padding(vertical = 24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    else {
                        item { PhoneHead(album, cover, minOf(maxWidth * 0.67f, 300.dp), null, onPage, badges = { SourceBadge("local", Modifier.align(Alignment.BottomStart)) }) { } }
                        item {
                            Row(Modifier.fillMaxWidth().padding(top = 20.dp, bottom = 22.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                val pill = ButtonDefaults.buttonColors(containerColor = brass, contentColor = MaterialTheme.colorScheme.onPrimary)
                                for ((words, kind, said) in listOf(Triple(Contract.label("album.play-now"), "play_now", ""), Triple("Shuffle", com.musicd.mallard.client.PhoneShuffle.KIND, "Shuffled"), Triple(Contract.label("album.queue"), "queue", "Queued"))) {
                                    Button(onClick = { play(-1, kind, said) }, colors = pill, contentPadding = PaddingValues(horizontal = 8.dp), modifier = Modifier.weight(1f).height(42.dp)) {
                                        Text(words, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                                    }
                                }
                            }
                        }
                        // A track tapped plays the album from it; its menu's Play next and Add to queue, that track.
                        val playing = LocalNow.active.value && LocalNow.key.value == key
                        val playingId = if (playing) album.tracks.indexOfFirst { it.title == LocalNow.title.value }.takeIf { it >= 0 }?.let { album.tracks[it].id } else null
                        albumTracks(album, playingId, playing && LocalNow.playing.value, null, onPick = {}, onPlay = { i, kind, said -> play(i, kind, said) }, canTag = false)
                    }
                }
            }
            FilledIconButton(onClick = onBack, colors = disc, modifier = Modifier.padding(start = 12.dp, top = 12.dp).size(40.dp).align(Alignment.TopStart)) {
                Icon(painterResource(R.drawable.np_back), contentDescription = null, modifier = Modifier.size(22.dp))
            }
            Column(Modifier.align(Alignment.BottomCenter)) {
                MiniPlayer(zone, room, client, onOpen = { onNowPlaying(zone) }, onRoom = { id -> zone = id; onRoom(id) }, onPage = onPage)
                TouchNav("", onTap = onNav)
            }
        }
    }
}
