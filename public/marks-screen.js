/*
 * marks-screen.js — Bookmarks and Tags as SCREENS (owner, 3 Dec, bug-list item 153: "like album grid screens", the
 * rows kept, a small cover at the far left of each from the first four albums of the bookmark or tag). A screen takes
 * the album grid as the walls do (app.js enterFullWall: the wall's heading, Back to Home or to where it was opened from);
 * each row's cover is a 2 × 2 of the first four albums its view shows, asked of the Library wall itself
 * (/api/library/albums, count 4, the view's own query, in libViewQuery's order) — so what it shows is what a tap opens.
 * bookmarks.js and tags.js draw their rows with it; Mallard draws the same (MarksScreens.kt, core Marks).
 * A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  const NOT_FACETS = new Set(["sort", "dir", "seed", "played", "prefix"]);
  const SIZE = 120;   // each quarter is ~28px; a whole cover of a one-album view is 56

  /** The query string a view asks the wall with (app.js libViewQuery; core LibraryView.query): sort, way, a random
   *  one's seed, each facet's values in [ids]' order, the listening. Never the name filter. */
  function query(v, ids) {
    v = v || {};
    const p = new URLSearchParams();
    p.set("sort", v.sort || "album");
    p.set("dir", v.dir === "desc" ? "desc" : "asc");
    if (v.sort === "random") p.set("seed", String(v.seed == null ? 1 : v.seed));
    const keys = ids || Object.keys(v).filter((k) => !NOT_FACETS.has(k));
    for (const id of keys) for (const x of (Array.isArray(v[id]) ? v[id] : [])) p.append(id, String(x));
    if (v.played && v.played !== "any") p.set("played", v.played);
    return p.toString();
  }
  /** The covers of a page of albums: the first four that have one. */
  const coversOf = (albums) => (albums || []).map((a) => a && a.image_key).filter(Boolean).slice(0, 4);
  window.__marks = { query, coversOf };
  if (typeof document === "undefined" || !document.body) return;

  const kept = new Map();   // query → covers, for this visit of the page: a redraw after Rename asks nothing again
  const waiting = [];
  let running = 0;
  function covers(v) {
    const q = query(v, window.__libFacetIds);
    if (kept.has(q)) return kept.get(q);
    const p = new Promise((resolve) => { waiting.push({ q, resolve }); pump(); });
    kept.set(q, p);
    return p;
  }
  function pump() {   // three at a time: a long list of tags must not stand in front of the screen's own reads
    while (running < 3 && waiting.length) {
      const { q, resolve } = waiting.shift();
      running++;
      fetch("/api/library/albums?offset=0&count=4&" + q)
        .then((r) => (r.ok ? r.json() : null)).then((j) => coversOf(j && j.albums)).catch(() => { kept.delete(q); return []; })
        .then((k) => { running--; resolve(k); pump(); });
    }
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  /** The 2 × 2 (one cover alone fills it; none leaves the ground). */
  function art(v) {
    const box = el("div", "marks-art");
    box.setAttribute("aria-hidden", "true");
    covers(v).then((keys) => {
      box.classList.toggle("is-one", keys.length === 1);
      for (const k of keys) {
        const img = el("img");
        img.alt = ""; img.loading = "lazy"; img.decoding = "async";
        img.src = "/api/image/" + encodeURIComponent(k) + "?size=" + SIZE;
        box.appendChild(img);
      }
    });
    return box;
  }

  /** A row: the cover, the name and its line (a tap opens [view]), then Rename and Delete. */
  function row(o) {
    const r = el("div", "bm-row marks-row");
    const go = el("button", "bm-open"); go.type = "button";
    go.append(el("span", "bm-name", o.name), el("span", "bm-sub", o.sub));
    go.addEventListener("click", o.onOpen);
    const ren = el("button", "bm-act", "Rename"); ren.type = "button";
    ren.addEventListener("click", o.onRename);
    const del = el("button", "bm-act is-del", "Delete"); del.type = "button";
    del.addEventListener("click", o.onDelete);
    r.append(art(o.view), go, ren, del);
    return r;
  }

  /** Takes the album grid for a screen called [title]; Back goes to [back] when given, else Home. Answers its page. */
  function screen(title, back) {
    if (!window.__enterFullWall) return null;
    window.__enterFullWall(title);
    if (back && window.__setTopbarBack) window.__setTopbarBack(back);
    kept.clear();
    const grid = document.getElementById("album-grid");
    if (!grid) return null;
    const page = el("div", "marks-page");
    grid.appendChild(page);
    return page;
  }
  Object.assign(window.__marks, { screen, row, el });
})();
