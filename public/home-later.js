// @ts-check
/*
 * home-later.js — Home's Listen Later and Wish List rows (owner request; Mallard's Home has the same two): the albums
 * on each of the Listen Later plugin's lists, through the MPP's /api/listenlater/albums: the library's open their album
 * page, any other saved album (a release the library hasn't imported) carries the plugin's own artwork and opens the
 * plugin's page for it, as Apps does (owner, 2 Dec: its `app`). Each
 * row hides itself while it has nothing (or LMS has no plugin), as Recently played does; switched off in Settings →
 * Home Screen it isn't asked at all. app.js's showHome calls window.__homeExtras(rowOn) on each visit.
 * Each title opens its list's own page as Apps shows it, the album grid (bug-list item 43: the answer's `page`). And the
 * app's own Favourites row (item 44; Mallard's Home has it): its title opens Favourites, an album grid. Each is asked again
 * on each visit but redrawn only when its albums changed (screen-keep.js, item 56).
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
      pages[list] = (j && j.page) || null;
      latest[id] = albums;   // a kept tile opens the newest answer's: tokens are new in every one (30 minutes each)
      draw(el, sec, albums);
    } catch (e) { /* the server away: what's painted stays */ }
  }
  /** A row's albums, drawn only when they differ from what it shows (item 56). @param {HTMLElement} el @param {Element} sec @param {any[]} albums */
  function draw(el, sec, albums) {
    if (!albums.length) { sec.classList.add("hidden"); el.innerHTML = ""; if (w.__forgetShown) w.__forgetShown(el); return; }
    sec.classList.remove("hidden");
    if (w.__showsAlready && w.__showsAlready(el, albums.map((a) => [a.offset, a.title, a.subtitle, a.image_key]))) return;
    el.innerHTML = "";
    albums.forEach((a, i) => el.appendChild(w.__buildAlbumTile(a, () => {
      const now = (latest[el.id] && latest[el.id][i]) || a;
      if (now.app) { if (w.__openAppPage) w.__openAppPage(now.app.title, now.app.go); }
      else w.__openAlbum(now, { source: "home", filter: null });
    })));
    if (w.__repaintFavMarks) w.__repaintFavMarks();
  }
  /** Favourites, the app's own (only those the library has: a tile that opens nothing would read as broken). */
  async function loadFavourites() {
    const el = document.getElementById("home-favourites");
    const sec = el && el.closest(".home-section");
    if (!el || !sec) return;
    try {
      const r = await fetch("/api/favourites", { cache: "no-store" });
      if (!r.ok) return;
      draw(el, sec, (((await r.json()) || {}).albums || []).filter((/** @type {any} */ a) => Number.isInteger(a.offset)).slice(0, 30));
    } catch (e) { /* the server away: what's painted stays */ }
  }

  /** Each row's albums as last answered, by its element's id. @type {Record<string, any[]>} */
  const latest = {};
  /** Each list's page in Apps (its title opens it). @type {Record<string, any>} */
  const pages = {};
  /** @param {string} id @param {() => void} go */
  function titleOpens(id, go) {
    const t = document.getElementById(id);
    if (!t) return;
    t.addEventListener("click", go);
    t.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => { if (e.key === "Enter") go(); });
  }
  for (const [list] of ROWS) titleOpens("home-" + list + "-title", () => { const p = pages[list]; if (p && w.__openAppPage) w.__openAppPage(p.title, p.go); });
  titleOpens("home-favourites-title", () => { if (w.__openFavourites) w.__openFavourites(); });

  /** @param {(id: string) => boolean} rowOn Home's own switch for a row */
  w.__homeExtras = (rowOn) => { for (const [list, id] of ROWS) if (rowOn(list)) load(list, id); if (rowOn("favourites")) loadFavourites(); };
})();
