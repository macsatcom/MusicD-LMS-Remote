package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Palette

/** What the gestures are, said once (the page's #help): the first time Shelf is opened here, and after each update until Don't show again is ticked. */
@Composable
internal fun ShelfHelp(rem: Dp, onDismiss: (never: Boolean) -> Unit) {
    var never by remember { mutableStateOf(false) }
    val brass = paletteColor(Palette.ACCENT)
    // A dialog of its own over the screen, as the page's: nothing under it answers until it is dismissed.
    Dialog(onDismissRequest = { onDismiss(never) }, properties = DialogProperties(dismissOnClickOutside = false, usePlatformDefaultWidth = false)) {
    Box(Modifier.fillMaxSize().background(Color(0x8C000000)).padding(rem * 1.5f), contentAlignment = Alignment.Center) {
        val shape = RoundedCornerShape(rem * 1.1f)
        Column(Modifier.widthIn(max = rem * 30f).fillMaxWidth().shadow(24.dp, shape).clip(shape).background(paletteColor(Palette.BG_ELEV)).border(1.dp, paletteColor(Palette.BORDER), shape)
            .padding(start = rem * 1.5f, top = rem * 1.4f, end = rem * 1.5f, bottom = rem * 1.2f)) {
            Text("Flicking through the shelf", Modifier.parity("shelf.help-title").padding(bottom = rem * 0.9f), color = paletteColor(Palette.TEXT), fontFamily = youngSerif, fontSize = (rem.value * 1.4f).sp)
            Column(Modifier.parity("shelf.help-list").padding(bottom = rem * 1.2f), verticalArrangement = Arrangement.spacedBy(rem * 0.65f)) {
                for ((b, rest) in HELP) Text(buildAnnotatedString {
                    withStyle(SpanStyle(color = paletteColor(Palette.ACCENT_TEXT), fontWeight = FontWeight.W700)) { append(b) }
                    append(rest)
                }, color = paletteColor(Palette.TEXT_DIM), fontSize = (rem.value).sp, lineHeight = (rem.value * 1.4f).sp)
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Row(Modifier.parity("shelf.help-never", Contract.label("shelf.help-never")).clickable { never = !never }.padding(vertical = rem * 0.3f),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(rem * 0.55f)) {
                    Box(Modifier.size(rem * 1.15f).clip(RoundedCornerShape(3.dp)).background(if (never) brass else paletteColor(Palette.BG_ELEV_2)).border(1.dp, if (never) brass else paletteColor(Palette.TEXT_DIM), RoundedCornerShape(3.dp)),
                        contentAlignment = Alignment.Center) {
                        if (never) Icon(painterResource(R.drawable.dv_tick), contentDescription = null, tint = paletteColor(Palette.ON_ACCENT), modifier = Modifier.size(rem * 0.85f))
                    }
                    Text("Don’t show again", color = paletteColor(Palette.TEXT_DIM), fontSize = (rem.value * 0.92f).sp)
                }
                Box(Modifier.parity("shelf.help-ok", Contract.label("shelf.help-ok")).height(rem * 2.9f).clip(CircleShape).background(brass).clickable { onDismiss(never) }.padding(horizontal = rem * 1.25f),
                    contentAlignment = Alignment.Center) {
                    Text("Dismiss", color = paletteColor(Palette.ON_ACCENT), fontSize = (rem.value * 0.92f).sp, fontWeight = FontWeight.W700)
                }
            }
        }
    }
    }
}

/** The gestures, each its words in the brass and the rest (the page's help list, its keyboard's own line left to the page). */
private val HELP = listOf(
    "Swipe" to " moves one album",
    "Swipe & hold" to " keeps it turning, faster the further out you hold",
    "Flick" to " spins it, and it lands on an album three seconds later",
    "Tap" to " a spine to bring it to the front, and the front case to turn it over and open the album",
    "Hold" to " a track on the opened album to choose it, then tap more to add them — play them from under the cover",
    "The small tabs" to " at the edges fold the choices away, and bring the queue in from the right",
)
