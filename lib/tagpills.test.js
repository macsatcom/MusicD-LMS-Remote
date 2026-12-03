// @ts-check
"use strict";
/*
 * An album's or an artist's tags as pills (item 165; public/tag-pills.js = Mallard core Tags.pillsOf, TagsTest holds the
 * same table): every tag it wears, the owner's then its files', each once whatever its case.
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/** @type {any} */ const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "tag-pills.js"), "utf8"), { window: win });
const { pillsOf } = win.__tagPills;
const plain = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

test("every tag it wears, the owner's then its files', each once", () => {
  assert.deepStrictEqual(plain(pillsOf(["Late night", "Shoegaze"], ["shoegaze", "Dream Pop"])), ["Late night", "Shoegaze", "Dream Pop"]);
  assert.deepStrictEqual(plain(pillsOf(["Rock", " Prog ", "", null], undefined)), ["Rock", "Prog"]);
  assert.deepStrictEqual(plain(pillsOf(undefined, undefined)), [], "no tags, no row");
});
