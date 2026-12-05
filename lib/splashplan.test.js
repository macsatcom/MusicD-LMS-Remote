// @ts-check
"use strict";
/*
 * The web's opening animation timeline (public/splash-plan.js, item 197) = Mallard's core SplashPlan.kt: SplashPlanTest's
 * cases, run on the JavaScript copy, and the copy's numbers held to the Kotlin's. Change one, change both.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
require("../public/splash-plan.js");   // the page's script: it names itself on globalThis
/** @type {any} */ const P = /** @type {any} */ (globalThis).SplashPlan;

const screens = [360, 411, 600, 800, 1280].map((w) => P.screenUnits(w));

test("the copy's numbers are Mallard's", () => {
  const kt = fs.readFileSync(path.join(__dirname, "..", "android/core/src/main/kotlin/com/musicd/mallard/client/SplashPlan.kt"), "utf8");
  const js = fs.readFileSync(path.join(__dirname, "..", "public/splash-plan.js"), "utf8");
  const nums = (/** @type {string} */ s) => (s.match(/\b\d+(\.\d+)?(?=f?\b)/g) || []).map(Number);
  const body = (/** @type {string} */ s, /** @type {string} */ from) => s.slice(s.indexOf(from));
  // every timing and measure in Kotlin's at() appears in the copy's, in the same order
  assert.deepEqual(nums(body(js, "function at(").split("cut: duckX")[0]).filter((n) => n !== 1000),
    nums(body(kt, "fun at(").split("fun nearAt")[0]).filter((n) => n !== 1000));
  for (const k of ["MS = 4500", "MARK = 512", "AXIS = 229", "LOGO_W = 869", "INK_LEFT = 69", "INK_RIGHT = 778", "FEATHER = 64"]) {
    assert.ok(kt.includes(k.replace(/ = (\d+)$/, (m, n) => (k.startsWith("MS") ? " = " + n : " = " + n + "f"))), k + " in Kotlin");
    assert.ok(js.includes(k), k + " in the copy");
  }
});

test("the whole word is shown, still, for over a second", () => {
  for (const w of screens) {
    let still = 0, last = null;
    for (let ms = 0; ms <= P.MS; ms += 10) {
      const f = P.at(ms, w);
      const left = f.logoX + P.INK_LEFT * f.logoK, right = f.logoX + P.INK_RIGHT * f.logoK, half = (w - P.MARK) / 2;
      const whole = f.logo >= 0.999 && left >= -half && right <= P.MARK + half && right <= f.cut;
      const same = last != null && Math.abs(f.logoX - last.logoX) < 0.01 && Math.abs(f.logoK - last.logoK) < 0.0001;
      still = whole && same ? still + 10 : 0;
      if (still >= 1100) break;
      last = f;
    }
    assert.ok(still >= 1100, "on a screen " + w + " wide");
  }
});

test("the word is big enough to read", () => {
  const w = P.screenUnits(360);
  assert.ok((P.INK_RIGHT - P.INK_LEFT) * P.readK(w) >= w * 0.66);
});

test("nothing jumps", () => {
  for (const w of screens) {
    let last = P.at(0, w);
    for (let ms = 1; ms <= P.MS; ms++) {
      const f = P.at(ms, w);
      for (const d of [f.logoX - last.logoX, f.logoY - last.logoY, (f.logoK - last.logoK) * P.LOGO_W, f.duckX - last.duckX, f.wipe - last.wipe]) assert.ok(Math.abs(d) < 3, "moves at " + ms);
      for (const d of [f.logo - last.logo, f.line - last.line, f.tile - last.tile, f.name - last.name, f.all - last.all]) assert.ok(Math.abs(d) < 0.005, "fades at " + ms);
      last = f;
    }
  }
});

test("it starts and ends at rest", () => {
  const w = P.screenUnits(411);
  const a = P.at(0, w);
  assert.equal(a.logo, 0); assert.equal(a.all, 1);
  assert.ok(a.duckX + 38 > P.MARK + (w - P.MARK) / 2, "the duck starts off the screen");
  const held = P.at(4050, w);
  assert.ok(Math.abs(held.cut - P.AXIS) < 0.001, "the duck's axis on the line");
  for (const v of [held.line, held.tile, held.name, held.all]) assert.ok(Math.abs(v - 1) < 0.0001);
  assert.ok(held.logo < 0.0001, "Lyrion's logo has gone");
  for (let x = 0; x < P.AXIS; x++) { assert.equal(P.nearAt(held, x), 0); assert.equal(P.waveAt(held, x), 1); }
  assert.ok(P.at(P.MS, w).all < 0.0001, "and then it has faded out");
});

test("the near half is wiped with a soft edge", () => {
  const w = P.screenUnits(411);
  const mid = P.at(3150, w);
  const shown = Array.from({ length: P.AXIS }, (_, x) => P.nearAt(mid, x));
  assert.equal(shown[0], 0); assert.equal(shown[shown.length - 1], 1);
  assert.ok(shown.some((v) => v > 0.2 && v < 0.8));
  const before = P.at(2750, w);
  for (let x = 40; x < P.AXIS; x++) assert.equal(P.nearAt(before, x), 1);
});

test("never two sets of bars at once", () => {
  for (const w of screens) for (let ms = 0; ms <= P.MS; ms += 5) {
    const f = P.at(ms, w);
    let wave = 0;
    for (let x = 56; x <= 205; x++) wave = Math.max(wave, P.waveAt(f, x));
    assert.ok(f.logo === 0 || wave === 0, "at " + ms);
  }
});
