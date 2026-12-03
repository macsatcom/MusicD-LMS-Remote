// @ts-check
"use strict";
/*
 * Bookmarks' and Tags' screens (public/marks-screen.js, item 153): each row's cover asks the Library wall for its view's
 * first four albums — the same path Mallard's core Marks asks (MarksTest.kt holds the same table) — and the screens are
 * drawn with it, never the old sheets.
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const pub = (f) => fs.readFileSync(path.join(__dirname, "..", "public", f), "utf8");
/** @type {any} */ const win = {};
vm.runInNewContext(pub("marks-screen.js"), { window: win, URLSearchParams });
const { query, coversOf } = win.__marks;
const IDS = ["genre", "tag", "source", "decade", "year", "label", "type", "format", "rate", "bits", "chan", "letter", "added"];
const pathOf = (v) => "/api/library/albums?offset=0&count=4&" + query(v, IDS);

test("a row's cover asks the wall its own view, four from the top (MarksTest.kt)", () => {
  assert.strictEqual(pathOf({}), "/api/library/albums?offset=0&count=4&sort=album&dir=asc");
  assert.strictEqual(pathOf({ sort: "year", dir: "desc", genre: ["Electronic"] }), "/api/library/albums?offset=0&count=4&sort=year&dir=desc&genre=Electronic");
  assert.strictEqual(pathOf({ sort: "random", seed: 42, bits: ["24"], decade: ["1990", "!2000"] }),
    "/api/library/albums?offset=0&count=4&sort=random&dir=asc&seed=42&decade=1990&decade=%212000&bits=24");
  assert.strictEqual(pathOf({ sort: "plays", dir: "desc", played: "never", prefix: "be" }), "/api/library/albums?offset=0&count=4&sort=plays&dir=desc&played=never");
  assert.strictEqual(pathOf({ sort: "album", dir: "asc", tag: ["late night jazz"] }), "/api/library/albums?offset=0&count=4&sort=album&dir=asc&tag=late+night+jazz");
  // app.js's facet list, when it lends it, is the order (libViewQuery's)
  assert.match(pub("app.js"), /window\.__libFacetIds = LIB_FACET_IDS;/);
  assert.match(pub("app.js"), new RegExp("const LIB_FACET_IDS = \\[" + IDS.map((i) => '"' + i + '"').join(",\\s*") + "\\]"));
});

test("the covers are the first four albums that have one", () => {
  const albums = [{ image_key: "a" }, {}, { image_key: "c" }, { image_key: "" }, { image_key: "e" }, { image_key: "f" }, { image_key: "g" }];
  assert.deepStrictEqual(coversOf(albums), ["a", "c", "e", "f"]);
  assert.deepStrictEqual([...coversOf(undefined)], []);
});

test("a wall opened from the Library leaves the Library: its controls hidden, its paging stopped", () => {
  const app = pub("app.js");
  const body = app.slice(app.indexOf("function enterFullWall("), app.indexOf("async function showUnplayedWall"));
  // exitLibraryWall acts only while libraryWallActive is up: lowered first, it did nothing (Focus and Sort stayed on Bookmarks)
  assert.ok(body.indexOf("exitLibraryWall();") >= 0 && body.indexOf("exitLibraryWall();") < body.indexOf("libraryWallActive = false"));
  assert.match(app, /function exitLibraryWall\(\) \{\n\s+if \(!libraryWallActive\) return;/);
});

test("Bookmarks and Tags open as screens, each row with its cover", () => {
  const bm = pub("bookmarks.js"), tg = pub("tags.js");
  assert.match(bm, /M\.screen\("Bookmarks"/);
  assert.match(tg, /M\.screen\("Tags"/);
  for (const s of [bm, tg]) assert.match(s, /M\.row\(\{/);
  assert.doesNotMatch(bm, /__openLibSheet/);
  assert.doesNotMatch(tg.slice(tg.indexOf("function listScreen")), /__openLibSheet/);
  const html = pub("index.html");
  assert.ok(html.indexOf("/marks-screen.js") > 0 && html.indexOf("/marks-screen.js") < html.indexOf("/bookmarks.js"), "marks-screen.js loads before bookmarks.js");
  assert.ok(html.indexOf("/marks-screen.js") < html.indexOf("/tags.js"));
});
