package com.musicd.mallard

import android.widget.Toast
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.AlbumVersion
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.setServiceLibrary
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * An album's Versions (owner, bug-list item 33; the web's album-versions.js): the library's albums by the same artist
 * with the same title whatever the edition words and the year, then each streaming service's editions the library
 * hasn't (core AlbumVersion, /api/album/versions). Each row says its edition (or its year) and its source; a service's
 * the library hasn't wears ＋ (into that service's library, item 30), one added from a service − (out again); the
 * library's own files neither. A tap opens it: the library's page ([onAlbum]), a service's its plugin page ([onPage]).
 * [versions] null while being read; [failed] what went wrong.
 */
internal fun LazyListScope.albumVersions(versions: List<AlbumVersion>?, failed: String?, client: () -> ServerClient?, onAlbum: (Long) -> Unit, onPage: (String, String?) -> Unit) {
    item {
        Text("VERSIONS", Modifier.padding(top = 18.dp, bottom = 6.dp), color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.sp, fontWeight = FontWeight.W600, letterSpacing = 0.06.em)
    }
    when {
        failed != null -> item { Text("Couldn't look for versions: $failed", Modifier.padding(vertical = 14.dp), color = paletteColor(Palette.TEXT_DIM), fontSize = 14.sp) }
        versions == null -> item { Text("Looking for versions…", Modifier.padding(vertical = 14.dp), color = paletteColor(Palette.TEXT_DIM), fontSize = 14.sp) }
        versions.size <= 1 -> item { Text("Only this version, as far as your library and services know.", Modifier.padding(vertical = 14.dp), color = paletteColor(Palette.TEXT_DIM), fontSize = 14.sp) }
        else -> versions.forEach { v -> item { VersionRow(v, client, onAlbum, onPage) } }
    }
}

@Composable
private fun VersionRow(v: AlbumVersion, client: () -> ServerClient?, onAlbum: (Long) -> Unit, onPage: (String, String?) -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var inService by remember(v) { mutableStateOf(v.inService) }
    var busy by remember(v) { mutableStateOf(false) }
    val cover = rememberTileCover(v.album?.imageKey ?: v.row?.imageKey, 200, client)
    Column {
        Row(Modifier.fillMaxWidth().clickable(enabled = !v.current) {
            v.album?.let { onAlbum(it.offset) } ?: v.row?.let { r -> r.go?.let { go -> AppAlbumOpen.row = r; onPage("app-page", r.title + "\n" + go) } }
        }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(Modifier.size(52.dp).clip(RoundedCornerShape(6.dp)).background(paletteColor(Palette.BG_ELEV_2))) {
                cover?.let { Image(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
            }
            Column(Modifier.weight(1f)) {
                Text(v.label, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, fontWeight = FontWeight.W600, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(listOfNotNull(v.from, v.year?.toString(), v.album?.quality).joinToString(" · ") + (if (v.main) " · Main" else "") + if (v.current) " · Viewing" else "",
                    color = if (v.current) MaterialTheme.colorScheme.secondary else paletteColor(Palette.TEXT_DIM), fontSize = 13.sp)
            }
            val ref = v.ref
            if (ref != null) Box(Modifier.size(36.dp).clip(CircleShape).border(1.dp, MaterialTheme.colorScheme.outline, CircleShape).clickable(enabled = !busy) {
                val c = client() ?: return@clickable
                busy = true
                scope.launch {
                    val got = withContext(Dispatchers.IO) { runCatching { c.setServiceLibrary(ref, !inService) } }
                    busy = false
                    got.onSuccess { s -> inService = s.inLibrary ?: !inService; Toast.makeText(context, s.said(), Toast.LENGTH_SHORT).show() }
                        .onFailure { Toast.makeText(context, Failure.said(it, "Couldn't change that"), Toast.LENGTH_SHORT).show() }
                }
            }, contentAlignment = Alignment.Center) {
                Text(if (inService) "−" else "＋", color = MaterialTheme.colorScheme.onSurface, fontSize = 18.sp)
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
    }
}
