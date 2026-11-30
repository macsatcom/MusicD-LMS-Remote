"use strict";
// The Qobuz browser's album rows: the year off "Artist (Year)", and the library's album when it has it (lib/qobuzlibrary.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { inLibrary } = require("./qobuzlibrary");

const RECS = [{ offset: 4, title: "Mezzanine", subtitle: "Massive Attack", image_key: "mz" }];
const find = (t, a) => RECS.find((r) => r.title === t && r.subtitle === a) || null;

test("an album the library has: its offset and the library's album, found by the artist without the year", () => {
  assert.deepEqual(inLibrary("Mezzanine", "Massive Attack (1998)", find),
    { year: 1998, album_offset: 4, album: { offset: 4, title: "Mezzanine", subtitle: "Massive Attack", image_key: "mz" } });
});

test("any other: its year alone; no year, none", () => {
  assert.deepEqual(inLibrary("Tungl", "Eivør (2026)", find), { year: 2026 });
  assert.deepEqual(inLibrary("Tungl", "Eivør", find), { year: null });
});
