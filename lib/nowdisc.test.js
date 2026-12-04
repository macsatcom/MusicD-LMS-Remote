"use strict";
// The disc on the track playing (bug-list item 196): which row of an album page wears it. public/now-disc.js __nowRow and
// Mallard's core NowTrack (NowTrackTest) hold the SAME rule over the same table: the album by name, then the first row of
// the track's name, each compared without case or outer spaces.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const window = {};
const document = { readyState: "complete", getElementById: () => null, documentElement: { classList: { toggle() {} } } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "now-disc.js"), "utf8"), { window, document, queueMicrotask, MutationObserver: class {}, getComputedStyle: () => ({}) });
const row = window.__nowRow;

const TITLES = ["Watch As We Rise", "Hell Remains", "We March", "Hell Remains"];
const CASES = [
  ["the album playing: its track's row", { title: "We March", album: "The Water Taste Of Blood" }, "The Water Taste Of Blood", 2],
  ["names compared without case or outer spaces", { title: " we march ", album: "the water taste of blood" }, "The Water Taste Of Blood ", 2],
  ["two rows of one name: the first", { title: "Hell Remains", album: "The Water Taste Of Blood" }, "The Water Taste Of Blood", 1],
  ["another album playing: none", { title: "We March", album: "Dark Waters" }, "The Water Taste Of Blood", -1],
  ["a track the album hasn't: none", { title: "Enemies", album: "The Water Taste Of Blood" }, "The Water Taste Of Blood", -1],
  ["nothing playing: none", null, "The Water Taste Of Blood", -1],
  ["a track with no name: none", { title: "  ", album: "The Water Taste Of Blood" }, "The Water Taste Of Blood", -1],
];

for (const [name, np, album, want] of CASES) test(name, () => assert.equal(row(TITLES, np, album), want));
