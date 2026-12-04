// @ts-check
/*
 * ui-prefs.js — Settings → Appearance's sizes and layout, as Mallard's (owner, 4 Dec, item 197: "Webpage versions on all
 * screen types must have the same options and page layout"; Mallard SettingsMallard.kt AppearancePane, core
 * SetupSettings TEXT/LAYOUT/TILE and Wall.kt WallPrefs): Album & artist text, Grid screen title, Menu & Home Screen
 * text, Grid layout and Tile size. Saved on this device. Each is written on <html> as a number (--ui-text, --ui-title,
 * --ui-menu, --ui-tile) and, when it isn't the default, a class (ui-text, ui-title, ui-menu); ui-prefs.css reads them.
 * A grid with a layout or tile size chosen gets its columns from cols() — WallPrefs.cols, one table
 * (lib/uiprefs.test.js = WallTest) — as --ui-cols with the class ui-cols, or one row per album (ui-list).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = typeof window === "undefined" ? globalThis : window;
  const KEY = "musicd-ui";
  /** Each choice: its value and its word, in Mallard's order and words. */
  const TEXT = [["1", "Normal"], ["1.1", "+10%"], ["1.25", "+25%"], ["1.5", "+50%"]];
  const CHOICES = {
    text: TEXT, title: TEXT, menu: TEXT,
    layout: [["auto", "Auto"], ["3", "3 columns"], ["2", "2 columns"], ["list", "List"]],
    tile: [["0.5", "−50%"], ["0.75", "−25%"], ["0.9", "−10%"], ["1", "Normal"], ["1.1", "+10%"], ["1.25", "+25%"], ["1.5", "+50%"]],
  };
  const DEFAULTS = { text: "1", title: "1", menu: "1", layout: "auto", tile: "1" };
  const NAMES = { text: "Album & artist text", title: "Grid screen title", menu: "Menu & Home Screen text", layout: "Grid layout", tile: "Tile size" };

  /** Only what a choice offers; anything else (or nothing) the default. @param {any} raw */
  function clean(raw) {
    /** @type {Record<string, string>} */ const out = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) {
      const v = raw && raw[k] != null ? String(raw[k]) : "";
      if (/** @type {any} */ (CHOICES)[k].some((/** @type {string[]} */ c) => c[0] === v)) out[k] = v;
    }
    return out;
  }

  /**
   * The columns a grid has on a screen [width] by [height] (WallPrefs.cols): "3" or "2" as said, else the page's own
   * (3 on a phone, 5 upright or 7 sideways from 768, 9 from 1200) divided by the tile size, one at least.
   * @param {Record<string, string>} p @param {number} width @param {number} height
   */
  function cols(p, width, height) {
    if (p.layout === "3" || p.layout === "2") return Number(p.layout);
    const base = width >= 1200 ? 9 : width >= 768 ? (height >= width ? 5 : 7) : 3;
    return Math.max(1, Math.round(base / Number(p.tile)));
  }

  /** Whether grids are left to the page's own layout (Auto at the normal size). @param {Record<string, string>} p */
  const own = (p) => p.layout === "auto" && p.tile === "1";

  /** How many albums a Random albums wall asks for under [p], or 0 for the page's own count: whole rows, 24 or so. */
  function count(/** @type {Record<string, string>} */ p, /** @type {number} */ width, /** @type {number} */ height) {
    if (own(p)) return 0;
    if (p.layout === "list") return 24;
    const c = cols(p, width, height);
    return Math.min(96, c * Math.max(2, Math.ceil(24 / c)));
  }

  w.UiPrefs = { CHOICES, DEFAULTS, NAMES, clean, cols, count, KEY };
  if (typeof document === "undefined") return;

  let prefs = clean(null);
  try { prefs = clean(JSON.parse(localStorage.getItem(KEY) || "null")); } catch (e) { /* private browsing: the defaults */ }

  function apply() {
    const root = document.documentElement;
    for (const k of ["text", "title", "menu", "tile"]) root.style.setProperty("--ui-" + k, prefs[k]);
    for (const k of ["text", "title", "menu"]) root.classList.toggle("ui-" + k, prefs[k] !== "1");
    root.classList.toggle("ui-list", prefs.layout === "list");
    const fixed = !own(prefs) && prefs.layout !== "list";
    root.classList.toggle("ui-cols", fixed);
    if (fixed) root.style.setProperty("--ui-cols", String(cols(prefs, innerWidth, innerHeight)));
  }
  w.__uiCount = () => count(prefs, innerWidth, innerHeight);
  apply();
  addEventListener("resize", apply);

  const wire = () => {
    for (const k of Object.keys(DEFAULTS)) {
      const sel = /** @type {HTMLSelectElement|null} */ (document.getElementById("ui-" + k + "-select"));
      if (!sel) continue;
      sel.innerHTML = "";
      for (const [v, word] of /** @type {any} */ (CHOICES)[k]) sel.add(new Option(word, v));
      sel.value = prefs[k];
      sel.addEventListener("change", () => {
        prefs = clean({ ...prefs, [k]: sel.value });
        try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* this device only: kept for the page's life */ }
        apply();
        if (w.__showToast) w.__showToast(/** @type {any} */ (NAMES)[k] + ": " + (sel.selectedOptions[0] || {}).textContent);
      });
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();
})();
