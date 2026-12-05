// @ts-check
/*
 * source-badge.js — where an album comes from, drawn as the Library grid's tiles draw it: a small dark chip at the
 * cover's top right with the service's mark (Qobuz's Q, TIDAL's diamonds) or, for an album of the library itself, the
 * library's own mark (the bottom bar's three strokes). Mallard's TileSource (AlbumTile.kt) draws the same. Smart Picks
 * (owner, 2026-11-30, bug-list item 28) also says it in words on its screen: "from Qobuz", "from your library".
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const SVG = (/** @type {string} */ body, /** @type {string} */ attrs) => `<svg viewBox="0 0 48 48" width="16" height="16" aria-hidden="true" ${attrs}>${body}</svg>`;
  /** @type {Record<string, { name: string, words: string, svg: string }>} */
  const MARKS = {
    // Qobuz's "Q" (Arcticons, CC BY 4.0), as the header toggle's
    qobuz: { name: "Qobuz", words: "from Qobuz", svg: SVG('<path d="M39.203 39.203A21.43 21.43 0 0 0 45.5 24c0-11.874-9.626-21.5-21.5-21.5S2.5 12.126 2.5 24S12.126 45.5 24 45.5c4.89 0 9.4-1.633 13.012-4.383"/><circle cx="24" cy="24" r="4.873"/><path d="M32.944 32.944L45.5 45.5"/>',
      'fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"') },
    // TIDAL's diamonds (Mallard's src_tidal), at twice the 24-unit drawing
    tidal: { name: "TIDAL", words: "from TIDAL", svg: SVG('<path fill-rule="evenodd" d="M15.2 10.8L24 19.6L15.2 28.4L6.4 19.6ZM32.8 10.8L41.6 19.6L32.8 28.4L24 19.6ZM24 21.2L32.8 30L24 38.8L15.2 30Z"/>', 'fill="currentColor"') },
    // the library's own mark (index.html's #tnav-library, Mallard's tn_library)
    library: { name: "Your library", words: "from your library", svg: SVG('<path d="M10 8L10 40M20 8L20 40M29 9.2l9.2 29.6"/>',
      'fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"') },
  };

  /** The chip for [source] ("qobuz", "tidal", "library"), or null for any other. @param {any} source @returns {HTMLElement|null} */
  w.__sourceBadge = (source) => {
    const m = MARKS[String(source || "")];
    if (!m) return null;
    const b = document.createElement("div");
    b.className = "album-source-badge " + source;
    b.setAttribute("aria-label", m.name); b.title = m.name;
    b.innerHTML = m.svg;
    return b;
  };

  /** The service a plugin's album row is from, for the mark on its cover (item 206: an album only in a service wears its
   *  logo too): "qobuz" or "tidal" by its service or its url, else null. Mallard's core AppRow.source is the same rule. @param {any} r */
  w.__rowSource = (r) => {
    if (!r) return null;
    if (r.service === "qobuz" || r.service === "tidal") return r.service;
    const m = /^(tidal|wimp|qobuz):\/\//i.exec(String(r.url || ""));
    return m ? (m[1].toLowerCase() === "qobuz" ? "qobuz" : "tidal") : null;
  };

  /** The words for [source] ("from Qobuz"), or "". @param {any} source @returns {string} */
  w.__sourceWords = (source) => (MARKS[String(source || "")] || { words: "" }).words;

  /** A Smart Picks card's line under the album: "from Qobuz", or nothing. @param {any} source @returns {HTMLElement|null} */
  w.__sourceLine = (source) => {
    const words = w.__sourceWords(source);
    if (!words) return null;
    const d = document.createElement("div"); d.className = "pick-source"; d.textContent = words;
    return d;
  };
})();
