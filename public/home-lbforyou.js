// @ts-check
/*
 * home-lbforyou.js — Home's ListenBrainz For You row (owner, 2026-11-30; Mallard's Home has the same): the releases of
 * the ListenBrainz Fresh Releases plugin's own For You list, through the MPP's /api/home/lbforyou (lib/lbforyou.js).
 * A release the library has opens its album page; any other the plugin's page for it (its streaming matches) in the
 * Apps sheet, as Apps opens it; the row's title opens the whole list there. The row hides itself while it has nothing
 * (or LMS has no plugin); switched off in Settings → Home Screen it isn't asked at all. It joins home-later.js's
 * window.__homeExtras, which app.js's showHome calls on each visit.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const zone = () => { const z = /** @type {HTMLSelectElement|null} */ (document.getElementById("zone-select")); return (z && z.value) || ""; };
  /** The whole list's token, for the title. @type {string|null} */
  let page = null;

  /** @param {any} r a release */
  function open(r) {
    if (r.album && Number.isInteger(r.album.offset)) return w.__openAlbum(r.album, { source: "home", filter: null });
    if (r.go && w.__openAppPage) w.__openAppPage(r.title, r.go);
  }

  async function load() {
    const el = document.getElementById("home-lbforyou");
    const sec = el && el.closest(".home-section");
    if (!el || !sec) return;
    try {
      const res = await fetch("/api/home/lbforyou?zone=" + encodeURIComponent(zone()), { cache: "no-store" });
      if (!res.ok) return;   // a passing failure: what's painted stays
      const j = await res.json();
      const rows = (j && j.rows) || [];
      page = (j && j.page) || null;
      if (!rows.length) { sec.classList.add("hidden"); el.innerHTML = ""; return; }
      el.innerHTML = "";
      for (const r of rows) el.appendChild(w.__buildAlbumTile({ title: r.title, subtitle: r.subtitle || "", image_key: r.image_key || null }, () => open(r)));
      sec.classList.remove("hidden");
    } catch (e) { /* the server away: what's painted stays */ }
  }

  const title = document.getElementById("home-lbforyou-title");
  const all = () => { if (page && w.__openAppPage) w.__openAppPage("For You", page); };
  if (title) { title.addEventListener("click", all); title.addEventListener("keydown", (e) => { if (e.key === "Enter") all(); }); }

  const before = w.__homeExtras;
  /** @param {(id: string) => boolean} rowOn Home's own switch for a row */
  w.__homeExtras = (rowOn) => { if (before) before(rowOn); if (rowOn("lbforyou")) load(); };
})();
