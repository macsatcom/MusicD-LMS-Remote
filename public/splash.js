// @ts-check
/*
 * splash.js — THE OPENING ANIMATION on the web page, as Mallard's Splash.kt (owner, 4 Dec, item 197: the web's
 * Appearance has Mallard's options; Settings → Appearance → Opening animation, on unless switched off, saved on this
 * device): the Mallard mark being made — Lyrion's logo comes up and holds to be read, grows as the brass duck slides in,
 * Lyrion's bars dim, the duck's near half is wiped away uncovering the mark's waveform, the tile and the name come up —
 * then it fades over the app. When the page opens, and when it comes back after ten minutes or more away. WHEN each thing
 * happens is splash-plan.js (= core SplashPlan); this only draws it, with the same pieces (public/splash, cut by
 * tools/make-icons.py --splash). Taps go through to the app beneath, as they do on Mallard's.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const KEY = "musicd-splash";
  const AWAY_MS = 10 * 60 * 1000;
  const GROUND = "#17191c", TILE = "#191b1d", LINE = "#dcb364";
  const LINE_X = 225, LINE_TOP = 36, LINE_H = 440, STRIP = 4;

  const on = () => { try { return localStorage.getItem(KEY) !== "0" && !document.documentElement.classList.contains("split-left"); } catch (e) { return true; } };   // never in split screen's left side: the page plays it once

  /** The three pieces, loaded once. @type {Promise<HTMLImageElement[]>|null} */
  let pieces = null;
  function load() {
    if (!pieces) pieces = Promise.all(["splash_duck", "splash_lyrion", "splash_wave"].map((n) => new Promise((ok, no) => {
      const img = new Image(); img.onload = () => ok(img); img.onerror = no; img.src = "/splash/" + n + ".png";
    })));
    return pieces;
  }

  /** One frame [f] on [c] (scaled so one unit is one of the mark's 512). @param {CanvasRenderingContext2D} c @param {any} f @param {HTMLImageElement[]} img */
  function draw(c, f, [duck, logo, wave]) {
    const P = w.SplashPlan, far = P.MARK * 4;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.restore();
    /** @param {number} from @param {number} to @param {() => void} what */
    const between = (from, to, what) => {
      if (!(to > from)) return;
      c.save(); c.beginPath(); c.rect(from, -P.MARK, to - from, P.MARK * 3); c.clip(); what(); c.restore();
    };
    const alpha = (/** @type {number} */ a, /** @type {() => void} */ what) => { c.globalAlpha = a; what(); c.globalAlpha = 1; };
    if (f.tile > 0) {   // the tile behind the mark, as the launcher draws it
      c.beginPath(); c.roundRect(0, 0, P.MARK, P.MARK, P.MARK * 0.22);
      alpha(f.tile, () => { c.fillStyle = TILE; c.fill(); });
      alpha(0.10 * f.tile, () => { c.strokeStyle = "#fff"; c.lineWidth = 1 / c.getTransform().a * (devicePixelRatio || 1); c.stroke(); });
    }
    // Lyrion's logo, cut at the duck's middle so the word runs into the head
    if (f.logo > 0) between(-far, f.cut, () => alpha(f.logo, () => c.drawImage(logo, f.logoX, f.logoY, P.LOGO_W * f.logoK, P.LOGO_H * f.logoK)));
    // the mark's waveform where the wipe has uncovered it: whole behind its front, then its soft edge in strips
    between(-far, f.wipe, () => c.drawImage(wave, 0, 0, P.MARK, P.MARK));
    for (let x = f.wipe; x < Math.min(f.wipe + P.FEATHER, P.AXIS);) {
      const e = Math.min(x + STRIP, f.wipe + P.FEATHER, P.AXIS), a = P.waveAt(f, (x + e) / 2);
      if (a > 0) between(x, e, () => alpha(a, () => c.drawImage(wave, 0, 0, P.MARK, P.MARK)));
      x = e;
    }
    // the duck: its far half whole; its near half whole until the wipe, then its soft edge in strips
    const duckAt = () => c.drawImage(duck, f.duckX, 0, P.MARK, P.MARK);
    between(f.cut, far, duckAt);
    const nearFrom = f.duckX + 38;
    between(Math.max(nearFrom, f.wipe + P.FEATHER), f.cut, duckAt);
    for (let x = Math.max(nearFrom, f.wipe); x < Math.min(f.wipe + P.FEATHER, f.cut);) {
      const e = Math.min(x + STRIP, f.wipe + P.FEATHER, f.cut), a = P.nearAt(f, (x + e) / 2);
      if (a > 0) between(x, e, () => alpha(a, duckAt));
      x = e;
    }
    // the brass line where they meet, grown from its middle
    if (f.line > 0) { const h = LINE_H * f.line; c.fillStyle = LINE; c.fillRect(LINE_X, LINE_TOP + (LINE_H - h) / 2, 2, h); }
  }

  let showing = false;
  function show() {
    if (showing || !on() || !w.SplashPlan) return;
    showing = true;
    const box = document.createElement("div");
    box.className = "mallard-splash"; box.setAttribute("aria-hidden", "true");
    box.style.cssText = "position:fixed;inset:0;z-index:2147483000;pointer-events:none;background:" + GROUND +
      ";display:flex;align-items:center;justify-content:center";
    // the whole screen, the mark's square in its middle: the logo and the duck coming in reach past the square (a web
    // canvas clips to itself, Compose's doesn't)
    const side = Math.min(innerWidth * 0.62, 300), ratio = devicePixelRatio || 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(innerWidth * ratio); canvas.height = Math.round(innerHeight * ratio);
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    const name = document.createElement("div");
    name.textContent = "Mallard";
    name.style.cssText = "position:absolute;left:0;right:0;text-align:center;top:calc(50% + " + (side / 2 + 34 - 20) +
      "px);font:30px/40px var(--font-display, serif);color:#edebe6;opacity:0";
    box.append(canvas, name);
    (document.body || document.documentElement).appendChild(box);
    const c = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
    const k = side * ratio / w.SplashPlan.MARK;
    c.setTransform(k, 0, 0, k, (innerWidth - side) / 2 * ratio, (innerHeight - side) / 2 * ratio);
    const units = w.SplashPlan.screenUnits(innerWidth);
    const done = () => { box.remove(); showing = false; };
    load().then((img) => {
      const start = performance.now();
      const frame = (/** @type {number} */ t) => {
        const ms = Math.min(w.SplashPlan.MS, t - start), f = w.SplashPlan.at(ms, units);
        box.style.opacity = String(f.all); name.style.opacity = String(f.name);
        draw(c, f, img);
        if (ms < w.SplashPlan.MS) requestAnimationFrame(frame); else done();
      };
      requestAnimationFrame(frame);
    }, done);   // a piece that can't be had: no animation, the app at once
  }

  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt >= AWAY_MS) show();
    hiddenAt = 0;
  });
  w.__showSplash = show;

  const wire = () => {
    show();
    const t = /** @type {HTMLInputElement|null} */ (document.getElementById("splash-toggle"));
    if (!t) return;
    t.checked = on();
    t.addEventListener("change", () => {
      try { localStorage.setItem(KEY, t.checked ? "1" : "0"); } catch (e) { /* this device only */ }
      if (w.__showToast) w.__showToast("Opening animation " + (t.checked ? "on" : "off"));
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();
})();
