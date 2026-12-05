// @ts-check
"use strict";
/*
 * The share card's layout (public/sharecard-layout.js), held to THE SAME CASES as Mallard's ShareCardTest.kt, with the
 * same stand-in font (half a size a letter): the page's card and the app's are two copies of one layout, and these two
 * suites are what keeps them one. Change a number here, change it there.
 */
const L = require("../public/sharecard-layout.js");
const fs = require("fs");
const path = require("path");

let pass = 0, fail = 0;
/** @param {string} label @param {boolean} cond */
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
/** @param {string} t @param {number} _w @param {number} size */
const font = (t, _w, size) => t.length * size * 0.5;

{
  const l = L.measure(font, { title: "White Sky", artist: "Peter Green", releaseRaw: "1982", review: "", reviewSource: "" });
  ok("a card of art, title and artist is 600 tall", l.cardH === 600);
  ok("its release line", l.metaText === "Released 1982");
  ok("the title on one line at 56 on 68", l.title.lines.join("|") === "White Sky" && l.title.size === 56 && l.title.lh === 68);
  ok("the artist with its 'by'", l.artist.lines.join("|") === "by Peter Green");
  ok("no review, no block", l.desc === null);
  ok("the cover is the taller column", l.headerH === 464);
  ok("the cover centred in the 600, 68 from the top", l.artY === (600 - 464) / 2);
  ok("the words centred against it", l.textY === 68 + Math.round((464 - l.headerTextH) / 2));
}
{
  // item 119 (owner): a title that wraps breaks at its phrases — after " / ", and before a bracket at its end
  const t = L.measure(font, { title: "And She Was / And She Was (E.T. Version)", artist: "Talking Heads", releaseRaw: "", review: "", reviewSource: "" }).title;
  ok("a wrapping title breaks at its phrases (" + t.lines.join("|") + ")", t.lines.join("|") === "And She Was /|And She Was|(E.T. Version)" && t.size === 56);
  ok("…one that fits on a line stays on it", L.measure(font, { title: "Kid A (Remastered)", artist: "Radiohead", releaseRaw: "", review: "", reviewSource: "" }).title.lines.join("|") === "Kid A (Remastered)");
  ok("…the phrases: each ' / ' kept at its line's end, a closing bracket its own", L.phrases("A / B / C (Live)").join("|") === "A /|B /|C|(Live)" && L.phrases("Plain").join("|") === "Plain");
  const many = L.measure(font, { title: "Alpha Beta Gamma Delta / E / F / G (H)", artist: "X", releaseRaw: "", review: "", reviewSource: "" }).title;
  ok("…and when its phrases need more than four lines, the plain wrap (" + many.lines.join("|") + ")", many.lines.join("|") === "Alpha Beta Gamma|Delta / E / F / G|(H)" && many.size === 56);
}
{
  // item 123 (owner): the card's words as the album page sets them — the title in the serif, the artist in Manrope 600 (brass)
  /** @type {Set<number>} */ const titleAt = new Set(); /** @type {Set<number>} */ const artistAt = new Set();
  L.measure((t, w, s) => { (/Z|^by/.test(t) ? artistAt : titleAt).add(w); return font(t, w, s); },
    { title: "A Title Long Enough To Wrap Over More Than One Line Of The Card", artist: "Zed Zulu Zane Zola Zappa Zevon", releaseRaw: "", review: "", reviewSource: "" });
  ok("the title is measured in the serif", [...titleAt].join() === String(L.SERIF) && L.TITLE_WEIGHT === L.SERIF);
  ok("the artist at 600", [...artistAt].join() === "600" && L.ARTIST_WEIGHT === 600);
  const card = fs.readFileSync(path.join(__dirname, "..", "public", "sharecard.js"), "utf8");
  ok("…drawn so: the serif face, the brass, the weights from the layout", /weight === L\.SERIF \? `400 \$\{size\}px "Young Serif"/.test(card)
    && /const BRASS = "#d4b06a"/.test(card) && /font\(L\.TITLE_WEIGHT, l\.title\.size\)/.test(card) && /fillStyle = BRASS;\s*ctx\.font = font\(L\.ARTIST_WEIGHT/.test(card));
}
{
  ok("a 580px text column", L.TEXT_W === 580);
  const mid = L.fit(font, "abc ".repeat(26).trim(), L.TEXT_W, 4, 700, [56, 48, 42, 36, 31, 27], 68 / 56);
  ok("a long title steps down: four lines first fit at 42", mid.size === 42 && mid.lines.length === 4 && !mid.lines[3].endsWith("…"));
  const long = L.fit(font, "word ".repeat(200).trim(), L.TEXT_W, 4, 700, [56, 48, 42, 36, 31, 27], 68 / 56);
  ok("only the smallest size is cut with an ellipsis", long.size === 27 && long.lines.length === 4 && long.lines[3].endsWith("…"));
  ok("the cut line still fits", font(long.lines[3], 700, 27) <= L.TEXT_W);
}
{
  const review = L.trimReview("Alpha beta gamma delta. ".repeat(80));
  const l = L.measure(font, { title: "White Sky", artist: "Peter Green", releaseRaw: "", review, reviewSource: "AllMusic" });
  const d = l.desc;
  ok("a review: 33 on 49", !!d && d.size === 33 && d.lh === 49);
  ok("the longest review the sheet sends comes through whole", !!d && d.lines.join(" ").split(/\s+/).length === review.split(/\s+/).length);
  ok("whose words they are", l.srcText === "AllMusic");
  ok("the card grows to hold it", !!d && l.contentH === 464 + 30 + 1 + 30 + d.lines.length * 49 + 26 + 24 && l.cardH === l.contentH + 56 + 152 - 50);   // the foot keeps the duck clear of the last line (item 204)
  ok("the hairline under the cover", l.ruleY === 56 + 464 + 30);
  ok("no review, no source", L.measure(font, { title: "T", artist: "A", review: "", reviewSource: "AllMusic" }).srcText === "");
}
{
  // item 212 (owner, 5 Dec: "place it under the artist name as it looks silly on its own"; items 199/204 put the chips
  // under the cover): the genres UNDER THE ARTIST, in the words' block, a chip that doesn't fit starting the next row, two
  // rows at most, never into the duck tile's column; the duck the card's bottom-right corner on every card
  const base = { title: "Loveless", artist: "My Bloody Valentine", releaseRaw: "1991", review: "", reviewSource: "" };
  const without = L.measure(font, base);
  const words = 30 + 24 + 68 + 18 + 48;   // released, title, artist
  ok("no genres: the 600 card, the duck in its corner", without.chips.length === 0 && without.genreY === null && without.cardH === 600
    && without.headerTextH === words && without.logoX === 1200 - 32 - 96 && without.logoY === 600 - 32 - 96);
  const g = ["Alternative & Indie", "Shoegaze", "Dream Pop", "Noise Pop", "Rock"];
  const l = L.measure(font, { ...base, genres: g });
  ok("main first, from the words' left edge, the next row when one doesn't fit, two rows at most (" + l.chips.map((c) => c.text + "@" + c.x + "," + c.y + "+" + c.w).join(" ") + ")",
    JSON.stringify(l.chips) === JSON.stringify([{ text: "Alternative & Indie", x: 564, y: 0, w: 321 }, { text: "Shoegaze", x: 564, y: 64, w: 156 },
      { text: "Dream Pop", x: 734, y: 64, w: 171 }]));
  ok("30 on a 50 chip, 18 to its ends, 14 apart", L.GENRE_SIZE === 30 && L.CHIP_H === 50 && L.CHIP_PAD === 18 && L.CHIP_GAP === 14);
  ok("24 under the artist, the block centred against the cover", l.headerTextH === words + 24 + 50 + 14 + 50 && l.genreY === l.textY + words + 24
    && l.textY === 68 + Math.round((464 - l.headerTextH) / 2));
  ok("nothing under the cover: still the 600 card", l.cardH === 600 && l.headerH === 464 && l.ruleY === without.ruleY);
  ok("the rows stop 24 short of the duck's column", L.GENRE_W === 484 && L.TEXT_X + L.GENRE_W + 24 === l.logoX);
  ok("one row: one chip's height", L.measure(font, { ...base, genres: ["Rock"] }).headerTextH === words + 24 + 50);
  ok("an empty list: none", (() => { const r = L.measure(font, { ...base, genres: ["", "  "] }); return r.cardH === 600 && r.headerTextH === words && r.genreY === null; })());
  const wide = L.genreChips(font, ["Alternative & Indie", "Experimental Electronic Music", "Contemporary Classical Crossover", "Noise Pop"]);
  ok("the rows end at the first that doesn't fit (" + wide.map((c) => c.text).join("|") + ")", wide.map((c) => c.text).join("|") === "Alternative & Indie|Experimental Electronic Music");
  const one = L.genreChips(font, ["x".repeat(100), "Rock"]);
  ok("a main genre too wide alone is cut with …, the next under it", one.length === 2 && one[0].text === "x".repeat(28) + "…" && one[0].w <= L.GENRE_W
    && one[1].text === "Rock" && one[1].x === 564 && one[1].y === 64);
  ok("each once, trimmed", L.genreChips(font, [" Rock ", "Rock", "Pop"]).map((c) => c.text).join("|") === "Rock|Pop");
  const tall = L.measure(font, { ...base, title: "A Title Long Enough To Take Four Whole Lines Of The Words Column Here", genres: g });
  ok("words taller than the cover: the block sets the height, the chips at its foot, clear of the duck's column",
    tall.headerH === tall.headerTextH && tall.headerH > 464 && tall.genreY + 64 + 50 === tall.contentY + tall.headerH
    && tall.chips.every((c) => c.x + c.w <= tall.logoX - 24));
  const review = "Alpha beta gamma delta. ".repeat(20).trim();
  const r0 = L.measure(font, { ...base, review, reviewSource: "(Source: Wikipedia)" });
  const r1 = L.measure(font, { ...base, review, reviewSource: "(Source: Wikipedia)", genres: ["Rock"] });
  const lastLine = (/** @type {any} */ r) => r.ruleY + 1 + 30 + r.desc.lines.length * 49;
  ok("a review's last line ends 24 over the duck, the source beside it", lastLine(r0) === r0.logoY - 24 && r0.logoY === r0.cardH - 128 && r0.contentY === 56);
  ok("…without a source too", (() => { const r = L.measure(font, { ...base, review }); return lastLine(r) === r.logoY - 24; })());
  ok("the review straight under the cover, genres or none", r1.ruleY === 56 + 464 + 30 && r1.ruleY === r0.ruleY && r1.cardH === r0.cardH);
  const card = fs.readFileSync(path.join(__dirname, "..", "public", "sharecard.js"), "utf8");
  ok("…drawn so: chips on a translucent fill, in their rows, the duck where the layout says",
    /roundRectPath\(ctx, c\.x, l\.genreY \+ c\.y, c\.w, L\.CHIP_H, L\.CHIP_R\)/.test(card) && /rgba\(255,255,255,\.14\)/.test(card)
    && /drawLogo\(ctx, logo, l\.logoX, l\.logoY, L\.LOGO_D\)/.test(card) && !/baseH/.test(card));
}
{
  // item 201 (owner): the service's mark on the cover's top right, as a tile wears it, in the tile's proportion; no score
  const base = { title: "Loveless", artist: "My Bloody Valentine", releaseRaw: "1991", review: "", reviewSource: "" };
  const l = L.measure(font, { ...base, source: "qobuz" });
  ok("the mark 14 in from the cover's top right", !!l.badge && l.badge.source === "qobuz" && l.badge.x === 56 + 464 - 14 - 47 && l.badge.y === 68 + 14);
  ok("an album page's chip (28 on 275, item 209) at 464", L.BADGE === 47 && L.BADGE_ICON === 27 && L.BADGE_R === 13);
  ok("TIDAL's too", L.measure(font, { ...base, source: "tidal" }).badge.source === "tidal");
  ok("a file of the library, or nothing said: none", L.measure(font, { ...base, source: "library" }).badge === null && L.measure(font, base).badge === null);
  ok("with genres too, 14 into the cover", (() => { const r = L.measure(font, { ...base, source: "tidal", genres: ["Rock"] }); return r.badge.y === r.artY + 14; })());
  const card = fs.readFileSync(path.join(__dirname, "..", "public", "sharecard.js"), "utf8");
  ok("…drawn, and no score drawn", /if \(l\.badge\) drawBadge\(ctx, l\.badge\)/.test(card) && !/drawScore|BEST NEW MUSIC/.test(card));
}
ok("a full date", L.releaseDate("2006-11-20") === "20 Nov 2006");
ok("a month", L.releaseDate("2006-11") === "Nov 2006");
ok("a year, trimmed", L.releaseDate(" 2006 ") === "2006");
ok("anything else as it came", L.releaseDate("2006-13") === "2006-13");
ok("nothing, no line", L.releaseDate("") === null);
ok("ten sentences at most", L.trimReview(Array.from({ length: 14 }, (_, i) => `S${i + 1}.`).join(" ")) === Array.from({ length: 10 }, (_, i) => (i ? " " : "") + `S${i + 1}.`).join(" "));
{
  const t = L.trimReview("word ".repeat(400));
  ok("1400 characters, cut at a word", t.length <= 1399 && t.endsWith("word…"));
}
ok("the file's name: SC_ and the time and date it was made, never the album's (item 185)", L.fileName(new Date(2026, 11, 4, 9, 5, 7)) === "SC_09-05-07_2026-12-04.png");

console.log(`\n${pass}/${pass + fail} share card layout tests passed.`);
if (fail) process.exit(1);
