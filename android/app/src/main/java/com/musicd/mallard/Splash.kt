package com.musicd.mallard

import android.content.Context
import android.os.SystemClock
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * THE OPENING ANIMATION (owner, 2 Dec, bug-list item 97): 2.5 s of the Mallard mark being made while the app finds its
 * way back to Lyrion behind it — on opening, and on coming back after a while away (an app update starts it afresh too).
 * Lyrion's own logo (its waveform and its word, the owner's upload) scrolls in from the left while the brass duck's head,
 * in full, scrolls in from the right; the word runs on INTO the head and is gone, the duck's near half fades, and what is
 * left — half the duck and part of the waveform — is the Mallard mark, its tile and its name coming up around it. Its
 * pieces are cut by tools/make-icons.py --splash (splash_lyrion, splash_duck, splash_wave), and it ends on exactly the
 * mark. Settings → Appearance → Opening animation switches it off (Store.splash).
 */
object Splash {
    const val MS = 2500
    /** Away this long, and the app opens with it again (it has been asleep; Lyrion may have restarted or been updated). */
    private const val AWAY_MS = 10 * 60 * 1000L
    private var pausedAt = 0L

    fun paused() { pausedAt = SystemClock.elapsedRealtime() }
    /** On resume: whether it has been away long enough to open with the animation again. */
    fun dueOnResume(): Boolean = pausedAt > 0 && SystemClock.elapsedRealtime() - pausedAt >= AWAY_MS

    /** Laid over [root] (the activity's own frame) for its 2.5 s, then taken away; the app draws and connects beneath it. */
    fun show(context: Context, root: FrameLayout) {
        if (!Store.splash(context)) return
        if ((0 until root.childCount).any { root.getChildAt(it).tag == TAG }) return
        val view = ComposeView(context)
        view.tag = TAG
        view.setContent { SplashArt { root.removeView(view) } }
        root.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }
    private const val TAG = "mallard-splash"
}

// The mark's own geometry (a 512 square): the brass line at 225-226, the duck's axis at 229 (its first engraved column:
// the duck image's centre column, 256, lands there), the tallest bar's middle at (195.5, 255.5), 299 high; the tile's
// corner as the launcher icon's (22%). Lyrion's logo (869 x 256) has its tallest bar at (193.5, 127.5), 169 high.
private const val MARK = 512f
private const val AXIS = 229f
private const val LINE_X = 225f
private const val LINE_TOP = 36f
private const val LINE_H = 440f
private const val BAR_X = 195.5f
private const val BAR_Y = 255.5f
private const val LOGO_W = 869f
private const val LOGO_H = 256f
private const val LOGO_BAR_X = 193.5f
private const val LOGO_BAR_Y = 127.5f
private const val LOGO_K = 299f / 169f          // the logo's tallest bar as tall as the mark's
private val GROUND = Color(0xFF17191C)
private val TILE = Color(0xFF191B1D)
private val LINE = Color(0xFFDCB364)

private fun ease(t: Float): Float = FastOutSlowInEasing.transform(t.coerceIn(0f, 1f))
private fun part(t: Float, from: Float, to: Float): Float = ((t - from) / (to - from)).coerceIn(0f, 1f)

@Composable
private fun SplashArt(onDone: () -> Unit) {
    val clock = remember { Animatable(0f) }
    LaunchedEffect(Unit) { clock.animateTo(1f, tween(Splash.MS, easing = LinearEasing)); onDone() }
    val duck = androidx.compose.ui.graphics.ImageBitmap.imageResource(R.drawable.splash_duck)
    val logo = androidx.compose.ui.graphics.ImageBitmap.imageResource(R.drawable.splash_lyrion)
    val wave = androidx.compose.ui.graphics.ImageBitmap.imageResource(R.drawable.splash_wave)
    BoxWithConstraints(Modifier.fillMaxSize().background(GROUND), contentAlignment = Alignment.Center) {
        val side = min(maxWidth.value * 0.62f, 300f).dp
        val screenUnits = MARK * maxWidth.value / side.value   // the screen's width in the mark's units
        val t = clock.value * Splash.MS / 1000f               // seconds
        // 0 – 1.6 s Lyrion's logo slides in from the left until its tallest bar is the mark's; 0 – 1.0 s the duck slides in
        // from the right to its place; the word goes into the head (cut at the line, under the duck's near half, which
        // fades as the word's last letter passes); 1.5 – 2.0 s the logo's bars become the mark's, the line and the tile come
        // up; then the name.
        val slide = ease(part(t, 0f, 1.6f))
        val duckIn = ease(part(t, 0f, 1.0f))
        val nearHalf = 1f - ease(part(t, 1.15f, 1.65f))
        val become = ease(part(t, 1.5f, 2.0f))
        val settle = ease(part(t, 1.6f, 2.1f))
        Box(Modifier.size(side), contentAlignment = Alignment.Center) {
            Canvas(Modifier.fillMaxSize()) {
                val k = size.width / MARK
                val px = { v: Float -> v * k }
                if (settle > 0f) {   // the tile behind the mark, as the launcher draws it
                    drawRoundRect(TILE.copy(alpha = settle), cornerRadius = CornerRadius(size.width * 0.22f))
                    drawRoundRect(Color.White.copy(alpha = 0.10f * settle), cornerRadius = CornerRadius(size.width * 0.22f), style = Stroke(1.dp.toPx()))
                }
                // Lyrion's logo: its place at rest puts its tallest bar on the mark's; it starts with its word's end at the
                // screen's left edge.
                val restX = BAR_X - LOGO_BAR_X * LOGO_K
                val restY = BAR_Y - LOGO_BAR_Y * LOGO_K
                val startX = -(screenUnits - MARK) / 2 - 776f * LOGO_K
                val lx = startX + (restX - startX) * slide
                // Cut where the duck is (its middle, and at rest the line), so the word goes into the head, not into nothing.
                val restDx = px(AXIS - 256f)
                val startDx = px((screenUnits + MARK) / 2)
                val dx = startDx + (restDx - startDx) * duckIn
                clipRect(left = -size.width * 4, top = -size.height, right = dx + px(256f), bottom = size.height * 2) {
                    drawImage(logo, dstOffset = IntOffset(px(lx).roundToInt(), px(restY).roundToInt()),
                        dstSize = IntSize(px(LOGO_W * LOGO_K).roundToInt(), px(LOGO_H * LOGO_K).roundToInt()), alpha = 1f - become)
                }
                // The mark's own waveform as the logo's bars settle.
                if (become > 0f) drawImage(wave, dstSize = IntSize(size.width.roundToInt(), size.height.roundToInt()), alpha = become)
                // The duck: in from the right edge to its axis on the line; its near half there until the word has gone in.
                val dst = IntSize(size.width.roundToInt(), size.height.roundToInt())
                clipRect(left = dx + px(256f), top = -size.height, right = size.width * 4, bottom = size.height * 2) {
                    drawImage(duck, dstOffset = IntOffset(dx.roundToInt(), 0), dstSize = dst)
                }
                if (nearHalf > 0f) clipRect(left = -size.width * 4, top = -size.height, right = dx + px(256f), bottom = size.height * 2) {
                    drawImage(duck, dstOffset = IntOffset(dx.roundToInt(), 0), dstSize = dst, alpha = nearHalf)
                }
                // The brass line where they meet.
                if (become > 0f) drawRect(LINE.copy(alpha = become), Offset(px(LINE_X), px(LINE_TOP)), Size(px(2f), px(LINE_H)))
            }
        }
        // The name under it, in the serif, as the mark settles.
        Text("Mallard", Modifier.offset(y = side * 0.5f + 34.dp), color = Color(0xFFEDEBE6).copy(alpha = settle), fontFamily = youngSerif, fontSize = 30.sp)
    }
}
