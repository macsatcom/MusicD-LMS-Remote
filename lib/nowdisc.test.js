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

// Item 198 (owner, 4 Dec: "Align all track numbers to the track being played"): every Queue row keeps a number box of two
// figures and the disc's place after it, the same measures in both apps — the number right-aligned in 20, 8, the disc's
// 14, 8 to the name — so the playing row's number stands in the column with the rest.
test("the Queue's number, disc and name are placed alike in every row, in both apps", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const css = read("public/style.css"), disc = read("public/now-disc.css"), app = read("public/app.js");
  const kt = read("android/app/src/main/java/com/musicd/mallard/QueueParts.kt");
  const rule = (src, sel) => { const i = src.indexOf(sel + " {"); assert.ok(i >= 0, sel); return src.slice(i, src.indexOf("}", i)); };
  const num = rule(css, ".queue-list .q-num");
  assert.match(num, /flex: 0 0 42px/, "20 + 8 + 14");
  assert.match(num, /padding-right: 22px/, "the disc's 14 and the 8 before it");
  assert.match(num, /margin-right: -4px/, "8 to the name under the row's 12");
  assert.match(rule(css, "#tab-queue .queue-list .q-num"), /margin-right: -6px/, "8 to the name under the row's 14");
  assert.match(rule(disc, ".queue-list .q-num .t-now"), /right: 0/, "the disc at the end of the number's box");
  assert.doesNotMatch(disc, /has-now[^{]*q-num|q-num\.has-now/, "the playing row's number is never moved");
  assert.match(app, /className: "q-num", textContent: it\.tracknum \? String\(it\.tracknum\) : ""/, "a row without a number keeps its place");
  const q = kt.slice(kt.indexOf("fun QueueRow"), kt.indexOf("private fun Tick"));
  assert.match(q, /spacedBy\(8\.dp\)\) \{\s*Box\(Modifier\.width\(20\.dp\), contentAlignment = Alignment\.CenterEnd\)/, "Mallard: the number in 20, 8 apart");
  assert.match(q, /Box\(Modifier\.size\(14\.dp\)\) \{ if \(now\) NowDisc/, "Mallard: the disc's 14 on every row");
  assert.doesNotMatch(q, /offset\(/, "Mallard: nothing moved");
});
