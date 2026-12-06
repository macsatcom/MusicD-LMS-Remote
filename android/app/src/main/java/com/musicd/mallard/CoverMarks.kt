package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import com.musicd.mallard.client.CoverMark

/**
 * The service's mark at the top right of the cover this box is (owner, 4 Dec, item 202): Qobuz's Q or TIDAL's diamonds
 * as an album tile wears it ([TileSource]), in the tile's PROPORTION to the cover's side (core [CoverMark]) — Now playing,
 * the mini player, the Shelf bar and each cell of a bookmark's 2 × 2. None for a file of the library. The page's
 * cover-mark.js / cover-mark.css draw the same. [page]: an album page's cover, which wears the smaller page badge (item 206,
 * CoverMark.PAGE_*); [modifier] goes on the chip (a parity key).
 */
@Composable
internal fun BoxScope.ServiceMark(source: String?, page: Boolean = false, modifier: Modifier = Modifier) {
    val icon = when (CoverMark.of(source)) {
        "qobuz" -> R.drawable.src_qobuz; "tidal" -> R.drawable.src_tidal; "spotify" -> R.drawable.src_spotify; "yousee" -> R.drawable.src_yousee
        "telmore" -> R.drawable.src_telmore; else -> null } ?: return
    BoxWithConstraints(Modifier.matchParentSize()) {
        val s = if (maxWidth < maxHeight) maxWidth else maxHeight
        val chip = if (page) CoverMark.PAGE_CHIP else CoverMark.CHIP
        val inset = if (page) CoverMark.PAGE_INSET else CoverMark.INSET
        val round = if (page) CoverMark.PAGE_ROUND else CoverMark.ROUND
        val glyph = if (page) CoverMark.PAGE_GLYPH else CoverMark.GLYPH
        Box(Modifier.align(Alignment.TopEnd).padding(s * inset).then(modifier).size(s * chip).clip(RoundedCornerShape(s * round))
            .background(Color(0x9E0A0E14)), contentAlignment = Alignment.Center) {
            Icon(painterResource(icon), contentDescription = null, tint = Color.White.copy(alpha = 0.92f), modifier = Modifier.size(s * glyph))
        }
    }
}
