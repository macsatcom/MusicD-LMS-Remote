// @ts-check
"use strict";
/* An album's Discs tab rules (public/album-discs.js); the same table as Mallard's AlbumDiscsTest — change one, change both. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
/** @type {any} */ const ctx = { window: {} };   // no document: only the rules load
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public/album-discs.js"), "utf8"), ctx);
const R = ctx.window.AlbumDiscs;
const plain = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));   // the sandbox's arrays, as this realm's
/** @param {any[]} d */ const of = (d) => plain(R.of(d));
/** @param {any[]} d */ const list = (d) => plain(R.list(d));
/** @param {any[]} d @param {number} n */ const tracks = (d, n) => plain(R.tracks(d, n));

test("one disc has no Discs tab", () => {
  assert.deepEqual(list([1, 1, 1]), []);
  assert.deepEqual(list([0, 0]), []);
  assert.deepEqual(list([]), []);
});

test("the discs in their order", () => {
  assert.deepEqual(list([1, 1, 2, 2, 3]), [1, 2, 3]);
  assert.deepEqual(list([0, 0, 2, 0]), [1, 2]);
  assert.deepEqual(list([undefined, null, 2]), [1, 2]);
});

test("a disc not said is the one before it", () => {
  assert.deepEqual(of([0, 0, 2, 0]), [1, 1, 2, 2]);
  assert.deepEqual(tracks([0, 0, 2, 0], 2), [2, 3]);
  assert.deepEqual(tracks([1, 0, 2, 2], 1), [0, 1]);
});
