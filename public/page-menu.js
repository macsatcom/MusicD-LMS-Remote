/*
 * page-menu.js — an album grid's ⋯, ALWAYS there (owner, 3 Dec, bug-list item 155: "The only way currently to view the
 * overflow menu on library, genre grids etc is entering multi select mode. Show the overflow menu at all times", Roon's
 * way: every page has its ⋯ and Tags in it). On every screen that shows albums in the grid — the Library (as it is
 * focused), a genre, decade or random wall, Not played, a label, an artist's page, search — the top bar's ⋯ acts on the
 * whole page: Play all, Add all to queue, Tags… (every album here), Select albums; an artist's page adds Tag this
 * artist… (item 156). Choosing albums still swaps the bar
 * for the selection's own row and menu (app.js), which act on the chosen ones.
 * The Library's page is its VIEW, not the albums loaded so far: Tags… names the view and the server tags every album it
 * shows (POST /api/tags/set { view }); Play and Queue are left out there (a whole library is not a queue).
 * The Artists wall's ⋯ (item 163, artists-wall.js `__artistsPage`): Tags… for every artist shown, Select artists.
 * Mallard draws the same (core PageMenu.kt; lib/pagemenu.test.js and PageMenuTest hold one table).
 * A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  const ONE = new Set(["sort", "dir", "seed", "played", "prefix"]);

  /** A Library view's query string → the view the server reads (/api/library/albums' own shape): sort, way, seed,
   *  listening and name filter as one value each, every facet as a list. */
  function viewOf(query) {
    const v = {};
    for (const [k, x] of new URLSearchParams(query || "")) {
      if (ONE.has(k)) v[k] = x;
      else (v[k] = v[k] || []).push(x);
    }
    return v;
  }

  /** What the page's ⋯ offers: [lib] the Library's { total, query } while it is shown, else null; [offsets] the albums
   *  the grid shows (library offsets, each once); [artist] the artist whose page it is (item 156: Tag this artist…).
   *  Answers { count, view?, offsets?, artist?, rows: [ids] } or null (no menu). */
  function pageOf(lib, offsets, artist) {
    if (lib) return { count: lib.total, view: viewOf(lib.query), rows: lib.total ? ["tags", "select"] : [] };
    const seen = new Set(), list = [];
    for (const o of offsets || []) if (Number.isInteger(o) && !seen.has(o)) { seen.add(o); list.push(o); }
    const name = String(artist || "").trim();
    if (!list.length) return name ? { count: 0, artist: name, rows: ["artist"] } : null;
    const page = { count: list.length, offsets: list, rows: ["play", "queue", "tags", "select"] };
    if (name) { page.artist = name; page.rows.splice(3, 0, "artist"); }
    return page;
  }

  const LABELS = { play: "Play all", queue: "Add all to queue", tags: "Tags…", artist: "Tag this artist…", select: "Select albums",
    artistsTags: "Tags…", artistsSelect: "Select artists" };
  /** The menu's heading: how many albums (or [noun]s: the Artists wall's "artist") the page holds. */
  const heading = (n, noun = "album") => (n === 1 ? "1 " + noun : Number(n || 0).toLocaleString("en-GB") + " " + noun + "s") + " on this page";
  window.__pageMenu = { viewOf, pageOf, heading, LABELS };
  if (typeof document === "undefined" || !document.body) return;

  const btn = document.getElementById("page-menu-btn");
  const grid = document.getElementById("album-grid");
  const home = document.getElementById("home-view");
  if (!btn || !grid) return;

  /** The albums the grid shows now (its tiles' offsets; a label's own tiles are not albums). */
  function shownOffsets() {
    return [...grid.querySelectorAll(".album[data-offset]:not(.label-tile)")].map((b) => Number(b.dataset.offset));
  }
  function visible(e) { return !!e && !e.classList.contains("hidden") && e.getClientRects().length > 0; }
  function current() {
    if (!visible(grid) || (home && visible(home))) return null;
    const wall = window.__artistsPage && window.__artistsPage();   // the Artists wall's own (item 163)
    if (wall) return wall;
    // An artist's page opened from the Library sits over it: the page is then the artist's albums.
    const artist = window.__inArtistView && window.__inArtistView();
    const count = document.getElementById("content-count");
    const name = artist && window.__artistPage && count ? window.__artistPage.nameOf(count.textContent) : "";
    return pageOf(!artist && window.__libWallNow ? window.__libWallNow() : null, shownOffsets(), name);
  }

  let queued = false;
  function refresh() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const p = current();
      btn.classList.toggle("hidden", !(p && p.rows.length));
      document.body.classList.toggle("has-page-menu", !!(p && p.rows.length));
    });
  }
  const watch = new MutationObserver(refresh);
  watch.observe(grid, { childList: true, attributes: true, attributeFilter: ["class"] });
  if (home) watch.observe(home, { attributes: true, attributeFilter: ["class"] });
  const lib = document.getElementById("library-controls");
  if (lib) watch.observe(lib, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", refresh);
  refresh();

  function run(id, p) {
    if (p.artists) return window.__artistsAct && window.__artistsAct(id);
    const items = (p.offsets || []).map((offset) => ({ offset }));
    if (id === "play" && window.__albumAction) return window.__albumAction(items, "play_now");
    if (id === "queue" && window.__albumAction) return window.__albumAction(items, "queue");
    if (id === "tags" && window.__tagsForPage) return window.__tagsForPage(p);
    if (id === "artist" && window.__tagsForArtist) return window.__tagsForArtist(p.artist);
    if (id === "select" && window.__enterAlbumSelectMode) return window.__enterAlbumSelectMode();
  }
  btn.addEventListener("click", () => {
    const p = current();
    if (!p || !window.__openOptionsMenu) return;
    window.__openOptionsMenu(btn, (menu) => {
      menu.textContent = "";
      const head = document.createElement("div");
      head.className = "page-menu-head";
      head.textContent = heading(p.count, p.noun);
      menu.appendChild(head);
      for (const id of p.rows) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "lib-sort-row"; b.setAttribute("role", "menuitem"); b.dataset.page = id;
        const l = document.createElement("div"); l.className = "lib-sort-label"; l.textContent = LABELS[id];
        b.appendChild(l);
        b.addEventListener("click", () => { if (window.__closeOptionsMenu) window.__closeOptionsMenu(); run(id, p); });
        menu.appendChild(b);
      }
    }, "This page");
  });
})();
