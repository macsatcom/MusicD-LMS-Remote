// @ts-check
"use strict";
// Now playing's title (item 128): a trailing "(…)" goes on a line of its own under the title, smaller and dimmer.
// The web's rule is app.js setNpTrack's regex; Mallard's core NowTitle.split is its copy (NowTitleTest runs this table).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const app = fs.readFileSync(path.join(__dirname, "..", "public", "app.js"), "utf8");
const at = app.indexOf("function setNpTrack(");
const src = /const m = (\/.*\/)\.exec\(title\);/.exec(app.slice(at, at + 800));
assert.ok(src, "setNpTrack's regex not found");
const RE = new Function("return " + src[1])();
/** @param {string} t */
const split = (t) => { const m = RE.exec(t); return m ? [m[1], m[2]] : [t, null]; };

const CASES = [
  ["Behind the Lines (2007 Remaster)", "Behind the Lines", "(2007 Remaster)"],
  ["Hangover Sex (with Viktoria Tolstoy)", "Hangover Sex", "(with Viktoria Tolstoy)"],
  ["Blues 365(Live)", "Blues 365", "(Live)"],
  ["Duchess", "Duchess", null],
  ["(Untitled)", "(Untitled)", null],
  ["Song (Part 1) Reprise", "Song (Part 1) Reprise", null],
  ["A (b (c))", "A (b (c))", null],
  ["Track (one) (two)", "Track (one)", "(two)"],
];

test("a trailing (…) is its own line; anything else stays whole", () => {
  for (const [title, main, sub] of CASES) assert.deepStrictEqual(split(title), [main, sub], title);
});
