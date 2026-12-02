// @ts-check
/*
 * artist-sort.js — the order of an artist's albums (owner, 2 Dec, bug-list item 76): Newest first (the default), Oldest
 * first or A–Z, the server's `sort` on /api/artist-albums (lib/browse.js artistAlbums), kept on this device. A "Sort"
 * button beside the artist page's count opens the app's one dropdown; Mallard's ArtistSort.kt offers the same three.
 */
(function () {
  "use strict";
  const w = /** @type {any} */ (window);
  const KEY = "mallard-artist-sort";
  const CHOICES = [["year", "Newest first"], ["year_asc", "Oldest first"], ["title", "A–Z"]];
  /** @returns {string} */
  function current() {
    let v = null;
    try { v = localStorage.getItem(KEY); } catch (e) { v = null; }
    return CHOICES.some((c) => c[0] === v) ? /** @type {string} */ (v) : "year";
  }
  /** The query string's part for the albums asked for. */
  w.__artistSortParam = () => "&sort=" + encodeURIComponent(current());
  /**
   * The Sort button into [bar] (the artist page's count row); [rerun] draws the page again in the order chosen.
   * @param {HTMLElement} bar @param {() => void} rerun
   */
  w.__artistSortPill = (bar, rerun) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lib-ctl artist-sort-btn";
    btn.setAttribute("aria-haspopup", "menu");
    const now = CHOICES.find((c) => c[0] === current()) || CHOICES[0];
    btn.textContent = now[1] + " ▾";
    btn.addEventListener("click", () => {
      if (!w.__openOptionsMenu) return;
      w.__openOptionsMenu(btn, (/** @type {HTMLElement} */ menu) => {
        for (const [v, words] of CHOICES) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "lib-sort-row" + (v === current() ? " is-active" : "");
          b.setAttribute("role", "menuitemradio");
          b.setAttribute("aria-checked", String(v === current()));
          const l = document.createElement("div");
          l.className = "lib-sort-label";
          l.textContent = words;
          b.appendChild(l);
          b.addEventListener("click", () => {
            try { localStorage.setItem(KEY, v); } catch (e) { /* kept for this visit only */ }
            if (w.__closeOptionsMenu) w.__closeOptionsMenu();
            rerun();
          });
          menu.appendChild(b);
        }
      }, "Order of the albums");
    });
    bar.appendChild(btn);
  };
})();
