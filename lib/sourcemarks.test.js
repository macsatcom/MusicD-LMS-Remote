// @ts-check
"use strict";
/*
 * Spotify (Spotty) and YouSee/Telmore Musik (Music247e) albums wear their service's mark and words, as Qobuz's and
 * TIDAL's do: source-badge.js's chip and "from …" line, cover-mark.js's mark; Mallard's CoverMark and Home words the same.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), "utf8");
const NEW = [["spotify", "Spotify"], ["yousee", "YouSee"], ["telmore", "Telmore"]];

/** source-badge.js and cover-mark.js loaded over a document that makes plain elements. */
function load() {
  const el = () => { /** @type {any} */ const e = { className: "", title: "", innerHTML: "", attrs: /** @type {Record<string, string>} */ ({}), setAttribute(/** @type {string} */ k, /** @type {string} */ v) { e.attrs[k] = v; } }; return e; };
  /** @type {any} */ const w = {};
  const document = { createElement: el, querySelector: () => null, getElementById: () => null };
  vm.runInNewContext(read("public/source-badge.js"), { window: w, document });
  vm.runInNewContext(read("public/cover-mark.js"), { window: w, document });
  return w;
}

test("the web's chip, words and cover mark for Spotify, YouSee and Telmore", () => {
  const w = load();
  for (const [s, name] of NEW) {
    const b = w.__sourceBadge(s);
    assert.ok(b, s + ": a chip");
    assert.equal(b.attrs["aria-label"], name);
    assert.match(b.innerHTML, /<svg[\s\S]*<\/svg>/);
    assert.equal(w.__sourceWords(s), "from " + name);
    assert.equal(w.__coverMark(s).className, "cover-mark " + s);
  }
  assert.equal(w.__sourceBadge("deezer"), null, "a service Mallard doesn't know: none");
  assert.equal(w.__coverMark("library"), null);
});

test("a plugin's album row is still Qobuz's or TIDAL's only (Spotty's rows open no album page of Mallard's)", () => {
  const w = load();
  assert.equal(w.__rowSource({ url: "spotify:album:x" }), null);
  assert.equal(w.__rowSource({ service: "music247e" }), null);
});

test("Mallard knows the same three: its cover mark, its words, its drawables", () => {
  const core = "android/core/src/main/kotlin/com/musicd/mallard/client/";
  const mark = read(core + "CoverMark.kt"), home = read(core + "Home.kt");
  const tile = read("android/app/src/main/java/com/musicd/mallard/AlbumTile.kt"), marks = read("android/app/src/main/java/com/musicd/mallard/CoverMarks.kt");
  for (const [s, name] of NEW) {
    assert.ok(mark.includes(`"${s}"`), "CoverMark.of " + s);
    assert.ok(home.includes(`"${s}" -> "from ${name}"`), "Home words " + s);
    assert.ok(tile.includes(`"${s}" -> R.drawable.src_${s}`), "AlbumTile " + s);
    assert.ok(marks.includes(`"${s}" -> R.drawable.src_${s}`), "CoverMarks " + s);
    assert.ok(fs.existsSync(path.join(root, `android/app/src/main/res/drawable/src_${s}.xml`)), "drawable " + s);
  }
});
