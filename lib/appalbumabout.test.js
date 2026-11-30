"use strict";
// A plugin album's About is looked up by its artist alone: public/app-album.js aboutArtist, the same rule and the same
// table as Mallard's core AppRow.aboutArtist (AppsTest). The function is read out of the page's file and run here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "..", "public", "app-album.js"), "utf8");
const m = /function aboutArtist\(subtitle\) \{([^\n]*)\}/.exec(src);
const aboutArtist = m ? new Function("subtitle", m[1]) : null;

test("the page's aboutArtist is there to read", () => assert.ok(aboutArtist, "public/app-album.js aboutArtist not found"));

test("the subtitle before what a plugin adds; none without one", () => {
  assert.equal(aboutArtist("Massive Attack · 9.0"), "Massive Attack");
  assert.equal(aboutArtist("Someone New · EP"), "Someone New");
  assert.equal(aboutArtist("Run - DMC"), "Run - DMC");
  assert.equal(aboutArtist(null), "");
  assert.equal(aboutArtist("  "), "");
});
