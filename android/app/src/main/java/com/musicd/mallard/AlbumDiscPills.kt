package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Palette

/**
 * The Discs tab's pills (owner, 2 Dec, item 91): "Disc 1", "Disc 2"… in a row under the tabs, the one shown filled in
 * brass; its tracks follow, as Tracks draws them (AlbumTracks.kt albumTracks `only`). The web page's album-discs.js.
 */
internal fun LazyListScope.discPills(discs: List<Int>, shown: Int, onDisc: (Int) -> Unit) {
    item(key = "album.discs") {
        val brass = MaterialTheme.colorScheme.primary
        val pill = RoundedCornerShape(999.dp)
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(top = 14.dp, bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            discs.forEach { d ->
                val on = d == shown
                val words = Contract.label("album.disc", 0, d.toString())
                Text(words, Modifier.parity("album.disc", words).clip(pill)
                    .background(if (on) brass else androidx.compose.ui.graphics.Color.Transparent)
                    .border(1.dp, if (on) brass else MaterialTheme.colorScheme.outline, pill)
                    .clickable { onDisc(d) }.padding(horizontal = 14.dp, vertical = 7.dp),
                    color = if (on) MaterialTheme.colorScheme.onPrimary else paletteColor(Palette.TEXT_DIM), fontSize = 13.sp, fontWeight = FontWeight.W600)
            }
        }
    }
}
