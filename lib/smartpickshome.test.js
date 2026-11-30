// @ts-check
/*
 * Home's Smart Picks row (public/home-picks.js), run in a sandbox with a stand-in page: the owner's report
 * (2026-11-30, "they are being formed and no carousel appears") was the first visit of a day answered `building`
 * with no picks and the day then counted as loaded, so nothing asked again until the next day.
 */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = fs.readFileSync(path.join(__dirname, "..", "public", "home-picks.js"), "utf8");

/** A page with the row and Home showing; `answers` are what /api/smart-picks says, in turn. @param {any[]} answers */
function page(answers) {
  const classes = (/** @type {string[]} */ init) => {
    const set = new Set(init);
    return { add: (/** @type {string} */ c) => set.add(c), remove: (/** @type {string} */ c) => set.delete(c), contains: (/** @type {string} */ c) => set.has(c) };
  };
  const section = { classList: classes(["hidden"]) };
  const row = { innerHTML: "", children: /** @type {any[]} */ ([]), closest: () => section, appendChild(/** @type {any} */ f) { this.children.push(...f.kids); } };
  const home = { classList: classes([]) };
  const timers = /** @type {Array<() => void>} */ ([]);
  let asked = 0;
  const w = /** @type {any} */ ({
    __smartPickCard: (/** @type {any} */ p) => ({ pick: p, setAttribute() {}, addEventListener() {} }),
    __openAlbum() {}, __showSmartPicks() {},
  });
  const ctx = {
    window: w, Date, Number, Array,
    document: {
      getElementById: (/** @type {string} */ id) => (id === "home-picks" ? row : id === "home-view" ? home : null),
      createDocumentFragment: () => ({ kids: /** @type {any[]} */ ([]), appendChild(/** @type {any} */ k) { this.kids.push(k); } }),
    },
    fetch: async () => { const a = answers[Math.min(asked++, answers.length - 1)]; return { ok: true, json: async () => a }; },
    setTimeout: (/** @type {() => void} */ f) => { timers.push(f); return timers.length; },
    clearTimeout: () => {},
  };
  vm.runInNewContext(SRC, ctx);
  return { w, row, section, timers, asked: () => asked };
}
const settle = () => new Promise((r) => setImmediate(r));
const building = { day: "2026-11-30", building: true, picks: [] };
const built = { day: "2026-11-30", building: false, picks: [{ artist: "A", album: "B" }, { artist: "C", album: "D" }] };

(async () => {
  // The day's first visit starts the build: nothing to show, and a later visit must ask again.
  {
    const p = page([building, built]);
    p.w.__homePicks.visit(() => true); await settle();
    assert.strictEqual(p.section.classList.contains("hidden"), true, "no picks yet: the row stays hidden");
    p.w.__homePicks.visit(() => true); await settle();
    assert.strictEqual(p.asked(), 2, "a building answer must not count the day as loaded");
    assert.strictEqual(p.section.classList.contains("hidden"), false, "the picks, once made, show");
    assert.strictEqual(p.row.children.length, 2);
    p.w.__homePicks.visit(() => true); await settle();
    assert.strictEqual(p.asked(), 2, "with today's picks on screen, a visit asks nothing");
  }
  // While a build runs, Home asks again by itself.
  {
    const p = page([building, built]);
    p.w.__homePicks.visit(() => true); await settle();
    assert.strictEqual(p.timers.length, 1, "building: asked again in a while");
    p.timers[0](); await settle();
    assert.strictEqual(p.asked(), 2);
    assert.strictEqual(p.section.classList.contains("hidden"), false);
    assert.strictEqual(p.timers.length, 1, "built: no more asking");
  }
  // Nothing built and nothing building (switched off, nothing found): no asking round and round.
  {
    const p = page([{ day: "2026-11-30", building: false, picks: [] }]);
    p.w.__homePicks.visit(() => true); await settle();
    assert.strictEqual(p.timers.length, 0);
  }
  // The row switched off meanwhile: the timer asks nothing.
  {
    const p = page([building, built]);
    p.w.__homePicks.visit(() => false); await settle();
    p.timers[0](); await settle();
    assert.strictEqual(p.asked(), 1, "row off: not asked again");
  }
  console.log("smartpickshome: ok");
})().catch((e) => { console.error(e); process.exit(1); });
