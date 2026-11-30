"use strict";
// A release's notes as the plain text the apps show (lib/releasenotes.js, bug-list item 61), on the real v1.0.89 notes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { plainNotes } = require("./releasenotes");

const changelog = fs.readFileSync(path.join(__dirname, "..", "CHANGELOG.md"), "utf8");
const v89 = (/\n## v1\.0\.89\n([\s\S]*?)\n## /.exec(changelog) || [])[1];

test("the v1.0.89 notes read as plain text: no Markdown marks, no line broken where the file wraps it", () => {
  assert.ok(v89, "CHANGELOG.md's v1.0.89 section found");
  const s = /** @type {string} */ (plainNotes(v89, 2000));
  assert.ok(!/#|\*\*|`/.test(s), "no #, ** or back-ticks: " + s.slice(0, 80));
  assert.ok(s.startsWith("What's new\n\n• Mallard helper, Mallard's own small Lyrion plugin (optional): your Qobuz and TIDAL favourites read straight from their plugins,"),
    "the heading plain, its item one line: " + s.slice(0, 160));
  assert.ok(s.includes("\n\nWhat's changed\n\n• ") && s.includes("\n\nWhat's fixed\n\n• "), "each heading after a blank line");
  assert.ok(s.endsWith("Smart Picks show on Home as soon as they are made."), "the whole of it, under 2000: " + s.slice(-60));
  for (const l of s.split("\n")) assert.ok(l === "" || l.startsWith("• ") || /^What's/.test(l), "every line a heading or an item: " + l);
});

test("over the cap: whole lines kept and … says there is more — never a word cut", () => {
  const s = /** @type {string} */ (plainNotes(v89, 600));
  assert.ok(s.length <= 600, "within the cap: " + s.length);
  assert.ok(s.endsWith("\n…"));
  const lines = s.split("\n").slice(0, -1).filter(Boolean);
  for (const l of lines) assert.ok((/** @type {string} */ (plainNotes(v89, 2000))).split("\n").includes(l), "a whole line: " + l);
});

test("links keep their words, numbered lists stay numbered, nothing is null", () => {
  assert.equal(plainNotes("See [the site](https://x.y/) and __this__.", 100), "See the site and this.");
  assert.equal(plainNotes("1. one\n   more\n2. two", 100), "1. one more\n2. two");
  assert.equal(plainNotes("  \n", 100), null);
  assert.equal(plainNotes(/** @type {any} */ (null), 100), null);
});
