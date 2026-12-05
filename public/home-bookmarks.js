// @ts-check
/*
 * home-bookmarks.js — Home's Bookmarks row (owner, 4 Dec, bug-list item 183): each of the Library's bookmarks as a tile,
 * a 2 × 2 of the first four albums its view shows (item 203: those of its first four with a cover, asked of the Library
 * wall itself, as the Bookmarks screen's 2 × 2 is: marks-screen.js; one alone fills the tile), each wearing its service's
 * mark in its own cell's proportion (item 202, cover-mark.js) and under it the bookmark's name with its way, ↑ or ↓ (bookmarks.js
 * tile = core Bookmarks.tile). A tap opens the Library as the bookmark saved it; the title opens the Bookmarks screen. The
 * row hides itself while there are none, and is the first of Home's switches (lib/features.js HOME_ROW_IDS), moved as
 * the others. Mallard's Home has the same row (HomeKept.bookmarks). Asked on each Home visit, redrawn only when what it
 * shows changed (screen-keep.js, item 56).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  /** Each view's covers ({ key, source }), by its query, kept five minutes: a visit soon after asks only what it hasn't,
   *  and the library's new albums show within minutes. @type {Map<string, Promise<{ key: string, source: string }[]>>} */
  const covers = new Map();
  let keptAt = 0;
  /** The first four albums with a cover, as __marks.coversOf picks them, with where each is from. @param {any[]} albums */
  const coversOf = (albums) => (albums || []).filter((a) => a && a.image_key).slice(0, 4).map((a) => ({ key: String(a.image_key), source: String(a.source || "") }));
  /** @param {any} view @returns {Promise<{ key: string, source: string }[]>} */
  function cover(view) {
    const q = w.__marks.query(view, w.__libFacetIds);
    if (!covers.has(q)) {
      covers.set(q, fetch("/api/library/albums?offset=0&count=4&" + q)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => coversOf(j && j.albums))
        .catch(() => { covers.delete(q); return []; }));
    }
    return /** @type {Promise<{ key: string, source: string }[]>} */ (covers.get(q));
  }

  async function load() {
    const el = document.getElementById("home-bookmarks");
    const sec = el && el.closest(".home-section");
    if (!el || !sec || !w.__marks || !w.__bookmarks) return;
    if (Date.now() - keptAt > 5 * 60 * 1000) { covers.clear(); keptAt = Date.now(); }
    try {
      const r = await fetch("/api/bookmarks", { cache: "no-store" });
      if (!r.ok) return;   // a passing failure: what's painted stays
      const list = (((await r.json()) || {}).bookmarks || []).filter((/** @type {any} */ b) => b && String(b.name || "").trim());
      const got = await Promise.all(list.map((/** @type {any} */ b) => cover(b.view)));
      draw(el, sec, list.map((/** @type {any} */ b, /** @type {number} */ i) => ({ view: b.view, title: w.__bookmarks.tile(b), subtitle: "",
        art: got[i].map((c) => c.key), sources: got[i].map((c) => c.source), image_key: got[i][0] ? got[i][0].key : null, source: "library" })));
    } catch (e) { /* the server away: what's painted stays */ }
  }
  /** @param {HTMLElement} el @param {Element} sec @param {any[]} tiles */
  function draw(el, sec, tiles) {
    if (!tiles.length) { sec.classList.add("hidden"); el.innerHTML = ""; if (w.__forgetShown) w.__forgetShown(el); return; }
    sec.classList.remove("hidden");
    if (w.__showsAlready && w.__showsAlready(el, tiles.map((t) => [t.title, t.art.join(","), t.sources.join(","), JSON.stringify(t.view)]))) return;
    el.innerHTML = "";
    for (const t of tiles) {
      const tile = w.__buildAlbumTile(t, () => { if (w.__openLibraryView) w.__openLibraryView(t.view); });
      tile.classList.add("home-bookmark-tile");
      marks(tile, t.sources);
      el.appendChild(tile);
    }
  }

  /** Each cover's service mark in its cell (the tile's 2 × 2 drawn again over it; one cover, the whole tile). @param {any} tile @param {string[]} sources */
  function marks(tile, sources) {
    const wrap = tile.querySelector && tile.querySelector(".album-art-wrap");
    if (!wrap || !w.__coverMark || !sources.some((s) => w.__coverMark(s))) return;
    const grid = document.createElement("div");
    grid.className = "mosaic-marks" + (sources.length === 1 ? " is-one" : "");
    for (const s of sources) {
      const cell = grid.appendChild(document.createElement("div"));
      const m = w.__coverMark(s);
      if (m) cell.appendChild(m);
    }
    wrap.appendChild(grid);
  }

  const title = document.getElementById("home-bookmarks-title");
  const open = () => { if (w.__bookmarks && w.__bookmarks.open) w.__bookmarks.open(); };
  if (title) {
    title.addEventListener("click", open);
    title.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => { if (e.key === "Enter") open(); });
  }
  // Home's visit (app.js showHome → __homeExtras): this row asked with the rest, while it is switched on.
  const before = w.__homeExtras;
  /** @param {(id: string) => boolean} rowOn */
  w.__homeExtras = (rowOn) => { if (before) before(rowOn); if (rowOn("bookmarks")) load(); };
})();
