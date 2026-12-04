package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.Signal

/**
 * THE SIGNAL PATH (item 180, Mandarin's SignalPathSheet): opened by a tap on Now playing's quality lines, each step of the
 * track's way from its file to the phone's output as the plugin says it once the phone confirmed it — a dot, the step and
 * what was done. The dot: green, nothing changed; brass, changed on purpose (headroom, resampling, the gain given back);
 * red, lossy (or not what was made); a hollow ring, not confirmed. Drawn over the lines it opens from, in the app's glass.
 */
@Composable
internal fun SignalPathSheet(signal: Signal?, open: Boolean, onClose: () -> Unit) {
    if (!open || signal == null || signal.steps.isEmpty()) return
    Popup(popupPositionProvider = Centred, onDismissRequest = onClose, properties = PopupProperties(focusable = true)) {
        val shape = RoundedCornerShape(16.dp)
        val faint = paletteColor(Palette.TEXT_FAINT)
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).shadow(24.dp, shape).clip(shape).background(paletteColor(Palette.BG_VEIL))
                .border(1.dp, paletteColor(Palette.GLASS_EDGE), shape).heightIn(max = 520.dp).verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("SIGNAL PATH", fontSize = 11.sp, letterSpacing = 1.2.sp, fontWeight = FontWeight.W600, color = faint)
            signal.steps.forEach { s ->
                Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Dot(s.quality, Modifier.padding(top = 5.dp))
                    Column(Modifier.weight(1f)) {
                        Text(s.title, fontSize = 14.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600, color = MaterialTheme.colorScheme.onSurface)
                        if (s.detail.isNotEmpty()) Text(s.detail, fontSize = 13.sp, lineHeight = 17.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

/** A step's dot, by what it did to the sound (Mandarin's colours). */
@Composable
private fun Dot(quality: String, modifier: Modifier) {
    val m = modifier.size(10.dp).clip(CircleShape)
    when (quality) {
        "lossless" -> Box(m.background(LOSSLESS))
        "enhanced" -> Box(m.background(MaterialTheme.colorScheme.primary))
        "lossy" -> Box(m.background(paletteColor(Palette.DANGER)))
        "pending" -> Box(m.border(1.dp, paletteColor(Palette.TEXT_FAINT), CircleShape))
        else -> Box(m.background(paletteColor(Palette.TEXT_FAINT)))
    }
}

private val LOSSLESS = Color(0xFF6FBF73)

/** The sheet in the middle of the screen, over Now playing's lines. */
private object Centred : PopupPositionProvider {
    override fun calculatePosition(anchorBounds: IntRect, windowSize: IntSize, layoutDirection: LayoutDirection, popupContentSize: IntSize): IntOffset =
        IntOffset((windowSize.width - popupContentSize.width) / 2, ((windowSize.height - popupContentSize.height) / 2).coerceAtLeast(0))
}
