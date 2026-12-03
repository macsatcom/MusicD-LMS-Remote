// @ts-check
"use strict";
/*
 * An album grid's ⋯, always there (item 155; public/page-menu.js = Mallard core PageMenu.kt, PageMenuTest holds the
 * same table): what it offers on a page of albums and on the Library, how the Library's view is named to the server,
 * and the heading's words.
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/** @type {any} */ const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "page-menu.js"), "utf8"), { window: win, URLSearchParams });
const { viewOf, pageOf, heading } = win.__pageMenu;
const plain = (x) => JSON.parse(JSON.stringify(x));

test("a page of albums: Play all, Add all to queue, Tags…, Select — each album once", () => {
  assert.deepStrictEqual(plain(pageOf(null, [3, 3, 1, NaN, 2.5, 7])),
    { count: 3, offsets: [3, 1, 7], rows: ["play", "queue", "tags", "select"] });
  assert.strictEqual(pageOf(null, []), null, "no albums, no menu");
  assert.strictEqual(pageOf(null, undefined), null);
});

test("the Library: its whole view is the page — Tags… and Select, never a queue of everything", () => {
  assert.deepStrictEqual(plain(pageOf({ total: 1179, query: "sort=year&dir=desc&genre=Rock&genre=!Jazz&played=6&tag=Late+night" }, [1, 2])),
    { count: 1179, view: { sort: "year", dir: "desc", genre: ["Rock", "!Jazz"], played: "6", tag: ["Late night"] }, rows: ["tags", "select"] });
  assert.deepStrictEqual(plain(pageOf({ total: 0, query: "genre=Polka" }, [])).rows, [], "a view that matches nothing offers nothing");
});

test("a view named to the server as /api/library/albums reads it", () => {
  assert.deepStrictEqual(plain(viewOf("")), {});
  assert.deepStrictEqual(plain(viewOf("prefix=be&seed=42&decade=1990")), { prefix: "be", seed: "42", decade: ["1990"] });
});

test("an artist's page adds Tag this artist… (item 156), even with no album of theirs shown", () => {
  assert.deepStrictEqual(plain(pageOf(null, [4, 5], " Low ")),
    { count: 2, offsets: [4, 5], rows: ["play", "queue", "tags", "artist", "select"], artist: "Low" });
  assert.deepStrictEqual(plain(pageOf(null, [], "Low")), { count: 0, artist: "Low", rows: ["artist"] });
  assert.deepStrictEqual(plain(pageOf(null, [1], "")).rows, ["play", "queue", "tags", "select"], "no artist, no row");
});

test("the heading says how many (PageMenuTest)", () => {
  assert.strictEqual(heading(1), "1 album on this page");
  assert.strictEqual(heading(1234), "1,234 albums on this page");
});

test("the Artists wall's heading and rows (item 163; ArtistsWallTest)", () => {
  const { LABELS } = win.__pageMenu;
  assert.strictEqual(heading(1006, "artist"), "1,006 artists on this page");
  assert.strictEqual(heading(1, "artist"), "1 artist on this page");
  assert.deepStrictEqual([LABELS.artistsTags, LABELS.artistsSelect], ["Tags…", "Select artists"]);
});
