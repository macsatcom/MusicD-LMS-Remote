// @ts-check
/*
 * home-later.js — Home's Listen Later and Wish List rows (owner request; Mallard's Home has the same two): the albums
 * on each of the Listen Later plugin's lists that the library holds, through the MPP's /api/listenlater/albums. Each
 * row hides itself while it has nothing (or LMS has no plugin), as Recently played does; switched off in Settings →
 * Home Screen it isn't asked at all. app.js's showHome calls window.__homeExtras(rowOn) on each visit.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const ROWS = [["later", "home-later"], ["wishlist", "home-wishlist"]];
  /** @param {string} list @param {string} id */
  async function load(list, id) {
    const el = document.getElementById(id);
    const sec = el && el.closest(".home-section");
    if (!el || !sec) return;
    try {
      const r = await fetch("/api/listenlater/albums?list=" + list, { cache: "no-store" });
      if (!r.ok) return;   // a passing failure: what's painted stays
      const j = await r.json();
      const albums = (j && j.albums) || [];
      if (!albums.length) { sec.classList.add("hidden"); el.innerHTML = ""; return; }
      el.innerHTML = "";
      for (const a of albums) el.appendChild(w.__buildAlbumTile(a, () => w.__openAlbum(a, { source: "home", filter: null })));
      sec.classList.remove("hidden");
      if (w.__repaintFavMarks) w.__repaintFavMarks();
    } catch (e) { /* the server away: what's painted stays */ }
  }
  /** @param {(id: string) => boolean} rowOn Home's own switch for a row */
  w.__homeExtras = (rowOn) => { for (const [list, id] of ROWS) if (rowOn(list)) load(list, id); };
})();
