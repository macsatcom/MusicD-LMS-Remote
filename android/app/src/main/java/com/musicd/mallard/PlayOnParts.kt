package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Palette

/*
 * Play on's parts, drawn as the web page's zone picker (item 195, owner: "that style applied to all screen types and
 * android app"; style.css .np-popover-title, .zone-all-row, .zone-all-btn, .np-device-item): small-capital titles,
 * boxed buttons (an outlined icon over its word), the rooms as rows with the one playing here a brass pill, and
 * hairlines between the sections.
 */

/** A section's title (.np-popover-title): 11, capitals spaced .08em, faint. */
@Composable
internal fun PopTitle(text: String, modifier: Modifier = Modifier) {
    Text(text.uppercase(), modifier.padding(start = 8.dp, top = 2.dp, end = 8.dp, bottom = 8.dp),
        fontSize = 11.sp, lineHeight = 15.sp, letterSpacing = 0.08.em, color = paletteColor(Palette.TEXT_FAINT))
}

/** The hairline under a row of buttons (.zone-all-row's border): 10 below the row, 8 above what follows. */
@Composable
internal fun PopHairline() {
    Box(Modifier.padding(top = 10.dp, bottom = 8.dp).fillMaxWidth().height(1.dp).background(paletteColor(Palette.PANEL_HAIRLINE)))
}

/** A row of boxed buttons (.zone-all-row): 6 apart, 4 in from each side. */
@Composable
internal fun PopButtons(content: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), content = content)
}

/** One boxed button (.zone-all-btn in zone-views.css, item 214): an 18 brass icon over its word at 11/600, on the raised ground in a brass edge with corners of 10. */
@Composable
internal fun RowScope.PopButton(icon: Int, word: String, modifier: Modifier, lines: Int = 1, onClick: () -> Unit) {
    val shape = RoundedCornerShape(10.dp)
    Column(modifier.weight(1f).clip(shape).background(paletteColor(Palette.BG_ELEV)).border(1.dp, paletteColor(Palette.GLASS_EDGE), shape).clickable(onClick = onClick)
            .padding(horizontal = 4.dp, vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Icon(painterResource(icon), contentDescription = null, tint = paletteColor(Palette.ACCENT_TEXT), modifier = Modifier.size(18.dp))
        Text(word, fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.W600, color = paletteColor(Palette.TEXT), maxLines = lines, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
    }
}

/** A room (.np-device-item): 15, 10 of padding, corners of 8; the one playing here (.is-current) brass on its soft fill, bold. */
@Composable
internal fun PopRoom(name: String, outputs: String?, here: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(8.dp)
    Column(modifier.fillMaxWidth().clip(shape).let { if (here) it.background(paletteColor(Palette.ACCENT_SOFT)) else it }
            .clickable(onClick = onClick).padding(10.dp)) {
        Text(name, fontSize = 15.sp, lineHeight = 19.sp, fontWeight = if (here) FontWeight.W600 else FontWeight.W400,
            color = paletteColor(if (here) Palette.ACCENT_TEXT else Palette.TEXT), maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (outputs != null) Text(outputs, fontSize = 12.sp, lineHeight = 15.sp, color = paletteColor(Palette.TEXT_FAINT), maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}
