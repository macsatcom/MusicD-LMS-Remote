// @ts-check
"use strict";
/* The line under album tiles (public/tile-line.js, item 77); the same table as Mallard's TileLineTest — change one, change both. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
/** @type {any} */ const ctx = { window: {} };   // no document: only the rule loads
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public/tile-line.js"), "utf8"), ctx);
const { line } = ctx.window.TileLine;

const TABLE = [
  ["Radiohead", 1997, "16/44.1", "artist", "Radiohead"],
  ["Radiohead", 1997, "16/44.1", "year", "Radiohead · 1997"],
  ["Radiohead", 1997, "16/44.1", "quality", "Radiohead · 1997 · 16/44.1"],
  ["Radiohead", null, "24/96", "quality", "Radiohead · 24/96"],
  ["Radiohead", 0, null, "year", "Radiohead"],
  ["", 2001, "MP3", "quality", "2001 · MP3"],
  ["Björk", 1997, null, "quality", "Björk · 1997"],
  ["Björk", 1997, null, "anything", "Björk"],
];

test("the line under a tile says what the setting asks, and only what is known", () => {
  for (const [artist, year, quality, under, want] of TABLE) assert.equal(line(artist, year, quality, under), want, JSON.stringify([artist, year, quality, under]));
});
