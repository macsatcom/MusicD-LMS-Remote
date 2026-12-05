package com.musicd.mallard

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.core.content.ContextCompat
import androidx.core.content.res.ResourcesCompat
import com.musicd.mallard.client.CardLayout
import com.musicd.mallard.client.CardLayout.ART
import com.musicd.mallard.client.CardLayout.ART_R
import com.musicd.mallard.client.CardLayout.ART_X
import com.musicd.mallard.client.CardLayout.CARD_W
import com.musicd.mallard.client.CardLayout.CONTENT_W
import com.musicd.mallard.client.CardLayout.INSET
import com.musicd.mallard.client.CardLayout.PANE_W
import com.musicd.mallard.client.CardLayout.TEXT_X
import kotlin.math.roundToInt

/**
 * The share card drawn, as public/sharecard.js draws it (its layout measured by core's [CardLayout]): the
 * cover again, softened (drawn 24 wide and scaled back up) and darkened, as the ground; the glass pane on it; the sharp
 * cover with its hairline; the release, the title and the artist beside it; the review under a hairline with whose
 * words they are; the service's mark on the cover's corner (no Pitchfork score: item 201); the duck tile in the card's bottom-right
 * corner; the genre chips under the artist, when the card carries them (items 199, 212).
 * Manrope, as the page's canvas draws in, and the title in Young Serif (item 123); a word's top where the canvas's "top" baseline puts it (the em box's top).
 */
internal class ShareCardPainter(context: Context) {
    private val appContext = context.applicationContext
    private val faces = mapOf(400 to R.font.manrope_regular, 600 to R.font.manrope_semibold, 700 to R.font.manrope_bold, CardLayout.SERIF to R.font.young_serif)
        .mapValues { (_, id) -> runCatching { ResourcesCompat.getFont(context, id) }.getOrNull() ?: Typeface.DEFAULT }

    private fun paint(weight: Int, size: Int, color: Int = 0xFFFFFFFF.toInt()) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = faces[weight] ?: faces.getValue(400); textSize = size.toFloat(); this.color = color
    }

    /** A text's width at a weight and a size, for [CardLayout.measure]. */
    fun width(text: String, weight: Int, size: Int): Float = paint(weight, size).measureText(text)

    /** [text] with its em box's top at [top] (the canvas's textBaseline "top"); centred on [x] when [center]. */
    private fun Canvas.words(text: String, x: Float, top: Float, p: Paint, center: Boolean = false) {
        val fm = p.fontMetrics
        val ascent = -fm.ascent
        val baseline = top + p.textSize * ascent / (ascent + fm.descent)
        drawText(text, if (center) x - p.measureText(text) / 2 else x, baseline, p)
    }

    /** The card for [title] by [artist]: the release, the review and whose words, the genres, the service's mark; [cover] and [logo] where there are. */
    fun draw(title: String, artist: String, releaseRaw: String, review: String, reviewSource: String, genres: List<String>, source: String,
             cover: Bitmap?, logo: Bitmap?): Bitmap {
        val l = CardLayout.measure({ t, w, s -> width(t, w, s) }, title, artist, releaseRaw, review, reviewSource, genres, source)
        val h = l.cardH
        val bmp = Bitmap.createBitmap(CARD_W, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val fill = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        // The ground: the cover again, softened, and the two scrims over it.
        c.drawColor(0xFF12151A.toInt())
        if (cover != null) {
            val small = Bitmap.createBitmap(24, maxOf(1, (24f * h / CARD_W).roundToInt()), Bitmap.Config.ARGB_8888)
            Canvas(small).drawBitmap(cover, crop(cover, small.width.toFloat() / small.height), Rect(0, 0, small.width, small.height), fill)
            val over = (CARD_W * 0.06f).roundToInt().toFloat()
            c.drawBitmap(small, null, RectF(-over, -over, CARD_W + over, h + over), fill)
            c.drawColor(0x700C0E12)   // rgba(12,14,18,.44)
            c.drawRect(0f, 0f, CARD_W.toFloat(), h.toFloat(), Paint().apply {
                shader = LinearGradient(0f, h * 0.45f, 0f, h.toFloat(), 0x00080A0D, 0x8C080A0D.toInt(), Shader.TileMode.CLAMP)
            })
        }
        // The pane.
        val pane = RectF(INSET.toFloat(), INSET.toFloat(), (INSET + PANE_W).toFloat(), (INSET + l.paneH).toFloat())
        c.drawRoundRect(pane, CardLayout.PANE_R.toFloat(), CardLayout.PANE_R.toFloat(), Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x8012151A.toInt() })
        // No edge: the pane is the card (item 387), and its edge would be a line round it.
        // The sharp cover, clipped to its corners, and its hairline.
        val art = RectF(ART_X.toFloat(), l.artY.toFloat(), (ART_X + ART).toFloat(), (l.artY + ART).toFloat())
        c.save()
        c.clipPath(android.graphics.Path().apply { addRoundRect(art, ART_R.toFloat(), ART_R.toFloat(), android.graphics.Path.Direction.CW) })
        if (cover != null) c.drawBitmap(cover, crop(cover, 1f), art, fill) else c.drawRect(art, Paint().apply { color = 0x0FFFFFFF })
        c.restore()
        c.drawRoundRect(RectF(art.left + 0.5f, art.top + 0.5f, art.right - 0.5f, art.bottom - 0.5f), ART_R.toFloat(), ART_R.toFloat(), stroke(0x59000000))
        // The words beside it.
        var y = l.textY.toFloat()
        l.metaText?.let {
            c.words(it.uppercase(), TEXT_X.toFloat(), y, paint(600, CardLayout.META_SIZE, 0xFFC2CAD3.toInt()))
            y += CardLayout.META_H + CardLayout.META_GAP
        }
        val tp = paint(CardLayout.TITLE_WEIGHT, l.title.size)
        l.title.lines.forEachIndexed { i, line -> c.words(line, TEXT_X.toFloat(), y + i * l.title.lh, tp) }
        y += l.title.lines.size * l.title.lh + CardLayout.BLOCK_GAP
        val ap = paint(CardLayout.ARTIST_WEIGHT, l.artist.size, CardLayout.BRASS)
        l.artist.lines.forEachIndexed { i, line -> c.words(line, TEXT_X.toFloat(), y + i * l.artist.lh, ap) }
        // The hairline across the pane, the review under it, and whose words they are.
        l.desc?.let { d ->
            val rule = l.ruleY + 0.5f
            c.drawLine(ART_X.toFloat(), rule, (ART_X + CONTENT_W).toFloat(), rule, stroke(0x29FFFFFF))
            var dy = l.ruleY + 1f + CardLayout.RULE_GAP
            val dp = paint(400, d.size, 0xFFC2CAD3.toInt())
            d.lines.forEachIndexed { i, line -> c.words(line, ART_X.toFloat(), dy + i * d.lh, dp) }
            dy += d.lines.size * d.lh
            if (l.srcText.isNotEmpty()) c.words(l.srcText, ART_X.toFloat(), dy + CardLayout.SRC_GAP, paint(400, CardLayout.SRC_SIZE, 0xFFC2CAD3.toInt()))
        }
        // The genres (items 199, 212): translucent chips under the artist, in their rows.
        l.genreY?.let { gy ->
            val chipFill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x24FFFFFF }   // rgba(255,255,255,.14)
            val gp = paint(CardLayout.GENRE_WEIGHT, CardLayout.GENRE_SIZE, 0xFFEEF1F4.toInt())
            for (chip in l.chips) {
                val r = CardLayout.CHIP_R.toFloat()
                val top = gy + chip.y
                c.drawRoundRect(RectF(chip.x.toFloat(), top.toFloat(), (chip.x + chip.w).toFloat(), (top + CardLayout.CHIP_H).toFloat()), r, r, chipFill)
                c.words(chip.text, chip.x + chip.w / 2f, top + (CardLayout.CHIP_H - CardLayout.GENRE_SIZE) / 2f, gp, center = true)
            }
        }
        // The service's mark on the cover's top right (item 201), as a tile wears it: a dark rounded chip, the white glyph.
        l.badge?.let { src ->
            val icon = if (src == "qobuz") R.drawable.src_qobuz else R.drawable.src_tidal
            val chip = RectF(l.badgeX.toFloat(), l.badgeY.toFloat(), (l.badgeX + CardLayout.BADGE).toFloat(), (l.badgeY + CardLayout.BADGE).toFloat())
            c.drawRoundRect(chip, CardLayout.BADGE_R.toFloat(), CardLayout.BADGE_R.toFloat(), Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x9E0A0E14.toInt() })
            ContextCompat.getDrawable(appContext, icon)?.mutate()?.let { d ->
                val off = (CardLayout.BADGE - CardLayout.BADGE_ICON) / 2
                d.setBounds(l.badgeX + off, l.badgeY + off, l.badgeX + off + CardLayout.BADGE_ICON, l.badgeY + off + CardLayout.BADGE_ICON)
                d.setTint(0xEBFFFFFF.toInt())
                d.draw(c)
            }
        }
        // The duck tile in the card's bottom-right corner, on every card (item 204), a soft shadow under it.
        if (logo != null) {
            val d = CardLayout.LOGO_D.toFloat()
            val tile = RectF(l.logoX.toFloat(), l.logoY.toFloat(), l.logoX + d, l.logoY + d)
            c.drawRoundRect(tile, d * 0.2f, d * 0.2f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF17181B.toInt(); setShadowLayer(7f, 0f, 4f, 0x73000000) })
            c.drawBitmap(logo, null, tile, fill)
        }
        return bmp
    }

    private fun stroke(color: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1f; this.color = color }

    /** The part of [img] that fills a box of [ratio] (width over height), cropped from the middle, as the page's drawCover. */
    private fun crop(img: Bitmap, ratio: Float): Rect {
        val ir = img.width.toFloat() / img.height
        return if (ir > ratio) {
            val sw = (img.height * ratio).roundToInt(); val sx = (img.width - sw) / 2
            Rect(sx, 0, sx + sw, img.height)
        } else {
            val sh = (img.width / ratio).roundToInt(); val sy = (img.height - sh) / 2
            Rect(0, sy, img.width, sy + sh)
        }
    }
}
