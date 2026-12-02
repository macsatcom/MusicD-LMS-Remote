package com.musicd.mallard

import android.content.Context
import android.os.SystemClock
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.compose.animation.core.Animatable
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
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.SplashPlan
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * THE OPENING ANIMATION (owner, 2 Dec, bug-list item 97; slower and smoother, item 125): the Mallard mark being made while
 * the app finds its way back to Lyrion behind it — on opening, and on coming back after a while away (an app update starts
 * it afresh too). Lyrion's own logo (its waveform and its word, the owner's upload) comes up whole and holds long enough to
 * read; then it grows as the brass duck's head slides in from the right and the word runs into the head; Lyrion's bars dim
 * beside the whole duck, its near half is wiped away with a soft edge uncovering the mark's own waveform, and what is left
 * — half the duck and the waveform at the brass line — is the Mallard mark, its tile and its name coming up around it; then
 * it fades over the app. WHEN each thing happens is core's SplashPlan (tested there); this only draws it. Its pieces are
 * cut by tools/make-icons.py --splash (splash_lyrion, splash_duck, splash_wave), and it ends on exactly the mark.
 * Settings → Appearance → Opening animation switches it off (Store.splash).
 */
object Splash {
    /** Away this long, and the app opens with it again (it has been asleep; Lyrion may have restarted or been updated). */
    private const val AWAY_MS = 10 * 60 * 1000L
    private var pausedAt = 0L

    fun paused() { pausedAt = SystemClock.elapsedRealtime() }
    /** On resume: whether it has been away long enough to open with the animation again. */
    fun dueOnResume(): Boolean = pausedAt > 0 && SystemClock.elapsedRealtime() - pausedAt >= AWAY_MS

    /** Laid over [root] (the activity's own frame) for its time, then taken away; the app draws and connects beneath it. */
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

// The brass line's place in the mark (a 512 square): x 225-226, from 36, 440 high; the tile's corner as the launcher
// icon's (22%). The rest of the geometry is SplashPlan's.
private const val LINE_X = 225f
private const val LINE_TOP = 36f
private const val LINE_H = 440f
private const val STRIP = 4f   // the soft edge is drawn in strips this wide (the mark's units)
private val GROUND = Color(0xFF17191C)
private val TILE = Color(0xFF191B1D)
private val LINE = Color(0xFFDCB364)

@Composable
private fun SplashArt(onDone: () -> Unit) {
    val clock = remember { Animatable(0f) }
    LaunchedEffect(Unit) { clock.animateTo(1f, tween(SplashPlan.MS, easing = LinearEasing)); onDone() }
    val duck = ImageBitmap.imageResource(R.drawable.splash_duck)
    val logo = ImageBitmap.imageResource(R.drawable.splash_lyrion)
    val wave = ImageBitmap.imageResource(R.drawable.splash_wave)
    BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        val side = min(maxWidth.value * 0.62f, 300f).dp
        val f = SplashPlan.at(clock.value * SplashPlan.MS, SplashPlan.screenUnits(maxWidth.value))
        // the whole of it fades out over the app at the end
        Box(Modifier.fillMaxSize().graphicsLayer { alpha = f.all }.background(GROUND), contentAlignment = Alignment.Center) {
            Box(Modifier.size(side), contentAlignment = Alignment.Center) {
                Canvas(Modifier.fillMaxSize()) { drawSplash(f, duck, logo, wave) }
            }
            // The name under it, in the serif, as the mark settles.
            Text("Mallard", Modifier.offset(y = side * 0.5f + 34.dp), color = Color(0xFFEDEBE6).copy(alpha = f.name), fontFamily = youngSerif, fontSize = 30.sp)
        }
    }
}

private fun DrawScope.drawSplash(f: SplashPlan.Frame, duck: ImageBitmap, logo: ImageBitmap, wave: ImageBitmap) {
    val k = size.width / SplashPlan.MARK
    val px = { v: Float -> v * k }
    val whole = IntSize(size.width.roundToInt(), size.height.roundToInt())
    val duckAt = IntOffset(px(f.duckX).roundToInt(), 0)
    val far = size.width * 4
    /** Draws [what] only between [from] and [to] (the mark's units). */
    fun between(from: Float, to: Float, what: DrawScope.() -> Unit) { if (to > from) clipRect(left = px(from), top = -size.height, right = px(to), bottom = size.height * 2) { what() } }
    if (f.tile > 0f) {   // the tile behind the mark, as the launcher draws it
        drawRoundRect(TILE.copy(alpha = f.tile), cornerRadius = CornerRadius(size.width * 0.22f))
        drawRoundRect(Color.White.copy(alpha = 0.10f * f.tile), cornerRadius = CornerRadius(size.width * 0.22f), style = Stroke(1.dp.toPx()))
    }
    // Lyrion's logo, cut at the duck's middle so the word runs into the head.
    if (f.logo > 0f) between(-far, f.cut) {
        drawImage(logo, dstOffset = IntOffset(px(f.logoX).roundToInt(), px(f.logoY).roundToInt()),
            dstSize = IntSize(px(SplashPlan.LOGO_W * f.logoK).roundToInt(), px(SplashPlan.LOGO_H * f.logoK).roundToInt()), alpha = f.logo)
    }
    // The mark's waveform where the wipe has uncovered it: whole behind its front, then its soft edge in strips.
    between(-far, f.wipe) { drawImage(wave, dstSize = whole) }
    var x = f.wipe
    while (x < minOf(f.wipe + SplashPlan.FEATHER, SplashPlan.AXIS)) {
        val e = minOf(x + STRIP, f.wipe + SplashPlan.FEATHER, SplashPlan.AXIS)
        val a = SplashPlan.waveAt(f, (x + e) / 2)
        if (a > 0f) between(x, e) { drawImage(wave, dstSize = whole, alpha = a) }
        x = e
    }
    // The duck: its far half whole; its near half (up to the cut) whole until the wipe, then its soft edge in strips.
    between(f.cut, far) { drawImage(duck, dstOffset = duckAt, dstSize = whole) }
    val nearFrom = f.duckX + 38f
    between(maxOf(nearFrom, f.wipe + SplashPlan.FEATHER), f.cut) { drawImage(duck, dstOffset = duckAt, dstSize = whole) }
    x = maxOf(nearFrom, f.wipe)
    while (x < minOf(f.wipe + SplashPlan.FEATHER, f.cut)) {
        val e = minOf(x + STRIP, f.wipe + SplashPlan.FEATHER, f.cut)
        val a = SplashPlan.nearAt(f, (x + e) / 2)
        if (a > 0f) between(x, e) { drawImage(duck, dstOffset = duckAt, dstSize = whole, alpha = a) }
        x = e
    }
    // The brass line where they meet, grown from its middle.
    if (f.line > 0f) {
        val h = LINE_H * f.line
        drawRect(LINE, Offset(px(LINE_X), px(LINE_TOP + (LINE_H - h) / 2)), Size(px(2f), px(h)))
    }
}
