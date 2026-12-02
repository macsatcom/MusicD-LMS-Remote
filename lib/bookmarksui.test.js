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
