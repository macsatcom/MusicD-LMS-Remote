// @ts-check
/*
 * app-search.js — one search for everything (owner, 30 Nov, bug-list item 55: "Search … must be a global search.
 * Searches all apps/plugins like Qobuz and Tidal"; Mallard's SearchScreen does the same). After the library's own
 * results (app.js's search), every app LMS offers this room's player is searched with its OWN search, found by the server
 * (/api/search/apps, /api/search/app; lib/appsearch.js): each app a section of its own, drawn as it answers (a slow plugin
 * holds nothing up) with the Apps screen's own rows and tiles (apps-browser.js window.__appRows): the albums it found as
 * the Library's tiles, then its other folders (Tracks, Playlists…) as rows that open in the Apps sheet. Its artists
 * lead it (item 99, as Mandarin's): a row of round photos, the server's `artists` (lib/appsearch.js artistsOf); a tap opens
 * Mallard's artist page (item 105).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const zone = () => { const z = /** @type {HTMLSelectElement|null} */ (document.getElementById("zone-select")); return (z && z.value) || ""; };
  const AT_ONCE = 2;   // apps asked at a time: every plugin call is LMS's, as the room's polling is

  /** @param {string} url */
  async function get(url) {
    const r = await fetch(url, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
    return j;
  }

  /** One app's section: its name, the albums it found, then its other folders. @param {any} a @param {any} res */
  function section(a, res) {
    const rows = ((res.menu && res.menu.rows) || []).filter((/** @type {any} */ r) => !r.line && (r.kind !== "text" || res.menu.rows.length === 1));
    // an album (the engine's album page, or one the library has): a tile; anything else a row (lib/appsearch.js isAlbum)
    const isAlbum = (/** @type {any} */ r) => !!r.album_page || !!(r.album && Number.isInteger(r.album.offset));
    const albums = (res.albums ? res.albums.rows : rows.filter(isAlbum)).slice(0, 12);
    const folders = rows.filter((/** @type {any} */ r) => !isAlbum(r));
    const artists = (res.artists && res.artists.rows) || [];
    if (!albums.length && !folders.length && !artists.length) return null;
    const sec = document.createElement("div");
    sec.className = "app-search-section";
    sec.dataset.app = a.tag;
    const hdr = document.createElement("div");
    hdr.className = "search-section-header app-search-head";
    hdr.textContent = a.name;
    sec.appendChild(hdr);
    if (artists.length) sec.appendChild(artistRow(artists));   // its artists first, then its albums (item 99, Mandarin's)
    if (albums.length && w.__appRows) {
      const grid = document.createElement("div"); grid.className = "album-grid app-albums";
      for (const r of albums) grid.appendChild(w.__appRows.albumTile(r));
      sec.appendChild(grid);
      // all of them: the folder the albums came from, in the Apps sheet
      if (res.albums && res.albums.go) {
        const more = w.__appRows.line({ kind: "node", title: res.albums.title + " — all", go: res.albums.go });
        more.classList.add("app-search-all");
        sec.appendChild(more);
      }
    }
    if (folders.length && w.__appRows) {
      const box = document.createElement("div"); box.className = "qb-nodes";
      for (const r of folders) if (!(res.albums && r.go === res.albums.go) && !(res.artists && r.go === res.artists.go)) box.appendChild(w.__appRows.line(r));
      if (box.childNodes.length) sec.appendChild(box);
    }
    return sec;
  }

  /**
   * A service's artists as Mandarin's search draws them (owner, 2 Dec, item 99): a row of round photos, each name under its
   * own, scrolling sideways; a tap opens Mallard's artist page (item 105). @param {any[]} artists
   */
  function artistRow(artists) {
    const row = document.createElement("div"); row.className = "app-artists";
    for (const r of artists) {
      const b = document.createElement("button"); b.type = "button"; b.className = "app-artist";
      const pic = document.createElement("span"); pic.className = "app-artist-pic";
      const src = r.image_key ? "/api/image/" + encodeURIComponent(r.image_key) + "?size=112" : r.image_path || "";
      if (src) { const img = document.createElement("img"); img.alt = ""; img.loading = "lazy"; img.src = src; img.onerror = () => img.remove(); pic.appendChild(img); }
      const name = document.createElement("span"); name.className = "app-artist-name"; name.textContent = r.title || "";
      b.append(pic, name);
      // Mallard's own artist page, as a library artist's (item 105: every service's albums of them, item 32), not the plugin's
      b.addEventListener("click", () => { if (w.__showArtistAlbums) w.__showArtistAlbums(r.title || ""); else if (w.__appRows && r.go) w.__appRows.open(r.title || "", r.go); });
      row.appendChild(b);
    }
    return row;
  }

  /**
   * Search every app for [q] into [wrap] (app.js's external results), each section as it answers; [alive] says the
   * search is still the current one; [found] is called as the first section lands (app.js shows the wrap then).
   * Returns at once (0: nothing yet). @param {string} q @param {HTMLElement} wrap @param {() => boolean} alive @param {() => void} found
   */
  w.__appSearch = (q, wrap, alive, found) => {
    const box = document.createElement("div"); box.className = "app-search-wrap";
    wrap.prepend(box);
    const z = zone();
    (async () => {
      let apps = [];
      try { apps = (await get("/api/search/apps?zone=" + encodeURIComponent(z))).apps || []; } catch (e) { return; }
      // opened from an app's own Search row (apps-browser.js): that app's section first
      const first = w.__appSearchFirst;
      if (first) apps.sort((/** @type {any} */ a, /** @type {any} */ b) => (b.tag === first ? 1 : 0) - (a.tag === first ? 1 : 0));
      const slots = apps.map(() => /** @type {HTMLElement|null} */ (null));
      let next = 0;
      const one = async () => {
        while (next < apps.length && alive()) {
          const i = next++, a = apps[i];
          const res = await get("/api/search/app?" + new URLSearchParams({ tag: a.tag, q, zone: z })).catch(() => null);
          if (!alive() || !res || res.none) continue;
          const sec = section(a, res);
          if (!sec) continue;
          slots[i] = sec;
          // in the apps' own order, whichever answers first
          const after = slots.slice(i + 1).find((s) => s && s.parentNode === box);
          box.insertBefore(sec, after || null);
          found();
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, one));
    })();
    return 0;
  };
})();
