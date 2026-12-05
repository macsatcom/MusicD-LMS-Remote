"use strict";
// The MPP's plugin menus as the app's own screens (lib/appalbums.js) and its icons in the app's colours (public/glyph.js;
// Mallard's core Glyph.kt runs the same pictures in GlyphTest).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { glyphPath, layoutOf, markLines, albumRow, serviceNames, serviceAlbumFinder, dressRows, withService } = require("./appalbums");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }

ok("a plugin's own picture is an icon", glyphPath("/plugins/TIDAL/html/home.png") && glyphPath("/html/images/radio.png"));
ok("a cover is not", !glyphPath("/music/123/cover.jpg") && !glyphPath("/imageproxy/x/image.jpg") && !glyphPath(undefined) && !glyphPath("url-abc"));

const cover = (t, type) => ({ row: { kind: "playable", image_key: "url-x", go: "g" }, item: { type: type || "playlist", text: t } });
const icon = (t) => ({ row: { kind: "node", image_path: "/plugins/TIDAL/html/x.png", go: "g" }, item: { type: "link", text: t } });
const lay = (xs) => layoutOf(xs.map((x) => x.row), xs.map((x) => x.item));
ok("albums with covers: the Library's grid", lay([cover("a"), cover("b"), cover("c"), cover("d")]) === "albums");
ok("an album's tracks, each with its cover: a list", lay([cover("a", "audio"), cover("b", "audio"), cover("c", "audio"), cover("d", "audio")]) === "list");
ok("categories wearing the plugin's icons: a list", lay([icon("Home"), icon("Featured"), icon("My Mix"), icon("Playlists"), icon("Albums")]) === "list");
ok("fewer than four: a list", lay([cover("a"), cover("b"), cover("c")]) === "list");

ok("an album or playlist row opens as the album page", albumRow({ kind: "playable", go: "g" }, { type: "playlist" }) && !albumRow({ kind: "playable", go: "g" }, { type: "audio" })
  && !albumRow({ kind: "node", go: "g" }, { type: "playlist" }) && !albumRow({ kind: "playable" }, { type: "playlist" }));

const q = serviceNames("Welcome To The Cruel World (Hi-Res)\nBen Harper (1994)");
ok("Qobuz's \"Album\\nArtist (Year)\"", q && q.title === "Welcome To The Cruel World (Hi-Res)" && q.artist === "Ben Harper" && q.year === 1994);
const t = serviceNames("000 CHANNEL BLACK [E]\n_BY.ALEXANDER");
ok("TIDAL's \"Album\\nArtist\", the explicit mark off", t && t.title === "000 CHANNEL BLACK" && t.artist === "_BY.ALEXANDER" && t.year === null);
ok("one line is no album's names", serviceNames("Home") === null);

const records = [{ offset: 4, extid: "qobuz:album:0886443927087" }, { offset: 9, title: "Vovin", artist: "Therion" }];
const find = serviceAlbumFinder({ records: () => records, findRecordByName: (ti, ar) => records.find((r) => r.title === ti && r.artist === ar) || null });
ok("a streaming album in the library, by its service id", (find("qobuz", { type: "playlist", text: "x\ny", presetParams: { favorites_url: "qobuz://album:0886443927087" } }) || {}).offset === 4);
ok("…or by its names", (find("qobuz", { type: "playlist", text: "Vovin\nTherion (1998)" }) || {}).offset === 9);
ok("a track or one not in the library: none", find("qobuz", { type: "audio", text: "Vovin\nTherion" }) === null && find("tidal", { type: "playlist", text: "Kid A\nRadiohead" }) === null);

const rows = [{ kind: "playable", go: "g", title: "Vovin", subtitle: "Therion (1998)", image_path: "/plugins/Qobuz/html/x.png" }];
dressRows(rows, [{ type: "playlist", text: "Vovin\nTherion (1998)" }], false);
ok("a row dressed: the plugin's icon marked, the album page, its artist and year", rows[0].glyph && rows[0].album_page && rows[0].subtitle === "Therion" && rows[0].year === 1998);
const rel = [{ kind: "node", go: "g", title: "A" }, { kind: "node", go: "g", title: "B", album: { offset: 1 } }, { kind: "text", title: "C" }, { kind: "node", go: "g", title: "D" }];
dressRows(rel, [{ type: "link", mpp_release: 1 }, { type: "link", mpp_release: 1 }, { type: "text", mpp_release: 1 }, { type: "link" }], false);
ok("a release (item 192): marked only with its page and not the library's", rel.map((r) => !!r.release).join() === "true,false,false,false");
const quiet = [{ kind: "playable", go: "g", title: "Ants From Up There", subtitle: null }];
dressRows(quiet, [{ type: "playlist", text: "Ants From Up There\nScore 8.4/10 - A stunning, sweeping record" }], true);
ok("a quiet plugin's (Pitchfork Reviews) second line never becomes a subtitle", quiet[0].subtitle === null && quiet[0].album_page);

// ---- the icons in the app's colours: the same pictures as GlyphTest.kt ----
const ctx = {}; ctx.globalThis = ctx;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "glyph.js"), "utf8"), ctx);
const { glyphAlpha } = ctx.Glyph;
/** A 6x6 picture: [edge] on the ring, [mark] in the middle 2x2, [rest] between (RGBA). */
function pic(edge, rest, mark) {
  const px = [];
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
    const ring = x === 0 || y === 0 || x === 5 || y === 5, mid = x >= 2 && x <= 3 && y >= 2 && y <= 3;
    px.push(...(ring ? edge : mid ? mark : rest));
  }
  return glyphAlpha(px, 6, 6);
}
const at = (a, x, y) => a[y * 6 + x];
const WHITE = [255, 255, 255, 255], BLACK = [0, 0, 0, 255], CLEAR = [0, 0, 0, 0], RED = [232, 55, 46, 255];
let a = pic(WHITE, WHITE, BLACK);
ok("dark strokes on a light tile (TIDAL): the strokes are the mark, the tile goes", at(a, 2, 2) === 255 && at(a, 0, 0) === 0 && at(a, 1, 1) === 0);
a = pic(BLACK, BLACK, WHITE);
ok("a light mark on a dark tile (Qobuz's own): the mark, not the tile", at(a, 2, 2) === 255 && at(a, 0, 0) === 0);
a = pic(CLEAR, CLEAR, BLACK);
ok("a dark shape on nothing (Listen Later): the shape", at(a, 2, 2) === 255 && at(a, 0, 0) === 0);
a = pic(CLEAR, WHITE, WHITE);
ok("a light shape on nothing: the whole shape", at(a, 2, 2) === 255 && at(a, 1, 1) === 255 && at(a, 0, 0) === 0);
a = pic(CLEAR, RED, WHITE);
ok("a red disc with white cut-outs (Pitchfork): the disc, the cut-outs go", at(a, 1, 1) > 200 && at(a, 2, 2) === 0 && at(a, 0, 0) === 0);
// Qobuz's album pages through Apps carry no url (its plugin's album item's url is code): the server names their service,
// so the album page can ask /api/streaming/library (and show ⊕) by service and names. TIDAL's keep their url; other apps
// get nothing.
{
  const menu = () => ({ rows: [{ kind: "playable", album_page: true, title: "Tungl" }, { kind: "playable", album_page: true, title: "Kid A", url: "tidal://album:1" }, { kind: "node", title: "Genres" }] });
  const qb = withService(menu(), "qobuz").rows, td = withService(menu(), "tidal").rows, ll = withService(menu(), "listenlater").rows;
  ok("a Qobuz album page is named by its service", qb[0].service === "qobuz" && qb[1].service === undefined && qb[2].service === undefined);
  ok("TIDAL's keep their url; another app's rows nothing", td[0].service === "tidal" && td[1].service === undefined && ll.every((r) => r.service === undefined));
}

// LMS's own menu tiles (playlists, search, TIDAL's trophy): a light tile with a thin dark mark, inside a CLEAR margin
// (8px of 512). Read as "a shape on nothing, mostly light" they were painted a solid brass square.
{
  const n = 24, px = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const margin = x < 2 || y < 2 || x >= n - 2 || y >= n - 2, stroke = x === 12 && y >= 6 && y <= 17;
    px.push(...(margin ? CLEAR : stroke ? BLACK : [233, 233, 233, 255]));
  }
  const m = glyphAlpha(px, n, n);
  ok("a light tile with a thin mark inside a clear margin: the mark, not a square", m[10 * n + 12] === 255 && m[10 * n + 5] === 0 && m[3 * n + 3] === 0 && m[0] === 0);
}

// In an album grid, what isn't an album is a line above it (markLines): a plugin's toggle, a link, a folder wearing the
// plugin's icon; an album with no cover at all is still a tile (the app's blank one), not a line.
{
  const rows = [{ kind: "do", title: "View: Genre (tap to change)" }, { kind: "link", title: "Settings" },
    { kind: "node", title: "Albums (2)", image_path: "/plugins/X/html/images/album_MTL_icon_album.png" },
    { kind: "node", title: "Promises" }, { kind: "node", title: "Mezzanine", image_key: "mz" }, { kind: "playable", title: "Hex" }];
  markLines(rows);
  ok("toggles, links and icon folders are lines; albums, with a cover or none, are tiles", rows.map((r) => !!r.line).join() === "true,true,true,false,false,false");
}

console.log(`\n${pass}/${pass + fail} app screens tests passed.`);
process.exit(fail ? 1 : 0);
