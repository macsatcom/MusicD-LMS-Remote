// @ts-check
"use strict";
/*
 * Home's Bookmarks row shows each bookmark as a 2 × 2 of the first four albums its view shows (owner, 4 Dec, item 203:
 * "Bookmark carousel tiles should actually be showing the first 4 albums … pictures on the tiles in a grid"): the web's
 * home-bookmarks.js run over a stand-in page, and Mallard's row handed the same four (HomeRows.kt, HomeScreen.kt).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), "utf8");

test("each bookmark's tile carries its view's first four covers, one alone filling it", async () => {
  /** @type {any[]} */ const built = [];
  const el = { innerHTML: "", appendChild() {}, closest: () => ({ classList: { add() {}, remove() {} } }) };
  const pages = {
    "?a": [{ image_key: "k1" }, { image_key: "" }, { image_key: "k2" }, { image_key: "k3" }],
    "?b": [{ image_key: "only" }],
    "?c": [],
  };
  /** @type {any} */ const w = {
    __marks: { query: (/** @type {any} */ v) => v.q, coversOf: (/** @type {any[]} */ a) => (a || []).map((x) => x.image_key).filter(Boolean).slice(0, 4) },
    __bookmarks: { tile: (/** @type {any} */ b) => b.name },
    __buildAlbumTile: (/** @type {any} */ t) => { built.push(t); return { classList: { add() {} } }; },
  };
  const fetch = async (/** @type {string} */ u) => ({ ok: true, json: async () => u === "/api/bookmarks"
    ? { bookmarks: [{ name: "A", view: { q: "?a" } }, { name: "B", view: { q: "?b" } }, { name: "C", view: { q: "?c" } }] }
    : { albums: /** @type {any} */ (pages)[u.slice(u.lastIndexOf("&") + 1)] } });
  w.__libFacetIds = [];
  vm.runInNewContext(read("public/home-bookmarks.js"), { window: w, fetch, document: { getElementById: (/** @type {string} */ id) => (id === "home-bookmarks" ? el : null) }, Date, Promise, Map });
  w.__homeExtras(() => true);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(built.map((t) => [t.title, t.art, t.image_key]), [["A", ["k1", "k2", "k3"], "k1"], ["B", ["only"], "only"], ["C", [], null]]);
});

test("the web's tile is always the 2 × 2 (one alone fills it), as the Bookmarks screen's and Mallard's", () => {
  assert.match(read("public/style.css"), /\.home-bookmark-tile \.album-art-wrap\.is-mosaic\[data-mosaic="2"\] \{ grid-template-rows: 1fr 1fr; \}/);
});

test("Mallard's row is handed the same four and draws them in the tile's sleeve", () => {
  const rows = read("android/app/src/main/java/com/musicd/mallard/HomeRows.kt");
  assert.match(rows, /val covers: List<String>/);
  assert.match(rows, /client\.markTiles\(b\.view\) \}\.getOrElse \{ emptyList\(\) \}\.let \{ c -> BookmarkTile\(b\.id, Bookmarks\.tile\(b\), c\.map \{ it\.key \}/, "all four, not the first (each with its service, item 202)");
  assert.match(read("android/app/src/main/java/com/musicd/mallard/HomeScreen.kt"), /fourLines = true, mosaic = b\.covers, mosaicSources = b\.sources\)/);
  const tile = read("android/app/src/main/java/com/musicd/mallard/AlbumTile.kt");
  assert.match(tile, /private fun TileMosaic\(keys: List<String>/);
  assert.match(tile, /if \(keys\.size == 1\)/, "one alone fills it");
  assert.match(tile, /for \(r in 0\.\.1\) Row[\s\S]*for \(c in 0\.\.1\)/, "a 2 × 2");
});
