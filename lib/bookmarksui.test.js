// @ts-check
"use strict";
/*
 * The bookmarks sheet says each view as Mallard's does (public/bookmarks.js summary = core Bookmarks.summary;
 * BookmarksTest.kt holds the same table): its sort and way, and how many Focus choices it holds.
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/** @type {any} */ const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "bookmarks.js"), "utf8"),
  { window: win, document: { getElementById: () => null } });
const { summary } = win.__bookmarks;

test("each view said as Mallard says it (BookmarksTest.kt)", () => {
  assert.strictEqual(summary({}), "Album name ↑");
  assert.strictEqual(summary({ sort: "year", dir: "desc", genre: ["Electronic"] }), "Release year ↓ · 1 in Focus");
  assert.strictEqual(summary({ sort: "random", dir: "desc", bits: ["24"], decade: ["1990", "!2000"] }), "Random · 3 in Focus");
  assert.strictEqual(summary({ sort: "plays", dir: "desc", played: "never" }), "Most played ↓ · 1 in Focus");
  assert.strictEqual(summary({ sort: "nope" }), "Album name ↑");
});

test("a Home tile's name, as Mallard's (item 183; BookmarksTest.kt): the bookmark's name and its way", () => {
  const { tile } = win.__bookmarks;
  assert.strictEqual(tile({ name: "Jazz", view: { sort: "year", dir: "desc" } }), "Jazz ↓");
  assert.strictEqual(tile({ name: "Jazz", view: { sort: "year" } }), "Jazz ↑");
  assert.strictEqual(tile({ name: " New in ", view: {} }), "New in ↑");
  assert.strictEqual(tile({ name: "Shuffle", view: { sort: "random", dir: "desc" } }), "Shuffle", "a random one has no way");
  assert.strictEqual(tile({ name: "Release year ↓ · 1 in Focus", view: { sort: "year", dir: "desc" } }), "Release year ↓ · 1 in Focus", "an arrow it already says isn't said twice");
});
