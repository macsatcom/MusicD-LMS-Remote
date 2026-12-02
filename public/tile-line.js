// @ts-check
/*
 * tile-line.js — the line under every album tile's title (owner, 2 Dec, bug-list item 77): Settings → Appearance →
 * Under album tiles: "Artist" (as it always was), "Artist · Year", or "Artist · Year · Quality". Saved on this device.
 * app.js buildAlbumTile hands each tile's line here (window.__tileLine); the album, its year and its quality ride on the
 * element, so a change repaints every tile on screen at once. Mallard's core TileLine.kt says the same words
 * (lib/tileline.test.js and TileLineTest run one table): change one, change both.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const KEY = "musicd-tile-line";
  const MODES = ["artist", "year", "quality"];

  /**
   * The line: the artist, then the year (year, quality) and the quality (quality) when known, " · " between.
   * @param {any} artist @param {any} year @param {any} quality @param {string} under @returns {string}
   */
  function line(artist, year, quality, under) {
    const parts = [];
    const a = String(artist == null ? "" : artist).trim();
    if (a) parts.push(a);
    const y = Number(year);
    if ((under === "year" || under === "quality") && Number.isInteger(y) && y > 0) parts.push(String(y));
    const q = String(quality == null ? "" : quality).trim();
    if (under === "quality" && q) parts.push(q);
    return parts.join(" · ");
  }

  /** This device's choice (read once, then kept). */
  let chosen = "";
  function mode() {
    if (chosen) return chosen;
    try { const v = localStorage.getItem(KEY); chosen = v && MODES.includes(v) ? v : "artist"; } catch (e) { chosen = "artist"; }
    return chosen;
  }

  /** Writes [a]'s line into [el], keeping what it says on the element (a repaint without the album keeps it). */
  function paint(/** @type {HTMLElement|null} */ el, /** @type {any} */ a) {
    if (!el) return;
    if (a) {
      if (a.subtitle !== undefined) el.dataset.tlSub = String(a.subtitle || "");
      if (a.year !== undefined) el.dataset.tlYear = a.year ? String(a.year) : "";
      if (a.quality !== undefined) el.dataset.tlQ = String(a.quality || "");
    }
    el.dataset.tl = "1";
    el.textContent = line(el.dataset.tlSub || "", el.dataset.tlYear || "", el.dataset.tlQ || "", mode());
  }

  function set(/** @type {string} */ v) {
    if (!MODES.includes(v)) return;
    chosen = v;
    try { localStorage.setItem(KEY, v); } catch (e) { /* this device only: kept for the page's life */ }
    document.querySelectorAll('.album-artist[data-tl="1"]').forEach((el) => paint(/** @type {HTMLElement} */ (el), null));
  }

  w.TileLine = { line, MODES, KEY };
  w.__tileLine = paint;
  if (typeof document === "undefined") return;
  const wire = () => {
    const sel = /** @type {HTMLSelectElement|null} */ (document.getElementById("tile-line-select"));
    if (!sel) return;
    sel.value = mode();
    sel.addEventListener("change", () => { set(sel.value); if (w.__showToast) w.__showToast("Under album tiles: " + (sel.selectedOptions[0] || {}).textContent); });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();
})();
