// @ts-check
"use strict";
// .github/mallard-notes.sh: the notes Mallard's update offer shows (mallard.json "notes"). A CHANGELOG entry wraps onto
// indented lines; the notes carry the WHOLE entry, never only its first line (v0.7.0's offer stopped mid-sentence).
const test = require("node:test");
const assert = require("node:assert");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

const SCRIPT = path.join(__dirname, "..", ".github", "mallard-notes.sh");
/** @param {string} input @param {string[]} [args] */
const notes = (input, args = []) => execFileSync("bash", [SCRIPT, ...args], { input, encoding: "utf8" }).trim();

test("a wrapped entry comes whole, joined into one line", () => {
  const md = "- Added - Plays on from its cache when Lyrion can't be reached; Add to Listen Later for\n" +
    "  albums you don't have.\n- Fixed - A start-up crash.\n";
  assert.strictEqual(notes(md, ["all"]),
    "- Added - Plays on from its cache when Lyrion can't be reached; Add to Listen Later for albums you don't have.\n" +
    "- Fixed - A start-up crash.");
});

test("without 'all', only entries naming Mallard — the name may be on a wrapped line", () => {
  const md = "- Fixed - Web search no longer waits.\n- Fixed - The play button follows the phone's own player\n" +
    "  in Mallard.\n\nSome paragraph.\n- Changed - Mallard's animation.\n";
  assert.strictEqual(notes(md),
    "- Fixed - The play button follows the phone's own player in Mallard.\n- Changed - Mallard's animation.");
});

test("as many whole entries as fit in 1200 characters, none cut", () => {
  const line = "- Fixed - " + "x".repeat(500) + "\n";
  const out = notes(line + line + line, ["all"]).split("\n");
  assert.strictEqual(out.length, 2);
  for (const l of out) assert.strictEqual(l.length, 510);
});

test("nothing to say: empty", () => {
  assert.strictEqual(notes("Just words.\n", ["all"]), "");
});
