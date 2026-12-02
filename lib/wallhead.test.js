// @ts-check
"use strict";
/*
 * The heading over a wall (public/wall-head.js, item 86) says the top bar's words as Mallard's WallHead does: an album
 * count's thousands grouped ("Library · 1,234 albums"), nothing else touched (a year, a label's number).
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/** @type {any} */ const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "wall-head.js"), "utf8"),
  { window: win, document: { getElementById: () => null } });
const { group } = win.__wallHead;

test("an album count's thousands are grouped", () => {
  assert.strictEqual(group("Library · 1234 albums"), "Library · 1,234 albums");
  assert.strictEqual(group("Library · 12345 albums"), "Library · 12,345 albums");
  assert.strictEqual(group("  Library · 2 albums "), "Library · 2 albums");
});

test("other numbers are left as they are", () => {
  assert.strictEqual(group("Not played in 6 months"), "Not played in 6 months");
  assert.strictEqual(group("Released 1997"), "Released 1997");
  assert.strictEqual(group("4AD 1980s"), "4AD 1980s");
  assert.strictEqual(group(""), "");
});
