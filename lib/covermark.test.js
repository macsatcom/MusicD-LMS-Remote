// @ts-check
"use strict";
/*
 * The service's mark on what is playing and on Home's bookmark tiles (owner, 4 Dec, item 202): Qobuz's or TIDAL's at
 * the cover's top right in an album tile's PROPORTION — public/cover-mark.css's percentages are Mallard's core CoverMark
 * fractions (22, 6, 13 and 6 of a 120 cover); cover-mark.js puts it on Now playing, the mini player and the Shelf bar,
 * home-bookmarks.js on each cell of a bookmark's 2 × 2; Mallard's ServiceMark on the same four.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), "utf8");
const MALLARD = "android/app/src/main/java/com/musicd/mallard/";

test("the page's proportions are Mallard's: a tile's chip as fractions of the cover", () => {
  const css = read("public/cover-mark.css");
  const kt = read("android/core/src/main/kotlin/com/musicd/mallard/client/CoverMark.kt");
  const frac = (/** @type {string} */ name) => { const m = kt.match(new RegExp("const val " + name + " = (\\d+)f / (\\d+)")); return m ? +m[1] / +m[2] : NaN; };
  const base = css.slice(css.indexOf(".cover-mark {"), css.indexOf("}", css.indexOf(".cover-mark {")));
  const pc = (/** @type {string} */ prop) => { const m = base.match(new RegExp("(?:^|[\\s;])" + prop + ": ([\\d.]+)%")); return m ? +m[1] / 100 : NaN; };
  assert.ok(Math.abs(pc("width") - frac("CHIP")) < 1e-4 && Math.abs(pc("height") - frac("CHIP")) < 1e-4, "22 of 120");
  assert.ok(Math.abs(pc("top") - frac("INSET")) < 1e-4 && Math.abs(pc("right") - frac("INSET")) < 1e-4, "6 in");
  assert.ok(Math.abs(pc("border-radius") - frac("ROUND") / frac("CHIP")) < 1e-3, "6 round, of the chip's 22");
  assert.match(css, /\.cover-mark svg \{ width: 59\.09%; height: 59\.09%;/, "13 of the chip's 22");
  assert.ok(Math.abs(13 / 22 - 0.5909) < 1e-4);
  // Now playing: from the square cover's own corner (style.css: min(100cqw, 100cqh), 22 over it, centred), the album page's size (item 209)
  assert.match(css, /--s: min\(100cqw, 100cqh\);[\s\S]*width: calc\(var\(--s\) \* \.1018\); height: calc\(var\(--s\) \* \.1018\); border-radius: calc\(var\(--s\) \* \.0291\);[\s\S]*top: calc\(22px \+ \(100cqh - var\(--s\)\) \/ 2 \+ var\(--s\) \* \.0291\);[\s\S]*right: calc\(\(100cqw - var\(--s\)\) \/ 2 \+ var\(--s\) \* \.0291\);/);
  assert.ok(Math.abs(28 / 275 - 0.1018) < 1e-4 && Math.abs(8 / 275 - 0.0291) < 1e-4);
  assert.match(css, /\.modal\.np-mode\.tab-album \.modal-art > \.cover-mark svg \{ width: 57\.14%; height: 57\.14%; \}/, "16 of the chip's 28");
  assert.match(read("public/style.css"), /\.modal\.np-mode\.tab-album \.modal-art \{ container-type: size; padding: 22px 0 14px; \}/, "the 22 the mark counts on");
});

test("cover-mark.js: Qobuz's and TIDAL's only, put once and changed only when the service does", () => {
  /** @type {any[]} */ const made = [];
  const node = (/** @type {string} */ cls) => {
    /** @type {any} */ const n = { className: cls, children: /** @type {any[]} */ ([]), parent: null,
      get classList() { const c = String(n.className).split(/\s+/); return Object.assign(c, { contains: (/** @type {string} */ x) => c.includes(x) }); },
      appendChild(/** @type {any} */ k) { k.parent = n; n.children.push(k); return k; },
      remove() { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = null; },
      querySelector(/** @type {string} */ sel) { return sel === ":scope > .cover-mark" ? n.children.find((/** @type {any} */ k) => String(k.className).split(" ")[0] === "cover-mark") || null : null; } };
    return n;
  };
  const art = node("modal-art"), box = node("mt-art-box");
  /** @type {any} */ const w = { __sourceBadge: (/** @type {string} */ s) => { const b = node("album-source-badge " + s); made.push(b); return b; } };
  vm.runInNewContext(read("public/cover-mark.js"), { window: w, document: { querySelector: () => art, getElementById: (/** @type {string} */ id) => (id === "mt-art-box" ? box : null) } });
  assert.equal(w.__coverMark("library"), null, "a file of the library: none");
  assert.equal(w.__coverMark(null), null);
  assert.equal(w.__coverMark("qobuz").className, "cover-mark qobuz");
  made.length = 0;
  w.__npSource("tidal");
  assert.deepEqual(art.children.map((/** @type {any} */ k) => k.className), ["cover-mark tidal"]);
  w.__npSource("tidal");
  assert.equal(made.length, 1, "the same service: nothing made again (it runs off the poll)");
  w.__npSource("qobuz");
  assert.deepEqual(art.children.map((/** @type {any} */ k) => k.className), ["cover-mark qobuz"], "changed");
  w.__npSource("library");
  assert.deepEqual(art.children, [], "a file of the library: taken away");
  w.__mtSource("tidal");
  assert.deepEqual(box.children.map((/** @type {any} */ k) => k.className), ["cover-mark tidal"]);
});

test("each place calls it: Now playing, the mini player, the Shelf bar, the bookmark tiles", () => {
  const app = read("public/app.js");
  assert.match(app, /window\.__npSource\(np\.source\)/);
  assert.match(app, /window\.__npSource\(null\)/, "nothing playing: none");
  assert.match(app, /paintTransportArt\(np\.image_key\); if \(window\.__mtSource\) window\.__mtSource\(np\.source\);/);
  assert.match(app, /const barSig = \[np\.line1, np\.line2, np\.line3, np\.image_key, np\.source,/, "a change of service repaints the bar");
  const html = read("public/index.html");
  assert.match(html, /<span id="mt-art-box" class="mt-art-box"><img id="mt-art" class="mt-art hidden"/);
  assert.match(html, /cover-mark\.css/); assert.match(html, /cover-mark\.js/);
  assert.match(read("public/shelf-player.js"), /window\.__putCoverMark\(\$\("#mt-art"\), key \? np\.source : null\)/);
  const shelf = read("public/shelf.html");
  assert.ok(shelf.indexOf("/source-badge.js") > -1 && shelf.indexOf("/cover-mark.js") > shelf.indexOf("/source-badge.js") && shelf.indexOf("/cover-mark.js") < shelf.indexOf("/shelf-player.js"));
  assert.match(read("public/cover-mark.css"), /\.mt-art-box > \.mt-art\.hidden ~ \.cover-mark \{ display: none; \}/, "no cover, no mark");
  // Mallard: ServiceMark in each cover's box
  assert.match(read(MALLARD + "NowPlayingScreen.kt"), /ServiceMark\(v\.source, page = true\)/, "the album page's size (item 209)");
  assert.match(read(MALLARD + "MiniPlayer.kt"), /ServiceMark\(v\.source\)/);
  assert.match(read(MALLARD + "ShelfBar.kt"), /ServiceMark\(v\.source\)/);
  const marks = read(MALLARD + "CoverMarks.kt");
  // a tile's proportion, or an album page's (item 206, page = true)
  for (const k of ["CHIP", "INSET", "ROUND", "GLYPH"]) assert.match(marks, new RegExp("if \\(page\\) CoverMark\\.PAGE_" + k + " else CoverMark\\." + k));
  assert.match(marks, /padding\(s \* inset\)\.then\(modifier\)\.size\(s \* chip\)\.clip\(RoundedCornerShape\(s \* round\)\)/);
  assert.match(marks, /Modifier\.size\(s \* glyph\)/);
});

test("a bookmark's tile: each cover its own mark, in its cell", async () => {
  /** @type {any[]} */ const grids = [];
  const el = { innerHTML: "", appendChild() {}, closest: () => ({ classList: { add() {}, remove() {} } }) };
  const mk = (/** @type {string} */ cls) => { /** @type {any} */ const n = { className: cls, kids: /** @type {any[]} */ ([]), appendChild(/** @type {any} */ k) { n.kids.push(k); return k; } }; return n; };
  /** @type {any} */ const w = {
    __marks: { query: (/** @type {any} */ v) => v.q },
    __bookmarks: { tile: (/** @type {any} */ b) => b.name },
    __coverMark: (/** @type {string} */ s) => (s === "qobuz" || s === "tidal" ? mk("cover-mark " + s) : null),
    __buildAlbumTile: () => { const wrap = mk("album-art-wrap"); grids.push(wrap); return { classList: { add() {} }, querySelector: () => wrap }; },
    __libFacetIds: [],
  };
  const pages = { "?a": [{ image_key: "k1", source: "qobuz" }, { image_key: "" }, { image_key: "k2" }, { image_key: "k3", source: "tidal" }], "?b": [{ image_key: "only", source: "tidal" }], "?c": [{ image_key: "x" }] };
  const fetch = async (/** @type {string} */ u) => ({ ok: true, json: async () => u === "/api/bookmarks"
    ? { bookmarks: [{ name: "A", view: { q: "?a" } }, { name: "B", view: { q: "?b" } }, { name: "C", view: { q: "?c" } }] }
    : { albums: /** @type {any} */ (pages)[u.slice(u.lastIndexOf("&") + 1)] } });
  vm.runInNewContext(read("public/home-bookmarks.js"), { window: w, fetch, document: { getElementById: (/** @type {string} */ id) => (id === "home-bookmarks" ? el : null), createElement: () => mk("") }, Date, Promise, Map });
  w.__homeExtras(() => true);
  await new Promise((r) => setTimeout(r, 20));
  const cells = (/** @type {any} */ wrap) => wrap.kids.map((/** @type {any} */ g) => [g.className, g.kids.map((/** @type {any} */ c) => c.kids.map((/** @type {any} */ m) => m.className).join())]);
  assert.deepEqual(cells(grids[0]), [["mosaic-marks", ["cover-mark qobuz", "", "cover-mark tidal"]]], "three covers: their own cells");
  assert.deepEqual(cells(grids[1]), [["mosaic-marks is-one", ["cover-mark tidal"]]], "one cover: the whole tile");
  assert.deepEqual(cells(grids[2]), [], "only the library's: nothing drawn over it");
});
