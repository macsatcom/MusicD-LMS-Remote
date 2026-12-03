// @ts-check
"use strict";
// Recently played (lib/browse.js history; the plugin's Browse.pm is held to it by lib/plugin-parity.test.js): each album
// ONCE. Two copies of an album played, or two parts of a set, become one main album — Mallard App's grid stopped on the
// same album twice (item 129).
const test = require("node:test");
const assert = require("node:assert");
const search = require("./search");
const browse = require("./browse");

const NOW = 1764547200000, DAY = 864e5;
const ROWS = [["Mezzanine", "Massive Attack"], ["Mezzanine (Deluxe)", "Massive Attack"], ["Funhouse", "P!nk"]];
const recs = ROWS.map(([title, subtitle], i) => /** @type {any} */ ({ ...search.indexRecord({ id: String(300 + i), offset: i, title, subtitle }) }));
recs[1].versionOf = 0;   // the deluxe copy is shown as Mezzanine
const index = { records: recs, shown: recs.filter((r) => r.versionOf === undefined), byId: new Map(recs.map((r) => [String(r.id), r])), byOffset: new Map(recs.map((r) => [r.offset, r])) };
const offsets = (/** @type {any[]} */ plays, count = 24) => browse.history(index, plays, count, NOW).map((/** @type {any} */ r) => r.offset);

test("two copies played are one album, at the newest play's place", () => {
  const plays = [{ ts: NOW - DAY, album: "Mezzanine (Deluxe)", artist: "Massive Attack" }, { ts: NOW - 2 * DAY, album: "Funhouse", artist: "P!nk" },
    { ts: NOW - 3 * DAY, album: "Mezzanine", artist: "Massive Attack" }];
  assert.deepEqual(offsets(plays), [0, 2]);
});

test("the count is of albums, not of plays", () => {
  const plays = [{ ts: NOW - DAY, album: "Mezzanine", artist: "Massive Attack" }, { ts: NOW - 2 * DAY, album: "Mezzanine (Deluxe)", artist: "Massive Attack" },
    { ts: NOW - 3 * DAY, album: "Funhouse", artist: "P!nk" }];
  assert.deepEqual(offsets(plays, 2), [0, 2]);
});
