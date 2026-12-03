// @ts-check
"use strict";
/*
 * The Tags sheets say counts as Mallard's do (public/tags.js albums = core Tags.albums; TagsTest.kt holds the same
 * table) and tidy a typed name as the server keeps it (lib/tags.js clean).
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/** @type {any} */ const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "tags.js"), "utf8"), { window: win });
const { albums, counts, clean } = win.__tags;
/** @type {any} */ const pg = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "tag-page.js"), "utf8"), { window: pg });
const { tabsOf, clock } = pg.__tagPage;
const plain = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

test("counts said as Mallard says them (TagsTest.kt)", () => {
  assert.strictEqual(albums(1), "1 album");
  assert.strictEqual(albums(0), "0 albums");
  assert.strictEqual(albums(1234), "1,234 albums");
});

test("a typed name tidied as the server keeps it", () => {
  for (const s of ["  Road \t trip ", "x".repeat(55), "", " a  b "]) assert.strictEqual(clean(s), require("./tags").clean(s));
});

test("what a tag is on, said as Mallard says it (item 156; TagsTest.kt)", () => {
  assert.strictEqual(counts({ count: 3, artists: 1, tracks: 12 }), "3 albums · 1 artist · 12 tracks");
  assert.strictEqual(counts({ count: 0, artists: 2, tracks: 0 }), "2 artists");
  assert.strictEqual(counts({ count: 1, artists: 0, tracks: 1 }), "1 album · 1 track");
  assert.strictEqual(counts({ count: 1500 }), "1,500 albums");
  assert.strictEqual(counts({ count: 0, artists: 0, tracks: 0 }), "Nothing yet");
});

test("a tag's page: its tabs are the kinds it is on; a track's length as m:ss (item 156; TagsTest.kt)", () => {
  assert.deepStrictEqual(plain(tabsOf({ album_count: 250, albums: [{}], artists: [{}, {}], tracks: [] })),
    [{ id: "albums", label: "Albums", count: 250 }, { id: "artists", label: "Artists", count: 2 }]);
  assert.deepStrictEqual(plain(tabsOf({ album_count: 0, artists: [], tracks: [{}] })), [{ id: "tracks", label: "Tracks", count: 1 }]);
  assert.deepStrictEqual(plain(tabsOf(null)), []);
  assert.deepStrictEqual([0, 5, 65, 599.6, 3600, 3725, -1, "x"].map(clock), ["", "0:05", "1:05", "10:00", "1:00:00", "1:02:05", "", ""]);
});
