package com.musicd.mallard

import android.os.SystemClock
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Palette
import kotlinx.coroutines.delay

/* Offline mode's marks (owner, 4 Dec, item 174): the red line across the top, the side menu's switch, the brass "Offline" toast. */

/** The red line across the top of every screen while offline, by the switch or a lost connection. */
@Composable
internal fun BoxScope.OfflineLine() {
    if (!OfflineMode.on.value) return
    Box(Modifier.align(Alignment.TopCenter).parity("offline-line").fillMaxWidth().height(3.dp).background(Color(0xFFE53935)))
}

/** The side menu's switch (Mandarin's): 46 by 28, brass with a white knob when on, else the raised ground, outlined. */
@Composable
internal fun OfflineSwitch(on: Boolean) {
    val brass = MaterialTheme.colorScheme.primary
    val knob by animateDpAsState(if (on) 21.dp else 3.dp, tween(160), label = "offline-knob")
    val track = Modifier.size(46.dp, 28.dp).clip(CircleShape).background(if (on) brass else paletteColor(Palette.BG_ELEV_2))
    Box(if (on) track else track.border(1.dp, MaterialTheme.colorScheme.outline, CircleShape), contentAlignment = Alignment.CenterStart) {
        Box(Modifier.offset(x = knob).size(22.dp).clip(CircleShape).background(if (on) Color.White else MaterialTheme.colorScheme.onSurfaceVariant))
    }
}

/** "Offline", said over every screen for a moment: a streaming service tapped while offline. */
internal object OfflineToast {
    var at by mutableLongStateOf(0L)
        private set

    fun show() { at = SystemClock.uptimeMillis() }
}

/** [OfflineToast] as a brass pill, as the tag pills are, in the middle of the screen for 2.4 s. */
@Composable
internal fun BoxScope.OfflineToastOver() {
    val at = OfflineToast.at
    if (at == 0L) return
    var shown by remember(at) { mutableStateOf(true) }
    LaunchedEffect(at) { delay(2400); shown = false }
    val brass = MaterialTheme.colorScheme.primary
    AnimatedVisibility(shown, Modifier.align(Alignment.Center), enter = fadeIn(tween(200)), exit = fadeOut(tween(200))) {
        Text("Offline", Modifier.parity("offline-toast").clip(CircleShape).background(MaterialTheme.colorScheme.background)
            .border(1.5.dp, brass, CircleShape).padding(horizontal = 18.dp, vertical = 8.dp),
            color = brass, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600, letterSpacing = 0.01.em, maxLines = 1)
    }
}

/** What a screen that needs the server says in its place while offline (Settings → LMS server and the like). */
@Composable
internal fun OfflineNote(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        Text("Offline", color = MaterialTheme.colorScheme.primary, fontSize = 17.sp, fontWeight = FontWeight.W600)
    }
}
