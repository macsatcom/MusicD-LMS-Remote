/*
 * sharecard-layout.js — the share card's layout, measured before it is drawn.
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 * Ported from Mandarin, whose web and Android cards are twins. So are ours: this file and Mallard's
 * android/core/.../client/ShareCard.kt (CardLayout) are TWO COPIES OF ONE LAYOUT, and lib/sharecard.test.js runs the
 * cases ShareCardTest.kt runs, with the same stand-in font. Change one, change both.
 *
 *   +--------------------------------------------------------+
 *   | +-----[Q]+   RELEASED 2009                             |   [Q]: the service's mark, as the tiles wear it
 *   | | cover  |   Album Title                               |   the cover again, softened, as the ground,
 *   | | 464px  |   by Artist                                 |   under a glass pane that is the whole card
 *   | |        |   [Alternative & Indie]                     |   the genres, when Appearance says so (item 199): chips
 *   | +--------+   [Shoegaze] [Dream Pop]                    |   under the artist, two rows at most (item 212)
 *   | ------------------------------------------------------ |
 *   | The review, across the whole card, under a hairline…   |
 *   | (Source: Wikipedia)                                    |
 *   |                                                 [duck] |   the duck tile: always the card's bottom-right corner
 *   +--------------------------------------------------------+
 *
 * 1200 wide; the height is a RESULT of the words (600 to 2100): everything is wrapped first, then the canvas is sized.
 * measure() needs only a width function, so it is tested without a canvas.
 */

const ShareCardLayout = (() => {
  const CARD_W = 1200;
  const MIN_CARD_H = 600;    // a card of art, title and artist
  const MAX_CARD_H = 2100;   // the backstop; DESC_MAX is what bounds the review
  const INSET = 0;           // the pane is the whole card
  const PANE_W = CARD_W - INSET * 2;
  const PANE_PAD = 56;
  const ART = 464;
  const ART_X = INSET + PANE_PAD;
  const TEXT_X = ART_X + ART + 44;
  const TEXT_W = INSET + PANE_W - PANE_PAD - TEXT_X;
  const CONTENT_W = PANE_W - PANE_PAD * 2;   // the review's column: the whole pane
  const DESC_SIZE = 33;
  const DESC_LH = 49;
  // share-sheet.js trims a review to ten sentences and 1400 characters, which wraps to about 24 lines: 27 lets the
  // longest it can send through whole. Raise one, raise the other.
  const DESC_MAX = 27;
  const RULE_GAP = 30;
  const SRC_SIZE = 20;
  const SRC_H = SRC_SIZE + 4;
  const SRC_GAP = 26;
  const META_SIZE = 26;
  const META_H = META_SIZE + 4;
  const META_GAP = 24;
  const BLOCK_GAP = 18;
  const TITLE_SIZES = [56, 48, 42, 36, 31, 27];
  const ARTIST_SIZES = [37, 32, 28, 24, 21];
  // The words as the album page sets them (item 123): the title in the serif (Young Serif, one weight; a "weight" of
  // SERIF asks for it), the artist in Manrope 600, drawn brass.
  const SERIF = 1;
  const TITLE_WEIGHT = SERIF;
  const ARTIST_WEIGHT = 600;
  // THE GENRES (owner, 4 Dec, item 199): the album's main genre and up to three more, each on a translucent chip, UNDER
  // THE ARTIST (owner, 5 Dec, item 212: "it looks silly on its own" under the cover, where item 204 put it), from the words'
  // left edge; a chip that doesn't fit starts the next row, two rows at most, never into the duck tile's column.
  const GENRE_MAX = 4;
  const GENRE_SIZE = 30;
  const GENRE_WEIGHT = 600;
  const GENRE_GAP = 24;      // the artist to the chips
  const GENRE_ROWS = 2;
  const CHIP_H = 50;
  const CHIP_PAD = 18;       // the words to the chip's ends
  const CHIP_GAP = 14;       // between chips, and between rows
  const CHIP_R = 10;
  // THE DUCK TILE is the card's bottom-right corner on every card (owner, 5 Dec, item 204), and nothing runs under it: the
  // chips stop LOGO_GAP short of its column, and the review's last line ends LOGO_GAP above it.
  const LOGO_D = 96;
  const LOGO_PAD = 32;
  const LOGO_GAP = 24;
  const GENRE_W = CARD_W - INSET - LOGO_PAD - LOGO_D - LOGO_GAP - TEXT_X;  // 484: the words' column, short of the duck's
  const LOGO_CLEAR = LOGO_PAD + LOGO_D + LOGO_GAP;                        // the card's foot to the review's last line
  // THE SERVICE'S MARK ON THE COVER (owner, 4 Dec, item 201): Qobuz's Q or TIDAL's diamonds at the cover's top right, the
  // size an album page's cover wears it (owner, 5 Dec, item 209; core CoverMark.PAGE_*: a 28 chip 8 in from the corner of
  // a 275 sleeve, a 16 glyph, 8 round), in the same proportion to the card's 464 cover. Only for those two: a file of the
  // library has none.
  const BADGE = 47;
  const BADGE_INSET = 14;
  const BADGE_ICON = 27;
  const BADGE_R = 13;
  const BADGE_SOURCES = ["qobuz", "tidal"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  /** A release as the card writes it: "20 Nov 2006", "Nov 2006", "2006", or as it came. */
  function releaseDate(raw) {
    const s = raw == null ? "" : String(raw).trim();
    if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
    m = s.match(/^(\d{4})-(\d{1,2})$/);
    if (m && +m[2] >= 1 && +m[2] <= 12) return `${MONTHS[+m[2] - 1]} ${m[1]}`;
    return s;
  }

  /** [text] wrapped to maxWidth in maxLines at most; overflow when it didn't all fit, or a word is wider than the column. */
  function wrap(width, text, maxWidth, maxLines) {
    if (!text) return { lines: [], overflow: false };
    const lines = [];
    let cur = "";
    let overflow = false;
    for (const w of String(text).split(/\s+/)) {
      const candidate = cur ? cur + " " + w : w;
      if (width(candidate) <= maxWidth) { cur = candidate; continue; }
      if (cur) lines.push(cur);
      if (lines.length >= maxLines) { cur = ""; overflow = true; break; }
      cur = w;
      if (width(w) > maxWidth) overflow = true;
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    else if (cur) overflow = true;
    return { lines, overflow };
  }

  /**
   * A title's phrases (item 119, owner: "And She Was / And She Was (E.T. Version)" reads as "And She Was /", "And She Was",
   * "(E.T. Version)"): it breaks after each " / ", the slash kept at the line's end, and a bracket at its very end is a
   * phrase of its own. Mallard's ShareCard.kt CardLayout.phrases, the same.
   */
  function phrases(text) {
    const out = [];
    for (const part of String(text).trim().split(/(?<= \/)\s+/)) if (part) out.push(part);
    const m = out.length ? /^(.*\S)\s+(\([^()]*\)|\[[^[\]]*\])$/.exec(out[out.length - 1]) : null;
    if (m) out.splice(out.length - 1, 1, m[1], m[2]);
    return out;
  }

  /**
   * A title wrapped: on one line when it fits; else each phrase starts a line of its own (wrapped within itself), as long
   * as that fits in [maxLines] — otherwise the plain wrap.
   */
  function wrapTitle(width, text, maxWidth, maxLines) {
    const plain = wrap(width, text, maxWidth, maxLines);
    const ps = phrases(text);
    if ((plain.lines.length <= 1 && !plain.overflow) || ps.length < 2) return plain;
    const lines = [];
    for (const p of ps) {
      if (lines.length >= maxLines) return plain;
      const r = wrap(width, p, maxWidth, maxLines - lines.length);
      if (r.overflow) return plain;
      lines.push(...r.lines);
    }
    return { lines, overflow: false };
  }

  /** [text] fitted: each size tried until it fits; only at the smallest is the last line cut with "…". A title ([phrased]) breaks at its phrases. */
  function fit(measureText, text, maxWidth, maxLines, weight, sizes, lhRatio, phrased) {
    let r = { lines: [], overflow: false };
    let size = sizes[0];
    for (const s of sizes) {
      size = s;
      r = (phrased ? wrapTitle : wrap)((t) => measureText(t, weight, s), text, maxWidth, maxLines);
      if (!r.overflow) break;
    }
    const lines = r.lines.slice();
    if (r.overflow && lines.length) {
      let last = lines[lines.length - 1];
      while (last.length && measureText(last + "…", weight, size) > maxWidth) last = last.slice(0, -1);
      lines[lines.length - 1] = last.replace(/\s+$/, "") + "…";
    }
    return { lines, size, lh: Math.round(size * lhRatio) };
  }

  /**
   * The genre chips: [genres] (main first, each once, four at most) as [{ text, x, y, w }] — x from the words' left edge, y
   * from the chips' top (a row 64 down) — a chip that doesn't fit the row starting the next, ending at the first that
   * fits in neither; a main genre too wide alone is cut with "…". Empty with none.
   */
  function genreChips(measureText, genres) {
    const list = [];
    for (const g of Array.isArray(genres) ? genres : []) {
      const t = g == null ? "" : String(g).trim();
      if (t && !list.includes(t) && list.length < GENRE_MAX) list.push(t);
    }
    const w = (t) => Math.ceil(measureText(t, GENRE_WEIGHT, GENRE_SIZE)) + CHIP_PAD * 2;
    const chips = [];
    let x = TEXT_X, row = 0;
    for (let t of list) {
      if (w(t) > GENRE_W) {
        if (chips.length) break;
        while (t.length && w(t + "…") > GENRE_W) t = t.slice(0, -1);
        t = t.replace(/\s+$/, "") + "…";
      }
      if (x > TEXT_X && x + w(t) > TEXT_X + GENRE_W) { row++; x = TEXT_X; }
      if (row >= GENRE_ROWS) break;
      chips.push({ text: t, x, y: row * (CHIP_H + CHIP_GAP), w: w(t) });
      x += w(t) + CHIP_GAP;
    }
    return chips;
  }

  /**
   * The card measured. measureText(text, weight, size) is a width. The review is dropped below two lines' room: one
   * orphaned line that stops mid-sentence reads as a fault, not a summary.
   */
  function measure(measureText, data) {
    const rel = releaseDate(data.releaseRaw);
    const metaText = rel ? "Released " + rel : null;
    const title = fit(measureText, data.title || "", TEXT_W, 4, TITLE_WEIGHT, TITLE_SIZES, 68 / 56, true);
    const artist = fit(measureText, "by " + (data.artist || ""), TEXT_W, 4, ARTIST_WEIGHT, ARTIST_SIZES, 48 / 37);
    const wordsH = (metaText ? META_H + META_GAP : 0) + title.lines.length * title.lh + BLOCK_GAP + artist.lines.length * artist.lh;
    const chips = genreChips(measureText, data.genres);
    const genreH = chips.length ? GENRE_GAP + chips[chips.length - 1].y + CHIP_H : 0;   // under the artist, in the words' block
    const headerTextH = wordsH + genreH;
    const headerH = Math.max(ART, headerTextH);
    const src = data.reviewSource ? String(data.reviewSource).trim() : "";
    const srcH = src ? SRC_GAP + SRC_H : 0;
    // under a review, the foot keeps the duck tile clear of its last line (the source line sits beside the tile)
    const footPad = Math.max(PANE_PAD, LOGO_CLEAR - srcH);
    const room = MAX_CARD_H - INSET * 2 - PANE_PAD - footPad - headerH - (RULE_GAP * 2 + 1) - srcH;
    const maxDesc = Math.min(DESC_MAX, Math.floor(room / DESC_LH));
    const desc = data.review && maxDesc >= 2 ? fit(measureText, String(data.review), CONTENT_W, maxDesc, 400, [DESC_SIZE], DESC_LH / DESC_SIZE) : null;
    const descH = desc ? RULE_GAP + 1 + RULE_GAP + desc.lines.length * desc.lh + srcH : 0;
    const contentH = headerH + descH;
    const foot = desc ? footPad : PANE_PAD;
    const cardH = Math.max(MIN_CARD_H, Math.min(MAX_CARD_H, contentH + PANE_PAD + foot + INSET * 2));
    const paneH = cardH - INSET * 2;
    const contentY = INSET + Math.max(PANE_PAD, Math.round((cardH - INSET * 2 - contentH - (foot - PANE_PAD)) / 2));
    const textY = contentY + Math.round((headerH - headerTextH) / 2);
    const genreY = chips.length ? textY + wordsH + GENRE_GAP : null;
    return {
      metaText, title, artist, desc, srcText: desc ? src : "", headerTextH, headerH, contentH, cardH, paneH, contentY,
      chips, genreY,
      // the duck tile's top-left corner: the card's bottom-right corner, LOGO_PAD in
      logoX: INSET + PANE_W - LOGO_PAD - LOGO_D, logoY: cardH - INSET - LOGO_PAD - LOGO_D,
      // the mark's chip: its service and its top-left corner, or null
      badge: BADGE_SOURCES.includes(String(data.source || "")) ? { source: String(data.source), x: ART_X + ART - BADGE_INSET - BADGE, y: contentY + Math.round((headerH - ART) / 2) + BADGE_INSET } : null,
      // The cover and the words are each centred against the taller of the two.
      artY: contentY + Math.round((headerH - ART) / 2),
      textY,
      ruleY: contentY + headerH + RULE_GAP,
    };
  }

  /** The review as the card carries it: ten sentences at most, and 1,400 characters, cut at a word with "…". */
  function trimReview(desc) {
    let t = String(desc).trim();
    const sentences = t.match(/[^.!?]+[.!?]+/g);
    if (sentences && sentences.length > 10) t = sentences.slice(0, 10).join(" ").trim();
    if (t.length > 1400) t = t.slice(0, 1398).replace(/\s+\S*$/, "") + "…";
    return t;
  }

  /** The saved card's name: SC_ and the time and date it was made (owner, 4 Dec, item 185: an album's long name made the
   *  copy fail), "SC_14-05-09_2026-12-04.png". Mallard's ShareCard.fileName is the same. */
  function fileName(at) {
    const d = at || new Date();
    const two = (n) => String(n).padStart(2, "0");
    return `SC_${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}_${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.png`;
  }

  return {
    measure, fit, wrap, phrases, wrapTitle, genreChips, releaseDate, trimReview, fileName,
    CARD_W, MIN_CARD_H, MAX_CARD_H, INSET, PANE_W, PANE_PAD, ART, ART_X, TEXT_X, TEXT_W, CONTENT_W,
    META_SIZE, META_H, META_GAP, BLOCK_GAP, RULE_GAP, SRC_SIZE, SRC_GAP, SERIF, TITLE_WEIGHT, ARTIST_WEIGHT,
    GENRE_MAX, GENRE_ROWS, GENRE_SIZE, GENRE_GAP, GENRE_WEIGHT, GENRE_W, CHIP_H, CHIP_PAD, CHIP_GAP, CHIP_R, LOGO_D, LOGO_PAD, LOGO_GAP, BADGE, BADGE_INSET, BADGE_ICON, BADGE_R,
  };
})();

// The suite (lib/sharecard.test.js) loads it in Node; the page with a <script> tag.
if (typeof module !== "undefined" && module.exports) module.exports = ShareCardLayout;
