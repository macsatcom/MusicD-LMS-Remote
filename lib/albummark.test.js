// @ts-check
"use strict";
/*
 * The service's mark on an ALBUM PAGE'S cover (owner, 5 Dec, item 206: "Album view screens, the streaming service logo
 * must be in the top right corner to match everywhere else"; "albums not in my library (added as a service favourite) do
 * not show a service logo. They must."): at the top right, the page's badge in proportion to the sleeve (core
 * CoverMark.PAGE_* = cover-mark.css), on the library's page and a plugin's album page alike, and on a plugin's album tiles
 * (core AppRow.source = source-badge.js __rowSource, one table: CoverMarkTest.kt runs the same rows).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), "utf8");
const MALLARD = "android/app/src/main/java/com/musicd/mallard/";

test("the album page's mark: the page badge's 28 of 275, 8 in, a 16 glyph, 8 round, as core's PAGE_*", () => {
  const css = read("public/cover-mark.css");
  const kt = read("android/core/src/main/kotlin/com/musicd/mallard/client/CoverMark.kt");
  const frac = (/** @type {string} */ name) => { const m = kt.match(new RegExp("const val " + name + " = (\\d+)f / (\\d+)")); return m ? +m[1] / +m[2] : NaN; };
  assert.equal(frac("PAGE_CHIP"), 28 / 275); assert.equal(frac("PAGE_INSET"), 8 / 275);
  assert.equal(frac("PAGE_GLYPH"), 16 / 275); assert.equal(frac("PAGE_ROUND"), 8 / 275);
  const at = css.indexOf(".modal:not(.np-mode) .modal-art > .cover-mark {");
  assert.ok(at > -1, "the album page's rule");
  const rule = css.slice(at, css.indexOf("}", at));
  const pc = (/** @type {string} */ prop) => { const m = rule.match(new RegExp("(?:^|[\\s;])" + prop + ": ([\\d.]+)%")); return m ? +m[1] / 100 : NaN; };
  assert.match(rule, /display: flex;/, "shown on the album page");
  for (const p of ["width", "height"]) assert.ok(Math.abs(pc(p) - frac("PAGE_CHIP")) < 1e-4, p);
  for (const p of ["top", "right"]) assert.ok(Math.abs(pc(p) - frac("PAGE_INSET")) < 1e-4, p + ": at the TOP RIGHT");
  assert.ok(Math.abs(pc("border-radius") - frac("PAGE_ROUND") / frac("PAGE_CHIP")) < 1e-4);
  const svg = css.match(/\.modal:not\(\.np-mode\) \.modal-art > \.cover-mark svg \{ width: ([\d.]+)%; height: \1%; \}/);
  assert.ok(svg && Math.abs(+svg[1] / 100 - frac("PAGE_GLYPH") / frac("PAGE_CHIP")) < 1e-4, "16 of the chip's 28");
});

/** [row, its source]: the one table (CoverMarkTest.kt `a plugin's album row`). */
const ROWS = [
  [{ service: "qobuz" }, "qobuz"],
  [{ service: "tidal", url: "" }, "tidal"],
  [{ url: "tidal://album:123" }, "tidal"],
  [{ url: "wimp://album:9" }, "tidal"],
  [{ url: "QOBUZ://album/abc" }, "qobuz"],
  [{ service: "deezer", url: "deezer://album:1" }, null],
  [{ url: "spotify:album:x" }, null],
  [{}, null],
];

test("a plugin's album row: its service by the row's service, else its url (core AppRow.source)", () => {
  /** @type {any} */ const w = {};
  vm.runInNewContext(read("public/source-badge.js"), { window: w, document: {} });
  for (const [r, want] of ROWS) assert.equal(w.__rowSource(r), want, JSON.stringify(r));
  assert.equal(w.__rowSource(null), null);
  const kt = read("android/core/src/test/kotlin/com/musicd/mallard/client/CoverMarkTest.kt");
  for (const [r, want] of ROWS) {
    const a = /** @type {any} */ (r);
    const args = (a.url != null ? `, url = "${a.url}"` : "") + (a.service != null ? `, service = "${a.service}"` : "");
    assert.ok(kt.includes(`row(${args.slice(2)})` + (want ? ` to "${want}"` : " to null")), "CoverMarkTest holds " + args + " → " + want);
  }
});

test("every album page wears it at the top right, and a plugin's album tiles", () => {
  // Mallard: the library page's head (phone and three columns), a plugin's album page's sleeve
  const head = read(MALLARD + "AlbumHead.kt");
  assert.match(head, /internal fun BoxScope\.SourceBadge\(source: String\?\) = ServiceMark\(source, page = true/);
  const screen = read(MALLARD + "AlbumScreen.kt");
  assert.equal((screen.match(/SourceBadge\(a\.album\.source\)/g) || []).length, 2, "phone and three columns");
  assert.doesNotMatch(screen, /BottomStart\)\)/, "never at the bottom left again");
  const page = read(MALLARD + "AppAlbumPage.kt");
  assert.equal((page.match(/Sleeve\([^)]*row\.source \?: service\?\.service\)/g) || []).length, 2);
  assert.match(page, /if \(covers\.size <= 1\) SourceBadge\(source\)/, "an album's sleeve, never a playlist's 2 x 2");
  const marks = read(MALLARD + "CoverMarks.kt");
  assert.match(marks, /val chip = if \(page\) CoverMark\.PAGE_CHIP else CoverMark\.CHIP/);
  assert.match(marks, /Alignment\.TopEnd/);
  // a plugin's album tiles: the row's service, only when the library hasn't it (its own page and tile say that)
  assert.match(read(MALLARD + "AppRowMenus.kt"), /row\.source\.takeIf \{ row\.albumOffset == null \}/);
  assert.match(read(MALLARD + "AppRowMenus.kt"), /padding\(top = \(maxWidth - 36\.dp\)\.coerceAtLeast\(6\.dp\), end = 6\.dp\)/, "⋯ at the cover's bottom right");
  assert.match(read(MALLARD + "HomeScreen.kt"), /r\.source\.takeIf \{ r\.albumOffset == null \}/);
  // the web: the album page through __albumOpening, a plugin's album by its row; the tiles; ⋯ moved down
  assert.match(read("public/album-page.js"), /w\.__putCoverMark\(art, album && \(album\.source \|\| \(album\.app && w\.__rowSource \? w\.__rowSource\(album\.app\) : null\)\)\)/);
  assert.match(read("public/apps-browser.js"), /source: r\.album \|\| r\.album_offset != null \|\| !window\.__rowSource \? null : window\.__rowSource\(r\)/);
  assert.match(read("public/style.css"), /\.app-tile-more \{ position: absolute; bottom: 6px; right: 6px;/);
});

test("the Album of the Day carries its service, so its tile wears the mark (owner, 5 Dec, item 208)", () => {
  // both answers (the plugin's and the server's) name it; both apps draw the day's album as an ordinary tile, which reads it
  assert.match(read("lms-plugin/MallardHelper/ApiBrowse.pm"), /\$done->\(200, \{ album => \{ offset => 0 \+ \$rec->\{offset\}, [^;]*image_key => \$rec->\{image_key\} \|\| undef, source => \$rec->\{source\} \|\| undef \} \}\);/);
  assert.match(read("index.js"), /res\.json\(\{ album: \{ offset: rec\.offset, [^}]*image_key: rec\.image_key \|\| null, source: rec\.source \|\| null \} \}\);/);
  assert.match(read(MALLARD + "HomeScreen.kt"), /AlbumTile\(aotd, prefs, coverPx, client, badge = "★ Today"/, "Mallard: the Library's tile (its TileSource)");
  assert.match(read("public/app.js"), /const tile = homeTile\(aotd, "home-aotd"\);/, "the page: the Home tile (buildAlbumTile's badge)");
});
