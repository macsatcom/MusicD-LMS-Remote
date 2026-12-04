// @ts-check
/*
 * long-press.js — THE long press, on every screen and every device (owner, 4 Dec, item 194: "Long press on all screens
 * that the mobile app has long press function. Match webpages on tablets and desktop to the mobile app long press
 * functions"). window.__addLongPress(el, fn): held still for half a second — a finger, a pen, or the mouse's LEFT button
 * — [fn] runs once. As Compose's long press (Mallard's combinedClickable):
 *  - a wobble under SLOP (10 px) is still holding (a trackpad never holds perfectly still); more is a scroll or a drag;
 *  - the click that ends a long press is SWALLOWED, before any handler sees it (the window's capture phase): with a
 *    mouse the browser clicks on release, and an album tile's click undid the selection its long press had just begun;
 *  - the browser's own menu for a held element (a touch long press, a right click) never opens over it.
 * Pointer events, so one path for touch, pen and mouse; a touch that scrolls is cancelled by the browser.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const HOLD = 500, SLOP = 10, SWALLOW_MS = 600;

  /** Until when, after a long press, the next click is not a click (0: none). */
  let swallowUntil = 0;
  window.addEventListener("click", (e) => {
    if (!swallowUntil || !e.isTrusted) return;   // a click a script sends (a long press's own download) is never the release's
    const now = Date.now();
    const mine = now <= swallowUntil;
    swallowUntil = 0;
    if (mine) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  /** @param {HTMLElement} el @param {() => void} fn */
  function addLongPress(el, fn) {
    /** @type {any} */ let timer = null;
    let x = 0, y = 0, fired = false, id = -1;
    const stop = () => { if (timer) clearTimeout(timer); timer = null; id = -1; };
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;   // the left button only: a right click is no long press
      stop(); fired = false; id = e.pointerId; x = e.clientX; y = e.clientY;
      timer = setTimeout(() => {
        timer = null; fired = true;
        swallowUntil = Date.now() + 60 * 1000;   // until the press ends: then a moment more for its click
        // what it opened (a sheet, a menu) may be under the finger now, and gets its release: heard here as well
        window.addEventListener("pointerup", end, { capture: true, once: true });
        window.addEventListener("pointercancel", end, { capture: true, once: true });
        if (navigator.vibrate) { try { navigator.vibrate(25); } catch (err) { /* not allowed */ } }
        fn();
      }, HOLD);
    });
    el.addEventListener("pointermove", (e) => {
      if (timer && e.pointerId === id && Math.hypot(e.clientX - x, e.clientY - y) > SLOP) stop();
    });
    function end() {
      stop();
      if (fired) { fired = false; swallowUntil = Date.now() + SWALLOW_MS; }   // its click comes now, or never (a touch)
    }
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && timer) stop(); });
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    el.classList.add("is-long-press");
  }
  w.__addLongPress = addLongPress;
})();
