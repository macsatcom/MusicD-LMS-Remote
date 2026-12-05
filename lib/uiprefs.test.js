// @ts-check
"use strict";
/*
 * Settings → Appearance on the web is Mallard's (public/ui-prefs.js, index.html; owner, 4 Dec, item 197): the same rows in
 * the same order, the same choices and words (core SetupSettings.kt, SettingsMallard.kt), the same columns (Wall.kt
 * WallPrefs.cols — WallTest's cases), no theme picker and no sample-rate switch.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), "utf8");
/** @type {any} */ const ctx = { window: {} };   // no document: only the rules load
vm.runInNewContext(read("public/ui-prefs.js"), ctx);
const U = ctx.window.UiPrefs;
const KT = "android/app/src/main/java/com/musicd/mallard/SettingsMallard.kt";
const CORE = "android/core/src/main/kotlin/com/musicd/mallard/client/SetupSettings.kt";

test("the columns are Mallard's (WallTest)", () => {
  const p = (/** @type {any} */ o) => U.clean(o);
  assert.equal(U.cols(p({}), 412, 915), 3, "a phone");
  assert.equal(U.cols(p({}), 800, 1280), 5, "a tablet upright");
  assert.equal(U.cols(p({}), 1024, 768), 7, "a tablet on its side");
  assert.equal(U.cols(p({}), 1400, 900), 9, "a desktop");
  assert.equal(U.cols(p({ tile: "1.5" }), 412, 915), 2, "bigger tiles, fewer columns");
  assert.equal(U.cols(p({ tile: "0.5" }), 412, 915), 6, "smaller tiles, more");
  assert.equal(U.cols(p({ layout: "2", tile: "0.5" }), 412, 915), 2, "fixed");
  assert.equal(U.cols(p({ layout: "list" }), 412, 915), 3, "a list asks the same as Auto");
});

test("a wall's count is the page's own until a layout or size is chosen, then whole rows", () => {
  assert.equal(U.count(U.clean({}), 412, 915), 0);
  assert.equal(U.count(U.clean({ layout: "2" }), 412, 915), 24);
  assert.equal(U.count(U.clean({ tile: "0.5" }), 1400, 900), 36, "18 columns, two rows");
  assert.equal(U.count(U.clean({ layout: "list" }), 1400, 900), 24);
  assert.deepEqual(JSON.parse(JSON.stringify(U.clean({ text: "3", layout: "4", tile: "1.25" }))),
    { text: "1", title: "1", menu: "1", layout: "auto", tile: "1.25" }, "only what a choice offers");
});

test("the choices and their words are Mallard's", () => {
  const core = read(CORE);
  for (const [name, key] of [["TEXT", "text"], ["LAYOUT", "layout"], ["TILE", "tile"]]) {
    const m = core.match(new RegExp("val " + name + " = listOf\\((.*)\\)\\n"));
    assert.ok(m, name + " in SetupSettings.kt");
    const kt = [...m[1].matchAll(/Choice\("([^"]*)", "([^"]*)"\)/g)].map((x) => [x[1], x[2]]);
    assert.deepEqual(JSON.parse(JSON.stringify(U.CHOICES[key])), kt, name);
  }
});

test("the Appearance pane has Mallard's rows, in Mallard's order, with Mallard's words", () => {
  const kt = read(KT);
  const names = JSON.parse("[" + kt.match(/UI_NAMES = listOf\(([^)]*)\)/)[1] + "]");
  const infos = JSON.parse("[" + kt.match(/UI_INFO = listOf\(([\s\S]*?)\)\n/)[1].replace(/,\s*$/, "") + "]");
  const html = read("public/index.html");
  const pane = html.slice(html.indexOf('data-view="pane" data-pane="appearance"'), html.indexOf('data-view="pane" data-pane="homescreen"'));
  const unesc = (/** @type {string} */ s) => s.replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  const labels = [...pane.matchAll(/<span class="settings-label">([^<]*?) <button class="settings-info-btn" data-info="([^"]*)"/g)]
    .map((m) => [unesc(m[1]), unesc(m[2])]);
  assert.deepEqual(labels.map((l) => l[0]), [...names, "Opening animation", "Split Screen Mode", "Review on the share card", "Genres on the share card"]);
  names.forEach((/** @type {string} */ n, /** @type {number} */ i) => assert.equal(labels[i][1], infos[i], n + "'s words"));
  assert.match(pane, /Opening animation[\s\S]*Split Screen Mode[\s\S]*Both saved on this device only\.[\s\S]*settings-divider[\s\S]*Review on the share card/);
  assert.doesNotMatch(pane, /theme-list|quality-toggle|Theme</, "no theme picker, no sample-rate switch");
});

test("the page is Mallard's look, the only one", () => {
  const app = read("public/app.js");
  assert.doesNotMatch(app, /THEMES|rra-theme|__setTheme|show-quality/, "no themes to choose from");
  assert.match(app, /root\.dataset\.palette = "hifi"/);
});
