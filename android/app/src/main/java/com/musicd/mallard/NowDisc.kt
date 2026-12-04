package com.musicd.mallard

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp

/**
 * The disc on the track playing (owner, 4 Dec, item 196: on every album page and the Queue, between the track's number
 * and its name), as the library album page's (AlbumTracks.kt): 14, brass, turning while the room plays. Turned in its
 * own layer (item 158). The web's now-disc.js draws the same.
 */
@Composable
internal fun NowDisc(playing: Boolean, modifier: Modifier, key: String) {
    val turn = if (playing) rememberInfiniteTransition(label = "disc").animateFloat(0f, 360f, infiniteRepeatable(tween(1800, easing = LinearEasing)), label = "turn") else null
    Icon(painterResource(R.drawable.np_disc), contentDescription = null, tint = MaterialTheme.colorScheme.primary,
        modifier = modifier.parity(key).size(14.dp).graphicsLayer { rotationZ = turn?.value ?: 0f })
}
