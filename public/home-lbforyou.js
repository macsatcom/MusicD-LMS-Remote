// @ts-check
/*
 * home-lbforyou.js — Home's two ListenBrainz Fresh Releases rows (owner, 2026-11-30; Mallard's Home has the same), through
 * the MPP (lib/lbforyou.js): ListenBrainz For You, the plugin's own For You list (/api/home/lbforyou), and New Releases,
 * its All Releases for this week, which moves with Friday's releases by the plugin's own week settings (/api/home/lbnew;
 * bug-list item 39). A release the library has opens its album page; any other its first streaming match as the album
 * page (item 192, app-album.js __openRelease), else the plugin's page for it in the Apps sheet, as Apps opens it; a row's
 * title opens its whole list there. A row hides itself while it has
 * nothing (or LMS has no plugin); switched off in Settings → Home Screen it isn't asked at all. They join home-later.js's
 * window.__homeExtras, which app.js's showHome calls on each visit.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const zone = () => { const z = /** @type {HTMLSelectElement|null} */ (document.getElementById("zone-select")); return (z && z.value) || ""; };
  /** Each row: its id (the Home row's and the route's), and the list's name for its page. */
  const ROWS = [["lbforyou", "For You"], ["lbnew", "New Releases"]];
  /** Each row's whole list's token, for its title. @type {Record<string, string|null>} */
  const page = {};

  /** @param {any} r a release */
  function open(r) {
    if (r.album && Number.isInteger(r.album.offset)) return w.__openAlbum(r.album, { source: "home", filter: null });
    if (!r.go || !w.__openAppPage) return;
    // any other: its first streaming match as the album page, else the plugin's page for it (item 192)
    if (r.release && w.__openRelease) return w.__openRelease(r, (m) => (m.album && Number.isInteger(m.album.offset) ? w.__openAlbum(m.album, { source: "home", filter: null })
      : w.__openAppAlbum(m)), () => w.__openAppPage(r.title, r.go));
    w.__openAppPage(r.title, r.go);
  }

  /** When each row was last read, and its rows. The plugin's list is walked through Lyrion, so a visit within ten
   *  minutes (well inside its tokens' thirty) keeps what is shown without asking (item 56). @type {Record<string, number>} */
  const at = {};
  /** @type {Record<string, any[]>} */ const now = {};
  /** @param {string} id */
  async function load(id) {
    const shownEl = document.getElementById("home-" + id);
    if (at[id] && Date.now() - at[id] < 10 * 60 * 1000 && shownEl && shownEl.childElementCount) return;
    const el = document.getElementById("home-" + id);
    const sec = el && el.closest(".home-section");
    if (!el || !sec) return;
    try {
      const res = await fetch("/api/home/" + id + "?zone=" + encodeURIComponent(zone()), { cache: "no-store" });
      if (!res.ok) return;   // a passing failure: what's painted stays
      const j = await res.json();
      const rows = (j && j.rows) || [];
      page[id] = (j && j.page) || null;
      at[id] = Date.now();
      now[id] = rows;   // the tiles open today's rows: their tokens are this answer's
      if (!rows.length) { sec.classList.add("hidden"); el.innerHTML = ""; if (w.__forgetShown) w.__forgetShown(el); return; }
      sec.classList.remove("hidden");
      if (w.__showsAlready && w.__showsAlready(el, rows.map((r) => [r.title, r.subtitle, r.image_key, r.album && r.album.offset]))) return;   // the same releases: kept (item 56)
      el.innerHTML = "";
      rows.forEach((r, i) => el.appendChild(w.__buildAlbumTile({ title: r.title, subtitle: r.subtitle || "", image_key: r.image_key || null }, () => open(now[id][i] || r))));
    } catch (e) { /* the server away: what's painted stays */ }
  }

  for (const [id, name] of ROWS) {
    const title = document.getElementById("home-" + id + "-title");
    const all = () => { const p = page[id]; if (p && w.__openAppPage) w.__openAppPage(name, p); };
    if (title) { title.addEventListener("click", all); title.addEventListener("keydown", (e) => { if (e.key === "Enter") all(); }); }
  }

  const before = w.__homeExtras;
  /** @param {(id: string) => boolean} rowOn Home's own switch for a row */
  w.__homeExtras = (rowOn) => { if (before) before(rowOn); for (const [id] of ROWS) if (rowOn(id)) load(id); };
})();
