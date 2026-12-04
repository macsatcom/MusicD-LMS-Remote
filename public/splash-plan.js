// @ts-check
/*
 * splash-plan.js — THE OPENING ANIMATION'S TIMELINE, Mallard's core SplashPlan.kt in JavaScript (owner, 4 Dec, item 197:
 * the web's Appearance has Mallard's Opening animation). Pure, so lib/splashplan.test.js runs SplashPlanTest's cases on
 * it; splash.js only draws what at() says. Everything is in the Mallard mark's own units (a 512 square, centred on the
 * screen) and milliseconds. Change one copy, change both.
 */
(() => {
  "use strict";
  const MS = 4500;
  const MARK = 512, AXIS = 229, DUCK_LEFT = 38, BAR_X = 195.5, BAR_Y = 255.5;
  const LOGO_W = 869, LOGO_H = 256, INK_LEFT = 69, INK_RIGHT = 778, LOGO_BAR_X = 193.5, LOGO_BAR_Y = 127.5;
  const REST_K = 299 / 169;
  const FEATHER = 64;

  /** Smoother than smooth: no speed and no acceleration at either end. @param {number} t */
  function ease(t) { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (x * 6 - 15) + 10); }
  const part = (/** @type {number} */ s, /** @type {number} */ from, /** @type {number} */ to) => ease((s - from) / (to - from));
  const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ k) => a + (b - a) * k;

  /** The logo's size while it is read: its ink across 80% of the screen, never more than at rest. @param {number} screenUnits */
  function readK(screenUnits) { return Math.min(0.8 * screenUnits / (INK_RIGHT - INK_LEFT), REST_K); }

  /**
   * The moment [ms] in, on a screen [screenUnits] wide (the mark's units): the logo's top-left and scale, the duck
   * image's left (the logo cut at its middle, `cut`), the near half's wipe front, and how far the rest has come (0 to 1).
   * @param {number} ms @param {number} screenUnits
   */
  function at(ms, screenUnits) {
    const s = ms / 1000;
    const k0 = readK(screenUnits);
    const readX = MARK / 2 - (INK_LEFT + INK_RIGHT) / 2 * k0;
    const readY = MARK / 2 - LOGO_H / 2 * k0;
    const restX = BAR_X - LOGO_BAR_X * REST_K;
    const restY = BAR_Y - LOGO_BAR_Y * REST_K;
    const come = part(s, 0, 0.6);
    const grow = part(s, 1.8, 2.8);
    const k = mix(k0, REST_K, grow);
    const x = mix(readX - 48, readX, come) + (restX - readX) * grow;
    const y = mix(readY, restY, grow);
    const duckFrom = (screenUnits + MARK) / 2;
    const duckX = mix(duckFrom, AXIS - 256, part(s, 1.7, 2.6));
    const near = part(s, 2.8, 3.5);
    const wipe = mix(AXIS - 256 + DUCK_LEFT - FEATHER, AXIS + 1, near);
    return {
      logoX: x, logoY: y, logoK: k, logo: come * (1 - part(s, 2.5, 2.9)),
      duckX, wipe, line: part(s, 3.1, 3.6), tile: part(s, 3.1, 3.7), name: part(s, 3.3, 3.9), all: 1 - part(s, 4.05, 4.5),
      cut: duckX + 256,
    };
  }

  /** How much of the near half shows at [x]. @param {{ wipe: number }} f @param {number} x */
  function nearAt(f, x) { return Math.min(1, Math.max(0, (x - f.wipe) / FEATHER)); }
  /** How much of the mark's waveform shows at [x]. @param {{ wipe: number }} f @param {number} x */
  function waveAt(f, x) { return x >= AXIS ? 0 : 1 - nearAt(f, x); }
  /** The screen's width in the mark's units: the mark is 62% of the width, at most 300 px. @param {number} width */
  function screenUnits(width) { return MARK * width / Math.min(width * 0.62, 300); }

  const plan = { MS, MARK, AXIS, LOGO_W, LOGO_H, INK_LEFT, INK_RIGHT, REST_K, FEATHER, ease, readK, at, nearAt, waveAt, screenUnits };
  /** @type {any} */ (globalThis).SplashPlan = plan;
})();
