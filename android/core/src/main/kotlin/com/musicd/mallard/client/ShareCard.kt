package com.musicd.mallard.client

import org.json.JSONObject

/*
 * The share card, typed: what the card says (from /api/album/extras, as public/share-sheet.js's cardFields reads it),
 * and the card's layout, measured as public/sharecard.js measures it before it draws: the height is a result of the
 * words, so everything is wrapped first. Ported from Mandarin, whose web and Android cards are twins; here too the page
 * (public/sharecard.js) and this file are TWO COPIES OF ONE LAYOUT — change one, change both (CLAUDE.md, Mallard).
 */

/** What the card shows: the release (raw), the review and whose words they are, the genres, the album's service (no
 *  Pitchfork score: owner, 4 Dec, item 201). */
data class CardFields(val releaseRaw: String, val reviewText: String, val reviewSource: String, val genres: List<String> = emptyList(), val source: String = "") {
    /** What decides whether the card must be drawn again once the full answer comes. */
    val signature: String get() = listOf(releaseRaw, reviewText, reviewSource, genres.joinToString("/"), source).joinToString("|")

    companion object {
        val NONE = CardFields("", "", "")

        /** From an extras answer (none: the card with title and artist only); the review where there is one, unless the
         *  server's switch (`card.review`, Settings → Appearance; bug-list item 35) leaves it off the card. */
        fun parse(j: JSONObject?): CardFields {
            if (j == null) return NONE
            val a = j.optJSONObject("album")
            val release = text(j, "year") ?: a?.let { text(it, "year") }.orEmpty()
            val reviewOn = j.optJSONObject("card")?.optBoolean("review", true) ?: true
            val review = a?.takeIf { reviewOn }?.let { text(it, "description") }?.let(ShareCard::trimReview).orEmpty()
            // Under the review, only where its words are from, "(Source: Wikipedia)" (owner, item 200: not the plugin)
            val source = if (review.isNotEmpty()) Credits.line(a?.let { text(it, "descriptionOrigin") }).orEmpty() else ""
            // The genres only while Appearance puts them on the card (`card.genres`, off unless switched on; item 199), four at most.
            val genresOn = j.optJSONObject("card")?.optBoolean("genres", false) ?: false
            val list = j.optJSONArray("genres")
            val genres = if (!genresOn || list == null) emptyList()
                else (0 until list.length()).mapNotNull { i -> list.opt(i)?.takeIf { it != JSONObject.NULL }?.toString()?.ifEmpty { null } }.take(4)
            // The album's service (the cover's mark, item 201): the library's record's, when the sheet wasn't told.
            val service = j.optString("source", "").takeIf { it == "qobuz" || it == "tidal" }.orEmpty()
            return CardFields(release, review, source, genres, service)
        }
    }
}

/** The card's rules beside its drawing: the review trimmed, the file's name, the hint. */
object ShareCard {
    const val GENERATING = "Generating card…"
    const val FAILED = "Could not generate the card."
    const val HINT = "Tap a button above, or long-press the card to save."

    /** The review as the card carries it: ten sentences at most, and 1,400 characters, cut at a word with "…". */
    fun trimReview(desc: String): String {
        var t = desc.trim()
        val sentences = Regex("[^.!?]+[.!?]+").findAll(t).map { it.value }.toList()
        if (sentences.size > 10) t = sentences.take(10).joinToString(" ").trim()
        if (t.length > 1400) t = t.take(1398).replace(Regex("\\s+\\S*$"), "") + "…"
        return t
    }

    /** The saved card's name: SC_ and the time and date it was made (owner, 4 Dec, item 185: an album's long name made the
     *  copy fail), "SC_14-05-09_2026-12-04.png"; sharecard-layout.js fileName is the same. */
    fun fileName(at: java.time.LocalDateTime): String =
        "SC_" + at.format(java.time.format.DateTimeFormatter.ofPattern("HH-mm-ss_yyyy-MM-dd", java.util.Locale.ROOT)) + ".png"
}

/**
 * The card's layout, as sharecard.js lays it out (1200 wide, 600 to 1800 tall): the pane on the softened cover, the
 * 424 cover, the release line, the title and the artist (each up to four lines, the size stepped down until it fits),
 * and the review under a hairline across the whole pane, with whose words they are. [measure] is a font's width of a
 * text at a weight and a size (sharecard.js's ctx.measureText), so the arithmetic is held here without a canvas.
 */
object CardLayout {
    const val CARD_W = 1200
    const val MIN_CARD_H = 600
    const val MAX_CARD_H = 2100   // 1800 until the review was a fifth bigger (item 336)
    const val INSET = 0   // the pane the whole card, as the page's sharecard.js (item 387; it was inset 48)
    const val PANE_W = CARD_W - INSET * 2
    const val PANE_R = 0
    const val PANE_PAD = 56
    const val ART = 464   // 424 before item 387
    const val ART_R = 18
    const val ART_X = INSET + PANE_PAD
    const val TEXT_X = ART_X + ART + 44
    const val TEXT_W = INSET + PANE_W - PANE_PAD - TEXT_X   // as far from the right edge as the cover from the left (item 387; 44)
    const val CONTENT_W = PANE_W - PANE_PAD * 2
    /** THE DUCK TILE is the card's bottom-right corner on every card (owner, 5 Dec, item 204; sharecard-layout.js, the same),
     *  and nothing runs under it: the chips stop [LOGO_GAP] short of its column, the review's last line [LOGO_GAP] above it. */
    const val LOGO_D = 96
    const val LOGO_PAD = 32
    const val LOGO_GAP = 24
    /** THE SERVICE'S MARK ON THE COVER (owner, 4 Dec, item 201; sharecard-layout.js, the same): Qobuz's Q or TIDAL's diamonds at
     *  the cover's top right, the size an album page's cover wears it (item 209; [CoverMark].PAGE_*: a 28 chip 8 in from a 275
     *  sleeve's corner, a 16 glyph, 8 round), in the same proportion to the card's 464 cover. */
    const val BADGE = 47
    const val BADGE_INSET = 14
    const val BADGE_ICON = 27
    const val BADGE_R = 13
    const val DESC_SIZE = 33   // 31 until the pane was the whole card (item 387), as the page's sharecard.js
    const val DESC_LH = 49
    const val DESC_MAX = 27
    const val RULE_GAP = 30
    const val SRC_SIZE = 20
    const val SRC_H = SRC_SIZE + 4
    const val SRC_GAP = 26
    const val META_SIZE = 26
    const val META_H = META_SIZE + 4
    const val META_GAP = 24
    const val BLOCK_GAP = 18
    /** THE GENRES (owner, 4 Dec, item 199; sharecard-layout.js, the same): the main genre and up to three more, each on a
     *  translucent chip, UNDER THE ARTIST (owner, 5 Dec, item 212: "it looks silly on its own" under the cover), from the
     *  words' left edge; a chip that doesn't fit starts the next row, two rows at most, never into the duck tile's column. */
    const val GENRE_MAX = 4
    const val GENRE_SIZE = 30
    const val GENRE_WEIGHT = 600
    const val GENRE_GAP = 24   // the artist to the chips
    const val GENRE_ROWS = 2
    const val CHIP_H = 50
    const val CHIP_PAD = 18
    const val CHIP_GAP = 14
    const val CHIP_R = 10
    const val GENRE_W = CARD_W - INSET - LOGO_PAD - LOGO_D - LOGO_GAP - TEXT_X   // 484: the words' column, short of the duck's
    const val LOGO_CLEAR = LOGO_PAD + LOGO_D + LOGO_GAP
    private val TITLE_SIZES = listOf(56, 48, 42, 36, 31, 27)
    private val ARTIST_SIZES = listOf(37, 32, 28, 24, 21)
    /** The words as the album page sets them (item 123): the title in the serif (a "weight" of [SERIF]), the artist in Manrope 600, brass. */
    const val SERIF = 1
    const val TITLE_WEIGHT = SERIF
    const val ARTIST_WEIGHT = 600
    /** The artist's brass: the album page's (Palette ACCENT_TEXT, --accent-text). */
    const val BRASS = Palette.ACCENT_TEXT.toInt()
    private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

    /** Lines of text at one size, and their height each. */
    data class Fit(val lines: List<String>, val size: Int, val lh: Int)

    /** A genre chip: its words, its left edge, its top below the chips' top (a row [CHIP_H] + [CHIP_GAP] down) and its width. */
    data class Chip(val text: String, val x: Int, val y: Int, val w: Int)

    /** Everything measured, and where it goes: the card's height, the pane's, where its block, the cover and the words start. */
    data class Layout(val metaText: String?, val title: Fit, val artist: Fit, val desc: Fit?, val srcText: String, val headerTextH: Int, val headerH: Int,
                      val contentH: Int, val cardH: Int, val foot: Int, val chips: List<Chip> = emptyList(), val badge: String? = null,
                      val wordsH: Int = headerTextH) {
        /** The mark's chip's top-left corner (only with a [badge]). */
        val badgeX: Int get() = ART_X + ART - BADGE_INSET - BADGE
        val badgeY: Int get() = artY + BADGE_INSET
        /** Where the chips' top is, under the artist; none without them. */
        val genreY: Int? get() = if (chips.isEmpty()) null else textY + wordsH + GENRE_GAP
        val paneH: Int get() = cardH - INSET * 2
        val contentY: Int get() = INSET + maxOf(PANE_PAD, Math.round((cardH - INSET * 2 - contentH - (foot - PANE_PAD)) / 2.0).toInt())
        val artY: Int get() = contentY + Math.round((headerH - ART) / 2.0).toInt()
        val textY: Int get() = contentY + Math.round((headerH - headerTextH) / 2.0).toInt()
        /** Where the hairline is, over the review. */
        val ruleY: Int get() = contentY + headerH + RULE_GAP
        /** The duck tile's top-left corner: the card's bottom-right corner, [LOGO_PAD] in. */
        val logoX: Int get() = INSET + PANE_W - LOGO_PAD - LOGO_D
        val logoY: Int get() = cardH - INSET - LOGO_PAD - LOGO_D
    }

    /** A release as the card writes it: "20 Nov 2006", "Nov 2006", "2006", or as it came. */
    fun releaseDate(raw: String?): String? {
        val s = raw?.trim().orEmpty()
        if (s.isEmpty()) return null
        Regex("^(\\d{4})-(\\d{1,2})-(\\d{1,2})$").find(s)?.destructured?.let { (y, mo, d) ->
            if (mo.toInt() in 1..12 && d.toInt() in 1..31) return "${d.toInt()} ${MONTHS[mo.toInt() - 1]} $y"
        }
        Regex("^(\\d{4})-(\\d{1,2})$").find(s)?.destructured?.let { (y, mo) -> if (mo.toInt() in 1..12) return "${MONTHS[mo.toInt() - 1]} $y" }
        return s
    }

    /** [text] wrapped to [maxWidth] in [maxLines] at most, and whether it didn't all fit (or a word is wider than the column). */
    fun wrap(width: (String) -> Float, text: String, maxWidth: Int, maxLines: Int): Pair<List<String>, Boolean> {
        if (text.isEmpty()) return emptyList<String>() to false
        val lines = mutableListOf<String>()
        var cur = ""
        var overflow = false
        for (w in text.split(Regex("\\s+"))) {
            val candidate = if (cur.isNotEmpty()) "$cur $w" else w
            if (width(candidate) <= maxWidth) { cur = candidate; continue }
            if (cur.isNotEmpty()) lines.add(cur)
            if (lines.size >= maxLines) { cur = ""; overflow = true; break }
            cur = w
            if (width(w) > maxWidth) overflow = true
        }
        if (cur.isNotEmpty() && lines.size < maxLines) lines.add(cur) else if (cur.isNotEmpty()) overflow = true
        return lines to overflow
    }

    /**
     * A title's phrases (item 119; sharecard-layout.js phrases, the same): it breaks after each " / ", the slash kept at
     * the line's end, and a bracket at its very end is a phrase of its own.
     */
    fun phrases(text: String): List<String> {
        val out = text.trim().split(Regex("(?<= /)\\s+")).filter { it.isNotEmpty() }.toMutableList()
        val m = out.lastOrNull()?.let { Regex("^(.*\\S)\\s+(\\([^()]*\\)|\\[[^\\[\\]]*\\])$").find(it) }
        if (m != null) { out.removeAt(out.size - 1); out.add(m.groupValues[1]); out.add(m.groupValues[2]) }
        return out
    }

    /** A title wrapped: on one line when it fits; else each phrase starts a line of its own, as long as that fits — else the plain wrap. */
    fun wrapTitle(width: (String) -> Float, text: String, maxWidth: Int, maxLines: Int): Pair<List<String>, Boolean> {
        val plain = wrap(width, text, maxWidth, maxLines)
        val ps = phrases(text)
        if ((plain.first.size <= 1 && !plain.second) || ps.size < 2) return plain
        val lines = mutableListOf<String>()
        for (p in ps) {
            if (lines.size >= maxLines) return plain
            val r = wrap(width, p, maxWidth, maxLines - lines.size)
            if (r.second) return plain
            lines.addAll(r.first)
        }
        return lines to false
    }

    /** [text] fitted in [maxLines]: each of [sizes] tried until it fits; at the smallest, the last line cut with "…". A title ([phrased]) breaks at its phrases. */
    fun fit(measure: (String, Int, Int) -> Float, text: String, maxWidth: Int, maxLines: Int, weight: Int, sizes: List<Int>, lhRatio: Double, phrased: Boolean = false): Fit {
        var r: Pair<List<String>, Boolean> = emptyList<String>() to false
        var size = sizes[0]
        for (s in sizes) {
            size = s
            r = if (phrased) wrapTitle({ measure(it, weight, s) }, text, maxWidth, maxLines) else wrap({ measure(it, weight, s) }, text, maxWidth, maxLines)
            if (!r.second) break
        }
        val lines = r.first.toMutableList()
        if (r.second && lines.isNotEmpty()) {
            var last = lines.last()
            while (last.isNotEmpty() && measure("$last…", weight, size) > maxWidth) last = last.dropLast(1)
            lines[lines.size - 1] = last.trimEnd() + "…"
        }
        return Fit(lines, size, Math.round(size * lhRatio).toInt())
    }

    /** The genre chips: [genres] (main first, each once, four at most) from the words' left edge, a chip that doesn't fit the
     *  row starting the next, ending at the first that fits in neither ([GENRE_ROWS]); a main genre too wide alone cut with "…". */
    fun genreChips(measure: (String, Int, Int) -> Float, genres: List<String>): List<Chip> {
        val list = genres.map { it.trim() }.filter { it.isNotEmpty() }.distinct().take(GENRE_MAX)
        val w = { t: String -> Math.ceil(measure(t, GENRE_WEIGHT, GENRE_SIZE).toDouble()).toInt() + CHIP_PAD * 2 }
        val chips = mutableListOf<Chip>()
        var x = TEXT_X
        var row = 0
        for (g in list) {
            var t = g
            if (w(t) > GENRE_W) {
                if (chips.isNotEmpty()) break
                while (t.isNotEmpty() && w("$t…") > GENRE_W) t = t.dropLast(1)
                t = t.trimEnd() + "…"
            }
            if (x > TEXT_X && x + w(t) > TEXT_X + GENRE_W) { row++; x = TEXT_X }
            if (row >= GENRE_ROWS) break
            chips.add(Chip(t, x, row * (CHIP_H + CHIP_GAP), w(t)))
            x += w(t) + CHIP_GAP
        }
        return chips
    }

    /** The card measured: [measure] a width at a weight and a size; the review dropped below two lines' room; the genre line when there are [genres]. */
    fun measure(measure: (String, Int, Int) -> Float, title: String, artist: String, releaseRaw: String, review: String, reviewSource: String,
                genres: List<String> = emptyList(), source: String = ""): Layout {
        val metaText = releaseDate(releaseRaw)?.let { "Released $it" }
        val t = fit(measure, title, TEXT_W, 4, TITLE_WEIGHT, TITLE_SIZES, 68.0 / 56, phrased = true)
        val a = fit(measure, "by $artist", TEXT_W, 4, ARTIST_WEIGHT, ARTIST_SIZES, 48.0 / 37)
        val wordsH = (if (metaText != null) META_H + META_GAP else 0) + t.lines.size * t.lh + BLOCK_GAP + a.lines.size * a.lh
        val chips = genreChips(measure, genres)
        val genreH = if (chips.isEmpty()) 0 else GENRE_GAP + chips.last().y + CHIP_H   // under the artist, in the words' block
        val headerTextH = wordsH + genreH
        val headerH = maxOf(ART, headerTextH)
        val src = reviewSource.trim()
        val srcH = if (src.isNotEmpty()) SRC_GAP + SRC_H else 0
        // under a review, the foot keeps the duck tile clear of its last line (the source line sits beside the tile)
        val footPad = maxOf(PANE_PAD, LOGO_CLEAR - srcH)
        val room = MAX_CARD_H - INSET * 2 - PANE_PAD - footPad - headerH - (RULE_GAP * 2 + 1) - srcH
        val maxDesc = minOf(DESC_MAX, Math.floorDiv(room, DESC_LH))
        val desc = if (review.isNotEmpty() && maxDesc >= 2) fit(measure, review, CONTENT_W, maxDesc, 400, listOf(DESC_SIZE), DESC_LH.toDouble() / DESC_SIZE) else null
        val descH = if (desc != null) RULE_GAP + 1 + RULE_GAP + desc.lines.size * desc.lh + srcH else 0
        val contentH = headerH + descH
        val foot = if (desc != null) footPad else PANE_PAD
        val cardH = maxOf(MIN_CARD_H, minOf(MAX_CARD_H, contentH + PANE_PAD + foot + INSET * 2))
        return Layout(metaText, t, a, desc, if (desc != null) src else "", headerTextH, headerH, contentH, cardH, foot, chips,
            source.takeIf { it == "qobuz" || it == "tidal" }, wordsH)
    }
}

private fun num(d: Double): String = if (d % 1.0 == 0.0) d.toLong().toString() else d.toString()

/** A field's words: a number as the page writes it (2002, not 2002.0); none when it is missing, null or empty. */
private fun text(j: JSONObject, key: String): String? {
    if (!j.has(key) || j.isNull(key)) return null
    val v = j.opt(key)
    val s = if (v is Number) num(v.toDouble()) else v.toString()
    return s.ifEmpty { null }
}

