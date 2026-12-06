// @ts-check
/*
 * cover-mark.js — the service's mark on what is PLAYING and on Home's bookmark tiles (owner, 4 Dec, item 202: "The Qobuz
 * and Tidal logos also need to show in the same position on the now playing screens cover art and keep the size ratio
 * to album art. Same for the mini transport bar and bookmark tiles on the bookmark carousel"). Qobuz's Q or TIDAL's
 * diamonds at the cover's top right, in an album tile's PROPORTION whatever the cover's size — Mallard's TileSource, a 22
 * chip 6 in from a 120 cover's corner, a 13 glyph, 6 round (cover-mark.css; core CoverMark); Now playing's the album page's size (item 209).
 * A file of the library wears none. The glyphs are source-badge.js's.
 *   __coverMark(source)  the mark's element, or null
 *   __npSource(source)   Now playing's cover (app.js updateNpScreen)
 *   __mtSource(source)   the mini player's cover (app.js's transport bar)
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const SOURCES = ["qobuz", "tidal", "spotify", "yousee", "telmore"];

  /** @param {any} source @returns {HTMLElement|null} */
  function mark(source) {
    const s = String(source || "");
    if (!SOURCES.includes(s) || !w.__sourceBadge) return null;
    const b = w.__sourceBadge(s);
    if (b) b.className = "cover-mark " + s;
    return b;
  }
  w.__coverMark = mark;

  /** [host]'s mark made [source]'s: replaced only when it changed (these run off the poll). @param {Element|null} host @param {any} source */
  function put(host, source) {
    if (!host) return;
    const s = SOURCES.includes(String(source || "")) ? String(source) : "";
    const old = host.querySelector(":scope > .cover-mark");
    if ((old ? old.classList[1] : "") === s) return;
    if (old) old.remove();
    const m = s ? mark(s) : null;
    if (m) host.appendChild(m);
  }
  w.__npSource = (/** @type {any} */ source) => put(document.querySelector(".modal-art"), source);
  w.__mtSource = (/** @type {any} */ source) => put(document.getElementById("mt-art-box"), source);
  w.__putCoverMark = put;
})();
