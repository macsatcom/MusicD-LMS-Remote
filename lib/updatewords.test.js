"use strict";
// Settings → System's update row: the server's words, and Mallard in Lyrion's (the plugin's own update through Lyrion).
// public/update-words.js; Mallard's core UpdateWords.kt holds the same words (UpdateWordsTest) — change one, change both.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/** The page's module, run with no document: what it puts on window. */
function load() {
  const win = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "update-words.js"), "utf8"), { window: win });
  return /** @type {any} */ (win).__updateWords;
}

test("the server keeps its words; in Lyrion the row updates the plugin, and Lyrion restarts", () => {
  const w = load();
  const server = { current: "1.0.89", latest: "1.0.90", available: true, channel: "release" };
  const lyrion = { current: "1.5.0", latest: "1.5.1", available: true, channel: "release", via: "lyrion" };
  assert.equal(w.title(server), "Updates");
  assert.equal(w.title(lyrion), "Mallard in Lyrion");
  assert.equal(w.applying(server), "Updating — the server restarts by itself in a minute");
  assert.equal(w.applying(lyrion), "Updating — Lyrion downloads it and restarts by itself to finish", "UpdateWords.applying's words");
  assert.equal(w.blocked({ ...lyrion, available: false, error: "Accept Lyrion's warning first" }), "Accept Lyrion's warning first");
  assert.equal(w.blocked(lyrion), null);
  // the same words as Mallard's core (UpdateWords.kt)
  const kt = fs.readFileSync(path.join(__dirname, "..", "android", "core", "src", "main", "kotlin", "com", "musicd", "mallard", "client", "UpdateWords.kt"), "utf8");
  for (const s of [w.applying(server), w.applying(lyrion), w.title(lyrion)]) assert.ok(kt.includes(`"${s}"`), s);
});

test("the foot's version says Mallard in Lyrion when the plugin answers (app.js)", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "public", "app.js"), "utf8");
  assert.match(app, /s\.via === "lyrion" \? "Mallard in Lyrion v" : "Mallard server v"/);
  assert.match(app, /restart " \+ \(via === "lyrion" \? "Lyrion" : "the extension"\)/);
});
