// @ts-check
"use strict";
/*
 * The mini player's kicker (public/mt-kicker.js, item 86) cuts the server's format words as Mallard's core
 * NowPlayingView.formatWord does — the same cases as NowFormatTest.kt — and puts the room first.
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/** @type {any} */ const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "mt-kicker.js"), "utf8"),
  { window: win, document: { getElementById: () => null } });
const { formatWord, kicker } = win.__mtKicker;

test("the format as Mallard's mini player cuts it (NowFormatTest.kt)", () => {
  assert.strictEqual(formatWord({ kind: "lossless", text: "FLAC 24/96 · ReplayGain −6.2 dB" }), "FLAC 24/96");
  assert.strictEqual(formatWord({ kind: "opus", text: "Opus 256 kbps · 24/48" }), "Opus 256");
  assert.strictEqual(formatWord({ kind: "lossy", text: "MP3 320 kbps" }), "MP3 320");
  assert.strictEqual(formatWord({ kind: "opus", text: "256kbps" }), "Opus 256");   // an older Opus text is named
  assert.strictEqual(formatWord(null), "");
  assert.strictEqual(formatWord({ kind: "lossless", text: "" }), "");
});

test("the room first, then the format; either alone", () => {
  assert.strictEqual(kicker("Kitchen", { kind: "lossless", text: "FLAC 16/44.1" }), "Kitchen · FLAC 16/44.1");
  assert.strictEqual(kicker("Kitchen", null), "Kitchen");
  assert.strictEqual(kicker("", { kind: "lossy", text: "AAC 256 kbps" }), "AAC 256");
});
