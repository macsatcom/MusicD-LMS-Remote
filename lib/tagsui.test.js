// @ts-check
"use strict";
/*
 * The Tags sheets say counts as Mallard's do (public/tags.js albums = core Tags.albums; TagsTest.kt holds the same
 * table) and tidy a typed name as the server keeps it (lib/tags.js clean).
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/** @type {any} */ const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "tags.js"), "utf8"), { window: win });
const { albums, clean } = win.__tags;

test("counts said as Mallard says them (TagsTest.kt)", () => {
  assert.strictEqual(albums(1), "1 album");
  assert.strictEqual(albums(0), "0 albums");
  assert.strictEqual(albums(1234), "1,234 albums");
});

test("a typed name tidied as the server keeps it", () => {
  for (const s of ["  Road \t trip ", "x".repeat(55), "", " a  b "]) assert.strictEqual(clean(s), require("./tags").clean(s));
});
