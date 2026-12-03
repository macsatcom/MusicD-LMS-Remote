package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.AlbumTags
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.Tags
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/*
 * The tags an album or an artist wears, as Roon shows them (owner, 3 Dec, bug-list item 165; the page's tag-pills.js): a
 * row of pills, brass outline, the page's own colour inside and the tag's name in brass, centred under the album page's
 * Play Now / Queue and under an artist page's Play / Shuffle. Every tag it wears, the owner's and its files' (core
 * Tags.pillsOf). A tap opens the tag's page; no tags, no row. Read again whenever the tags sheet closes.
 */

/** The names to show for [key] (an album's offset or an artist's name; null: none), read by [read]. */
@Composable
internal fun rememberTagPills(key: Any?, client: () -> ServerClient?, read: (ServerClient) -> AlbumTags): List<String> {
    var names by remember(key) { mutableStateOf<List<String>>(emptyList()) }
    val sheet = TagsAsk.ask.value   // read again as the sheet opens and closes: a tag added or taken off
    LaunchedEffect(key, sheet == null) {
        if (key == null || sheet != null) return@LaunchedEffect
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { read(c) } }.onSuccess { names = Tags.pillsOf(it.mine, it.file) }
    }
    return names
}

/** The row: [names] as pills, centred; [onTag] a pill tapped. Nothing drawn for none. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun TagPills(names: List<String>, modifier: Modifier = Modifier, onTag: (String) -> Unit) {
    if (names.isEmpty()) return
    val brass = MaterialTheme.colorScheme.primary
    FlowRow(modifier.parity("tag-pills").fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, androidx.compose.ui.Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (n in names) Text(n, Modifier.parity("tag-pill", "Tag $n").clip(CircleShape).background(MaterialTheme.colorScheme.background)
            .border(1.5.dp, brass, CircleShape).clickable { onTag(n) }.padding(horizontal = 14.dp, vertical = 6.dp),
            color = brass, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600, letterSpacing = 0.01.em, maxLines = 1)
    }
}
