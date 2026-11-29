// @ts-check
/*
 * glyph.js — a plugin's own icon drawn in the app's colours (owner, 2026-11-29: "use Mallard colour themes for the
 * icons", for the Apps list and the plugins' menus): its picture turned into a mask, painted in --accent (brass) on the
 * tile's ground. The rows the server marks `glyph` (lib/appalbums.js glyphPath) are pictures from a plugin's files —
 * dark strokes on a light tile (TIDAL, Qobuz's menus), a light mark on a dark tile (Qobuz's own), or a shape drawn on
 * nothing (Listen Later, ListenBrainz, Pitchfork) — and the mask takes the mark in each case:
 *   a tile's edge opaque and dark   → the light parts are the mark
 *   a shape on nothing, mostly light → the whole shape is the mark
 *   otherwise                        → the dark parts are the mark (a light tile's ground, a shape's light cut-outs go)
 * Mallard's core Glyph.kt is the same rule; lib/glyph.test.js and GlyphTest.kt run the same pictures.
 */
(function (root) {
  "use strict";
  const clamp = (/** @type {number} */ x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  /**
   * The mask of a picture: one alpha (0–255) per pixel.
   * @param {ArrayLike<number>} px RGBA, 4 per pixel @param {number} w @param {number} h @returns {Uint8ClampedArray}
   */
  function glyphAlpha(px, w, h) {
    const lum = (/** @type {number} */ i) => (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
    let edge = 0, edgeOpaque = 0, edgeLum = 0, opaque = 0, allLum = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, solid = px[i + 3] > 128;
      if (solid) { opaque++; allLum += lum(i); }
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { edge++; if (solid) { edgeOpaque++; edgeLum += lum(i); } }
    }
    const onTile = edge > 0 && edgeOpaque / edge >= 0.5;
    const mode = onTile ? (edgeLum / edgeOpaque < 0.5 ? "light" : "dark") : (opaque && allLum / opaque > 0.75 ? "shape" : "dark");
    const out = new Uint8ClampedArray(w * h);
    for (let p = 0; p < w * h; p++) {
      const i = p * 4, a = px[i + 3] / 255, l = lum(i);
      const m = mode === "shape" ? 1 : mode === "light" ? clamp((l - 0.3) / 0.5) : clamp((0.86 - l) / 0.6);
      out[p] = Math.round(m * a * 255);
    }
    return out;
  }

  /** @type {Map<string, string>} the masks made, by picture */
  const made = new Map();
  /**
   * A tile for [src] drawn as a glyph: a span the size of the tile, the mask laid over --accent once the picture loads
   * (same-origin: a plugin's files come through this server's LMS proxy). @param {string} src @returns {HTMLElement}
   */
  function glyphTile(src) {
    const e = document.createElement("span");
    e.className = "app-ico app-glyph";
    const mark = document.createElement("span"); mark.className = "app-glyph-mark"; e.appendChild(mark);
    const put = (/** @type {string} */ url) => { mark.style.webkitMaskImage = mark.style.maskImage = `url("${url}")`; };
    const had = made.get(src);
    if (had) { put(had); return e; }
    const img = new Image();
    img.onload = () => {
      try {
        const n = 96, c = document.createElement("canvas"); c.width = c.height = n;
        const g = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
        g.drawImage(img, 0, 0, n, n);
        const d = g.getImageData(0, 0, n, n), a = glyphAlpha(d.data, n, n);
        for (let p = 0; p < n * n; p++) { d.data[p * 4] = d.data[p * 4 + 1] = d.data[p * 4 + 2] = 255; d.data[p * 4 + 3] = a[p]; }
        g.putImageData(d, 0, 0);
        const url = c.toDataURL("image/png");
        made.set(src, url); put(url);
      } catch (err) { e.classList.add("app-glyph-plain"); e.style.backgroundImage = `url("${src}")`; }   // a picture the canvas may not read: shown as it is
    };
    img.src = src;
    return e;
  }

  root.Glyph = { glyphAlpha, glyphTile };
})(/** @type {any} */ (typeof window !== "undefined" ? window : globalThis));
