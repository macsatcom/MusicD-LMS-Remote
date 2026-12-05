// @ts-check
/*
 * split-layout.js — WHERE SPLIT SCREEN MODE APPLIES (owner, 5 Dec, bug-list item 218), the rule Mallard's core
 * SplitScreen.kt holds (lib/splitlayout.test.js runs SplitScreenTest's table on both):
 * IN LANDSCAPE ONLY (wider than tall; owner, 5 Dec: portrait switches to the single screen by itself):
 *   - an opened FOLD held sideways: no more than 4:3, 600 to 999 across — half and half;
 *   - a TABLET held sideways: 1000 across or more — the left side a phone's width (430);
 *   - a DESKTOP (a fine pointer): 1000 across or more — the divider where the person left it, kept between 360 and the
 *     width less 400;
 *   - anything else (a phone, any screen upright) the ordinary page.
 * Loaded in <head>, before everything: in the left frame (?split=left, split-screen.js makes it) it marks <html>
 * split-left and makes screen.width/height the frame's own, so every "is this a tablet?" test in the page (app.js,
 * wall-tablet.js) sees the phone it is laid out as. The device's real screen is kept as __realScreen.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = typeof window === "undefined" ? globalThis : window;

  const PHONE = 430, MIN_LEFT = 360, MIN_RIGHT = 400, MIN_HEIGHT = 500;
  const NAME = "Split Screen Mode";
  const NOTE = "In landscape only: a tablet or an opened fold held sideways, or a computer.";
  const NOTE_PHONE = "Needs a wider screen than this: a tablet or an opened fold held sideways, or a computer.";
  const INFO = "Search and build the queue at once: the page as on a phone on the left, without its mini player, and Now playing with its Queue tab on the right, always there. On a tablet held sideways the left side is a phone's width, on an opened fold held sideways the screen is shared half and half, and on a computer the line between them can be dragged. In portrait the ordinary page comes back by itself.";

  /** What a screen w by h is: "none" | "fold" | "tablet" | "desktop". @param {number} wd @param {number} h @param {boolean} [fine] */
  function kind(wd, h, fine) {
    if (h < MIN_HEIGHT || wd <= h) return "none";   // landscape only
    if (wd >= 1000) return fine ? "desktop" : "tablet";
    if (wd >= 600 && 3 * wd <= 4 * h) return "fold";
    return "none";
  }
  /** The left side's width. @param {string} k @param {number} wd @param {number} [chosen] where the divider was left (0: never moved) */
  function left(k, wd, chosen) {
    if (k === "fold") return Math.floor(wd / 2);
    if (k === "tablet") return PHONE;
    if (k === "desktop") return Math.min(Math.max(chosen && chosen > 0 ? chosen : PHONE, MIN_LEFT), Math.max(MIN_LEFT, wd - MIN_RIGHT));
    return wd;
  }
  /** Whether the switch can do anything on this device: its shorter side at least 600. @param {number} shortest */
  const possible = (shortest) => shortest >= 600;

  w.SplitLayout = { kind, left, possible, PHONE, MIN_LEFT, MIN_RIGHT, MIN_HEIGHT, NAME, NOTE, NOTE_PHONE, INFO };

  if (typeof document === "undefined" || !/[?&]split=left(&|$)/.test(location.search) || w.top === w) return;
  document.documentElement.classList.add("split-left");
  try {
    w.__realScreen = { w: screen.width, h: screen.height };
    Object.defineProperty(screen, "width", { configurable: true, get: () => w.innerWidth });
    Object.defineProperty(screen, "height", { configurable: true, get: () => w.innerHeight });
  } catch (e) { /* a browser that won't: the page may take the frame for a tablet */ }
  // Now playing is the right side's: one restored here (the halves share sessionStorage) would cover the page
  try {
    const m = JSON.parse(sessionStorage.getItem("rra-modal") || "null");
    if (m && m.source === "now-playing") sessionStorage.removeItem("rra-modal");
  } catch (e) { /* nothing kept */ }
})();
