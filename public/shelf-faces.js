// @ts-check
/*
 * shelf-faces.js — what a case on the Shelf shows (v1.9.68): its front — the cover, and on a stage taller than the
 * cover is wide (a phone held upright, the owner: "what best suits a smartphone"), the album's names under it, the
 * case being a tall card there (shelf.css .tall) — and its spine. Moved out of shelf.js with the card.
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 * Loaded before shelf.js, which creates it with the page's hub (h):
 *
 *   const faces = ShelfFaces.create(h);
 *   faces.coverImg(a)              the cover picture, for a front drawn without it while the shelf flew past
 *   faces.frontHTML(a, withImg)    the front: the cover (its picture, or its names on a plain sleeve), then the card's names
 *   faces.spineHTML(a, tab, up, genre)  the spine, with the divider card standing on it where a new letter, label or decade begins
 *   ShelfFaces.spineGenre(genres, a)    the genre its spine shows (item 216; Mallard's core ShelfLibrary.spineGenre)
 */
(() => {
  "use strict";

  /** @param {any} h */
  function create(h) {
    const { esc, imageUrl } = h;
    /** @param {any} a */
    const coverImg = (a) => `<img src="${imageUrl(a.k, 500)}" alt="" decoding="async" draggable="false" data-k="${esc(a.k)}">`;

    // The names as a spine and a card read them (v1.9.68-t2, the owner): from the top the artist, the album and its
    // version ("Deluxe Edition", taken off the title by lib/album-version.js); from the foot up the catalogue number,
    // the year and the format.
    const parts = (/** @type {any} */ a) => ({ title: a.v ? a.v[0] : a.t, version: a.v ? a.v[1] : "" });

    /** @param {any} a @param {boolean} withImg */
    function frontHTML(a, withImg) {
      const blank = `<div class="blank"><b>${esc(a.t)}</b><span>${esc(a.a)}</span></div>`;
      // the card's names: shown only when the case is a tall card (shelf.css), in the spine's order — the artist, the
      // album and its version at the top; the format, the year and the catalogue number up from the foot
      const { title, version } = parts(a);
      const foot = [a.fm, a.y, a.c].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("");
      const card = `<div class="card"><span class="card-a">${esc(a.a)}</span><b class="card-t">${esc(title)}</b>`
        + `${version ? `<span class="card-v">${esc(version)}</span>` : ""}${foot ? `<span class="card-f">${foot}</span>` : ""}</div>`;
      return `<div class="cv">${a.k && withImg ? blank + coverImg(a) : blank}</div>${card}`;
    }

    // One line along a spine (v1.9.68-t2): reading down, the artist, the album and its version; at the foot, read up
    // from it, the catalogue number (t6), the year, the format and the genre (item 216) — so, reading down, the genre,
    // the format, the year, the number. A long name gives way (cut with an ellipsis), never the foot but its genre,
    // which is cut short. A tab wider than a letter is a divider card, raised when the spine before it has one.
    /** @param {any} a @param {string|undefined} tab @param {boolean} up @param {string} [genre] */
    function spineHTML(a, tab, up, genre) {
      const { title, version } = parts(a);
      return `<div class="sp">${tab ? `<span class="sp-tab${tab.length > 1 ? " w" : ""}${up ? " up" : ""}">${esc(tab)}</span>` : ""}<span class="sp-txt">`
        + `<span class="sp-ar">${esc(a.a)}</span><span class="sp-ti">${esc(title)}</span>${version ? `<span class="sp-vr">${esc(version)}</span>` : ""}`
        + `<span class="sp-foot">${genre ? `<span class="sp-gn">${esc(genre)}</span>` : ""}${a.fm ? `<span class="sp-fm">${esc(a.fm)}</span>` : ""}${a.y ? `<span class="sp-yr">${esc(a.y)}</span>` : ""}`
        + `${a.c ? `<span class="sp-cat">${esc(a.c)}</span>` : ""}</span></span></div>`;
    }

    // A spine's colours: read off its cover once the cover is in (averageColour), a stand-in from its name before.
    const SPINE_FALLBACK = ["#2f3a4a", "#4a2f35", "#2f4a3c", "#4a432f", "#3a2f4a", "#25343a", "#463026", "#33363b"];
    /** @param {any} a @param {Map<string, {bg: string, fg: string}>} colourOf */
    function spineColour(a, colourOf) {
      const c = a.k && colourOf.get(a.k);
      return c || { bg: SPINE_FALLBACK[h.hash(a.t + "|" + a.a) % SPINE_FALLBACK.length], fg: "#f2efe6" };
    }
    let sampler = null;
    /** A cover's colour, a touch deeper than its average as a printed spine reads, and the ink for it. @param {HTMLImageElement} img */
    function averageColour(img) {
      try {
        sampler = sampler || document.createElement("canvas");
        sampler.width = sampler.height = 6;
        const ctx = sampler.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 6, 6);
        const d = ctx.getImageData(0, 0, 6, 6).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4, k = 0.82;
        r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
        const lum = 0.2126 * r * k + 0.7152 * g * k + 0.0722 * b * k;
        return { bg: `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`, fg: lum > 150 ? "#17191c" : "#f2efe6" };
      } catch (e) {
        return null;   // a picture this page may not read: the spine keeps its stand-in colour
      }
    }

    return { coverImg, frontHTML, spineHTML, spineColour, averageColour };
  }

  /**
   * The genre on an album's spine (owner, 5 Dec, item 216: "I want genres to show on the spines of the albums on the
   * shelf … at the bottom where quality and date is shown"): ONE, the first of its genres as the server lists them
   * (`g`, places in the library's genres, commonest first), so the library's broad name wins over a rare one; none when it
   * has none. Mallard's core ShelfLibrary.spineGenre is the same rule (lib/shelfspine.test.js / ShelfTest).
   * @param {{name: string}[]} genres @param {any} a @returns {string}
   */
  function spineGenre(genres, a) {
    const at = a && Array.isArray(a.g) && a.g.length ? Math.min(...a.g) : -1;
    const g = at >= 0 ? genres[at] : null;
    return g && g.name ? String(g.name) : "";
  }

  window.ShelfFaces = { create, spineGenre };
})();
