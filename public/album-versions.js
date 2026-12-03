// @ts-check
/*
 * album-versions.js — an album's VERSIONS (owner, bug-list item 33; Mandarin's Versions tab, Mallard's the same): the
 * library's albums by the same artist with the same title whatever the edition words (remastered, deluxe, special
 * edition…) and the year, then each streaming service's editions the library hasn't (lib/discography.js,
 * /api/album/versions). Each row says its edition (or its year) and its source; one a service has and the library
 * hasn't wears ＋ (into that service's library, item 30), one added from a service − (out of it again); the library's own
 * files neither. A tap opens that version. A third tab on a phone (album-page.js setTab), under More in three columns;
 * read when first shown, for a library album, or a Qobuz or TIDAL album page by its names (item 137). ONE TILE PER ALBUM (item 64, lib/albumversions.js): the Library shows
 * each album's MAIN version; its row says Main, and ⋯ on another copy makes it the main one.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const zone = () => { const z = /** @type {HTMLSelectElement|null} */ (document.getElementById("zone-select")); return (z && z.value) || ""; };
  const FROM = /** @type {Record<string, string>} */ ({ library: "Your files", qobuz: "Qobuz", tidal: "TIDAL", deezer: "Deezer", spotty: "Spotify" });
  const toast = (/** @type {string} */ m, /** @type {boolean} */ bad = false) => { if (w.__showToast) w.__showToast(m, bad ? "error" : undefined); };
  const modal = $("album-modal"), tabs = $("album-tabs");
  if (!modal || !tabs) return;

  const tab = document.createElement("button");
  tab.type = "button"; tab.className = "album-tab hidden"; tab.dataset.atab = "versions"; tab.setAttribute("role", "tab"); tab.textContent = "Versions";
  tabs.appendChild(tab);
  const pane = document.createElement("div"); pane.id = "album-versions"; pane.className = "album-versions";
  const more = $("album-more");
  if (more && more.parentNode) more.parentNode.insertBefore(pane, more.nextSibling);

  /** @type {{ offset?: number, ref?: any, year?: number, read: boolean }|null} */ let cur = null;

  /** The control at a row's right: ＋ in, − out, none for the library's own files. @param {any} v */
  function control(v) {
    const svc = v.kind === "service" ? v.row.service : v.source;
    const ref = v.kind === "service" ? (v.row.url ? { url: v.row.url } : svc === "qobuz" ? { service: "qobuz", title: v.row.title, artist: String(v.row.subtitle || "").replace(/\s*\(\d{4}\)\s*$/, "") } : null)
      : (svc === "qobuz" || svc === "tidal") ? { offset: v.album.offset } : null;
    if (!ref) return null;
    // as the service says (item 140: added here, not yet in Lyrion's library), else by kind
    let inLib = v.in_service != null ? !!v.in_service : v.kind !== "service";
    const b = document.createElement("button"); b.type = "button"; b.className = "version-add";
    // the sign is drawn (artist-disc.css), not typed: a font's ＋ and − sit off the circle's centre (item 118)
    const paint = () => { b.dataset.sign = inLib ? "minus" : "plus"; b.setAttribute("aria-label", (inLib ? "Remove from your " : "Add to your ") + FROM[svc] + " library"); };
    paint();
    b.addEventListener("click", async (e) => {
      e.stopPropagation(); b.disabled = true;
      try {
        const res = await fetch("/api/streaming/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...ref, add: !inLib }) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || "Couldn’t change that");
        inLib = !inLib; paint();
        toast((inLib ? "Added to" : "Removed from") + " your " + FROM[svc] + " library");
      } catch (err) { toast(/** @type {Error} */ (err).message, true); } finally { b.disabled = false; }
    });
    return b;
  }

  /** @param {any[]} versions */
  function draw(versions) {
    pane.textContent = "";
    const head = document.createElement("div"); head.className = "section-label album-versions-head"; head.textContent = "Versions"; pane.appendChild(head);
    if (versions.length <= 1) { const n = document.createElement("div"); n.className = "album-versions-none"; n.textContent = "Only this version, as far as your library and services know."; pane.appendChild(n); return; }
    for (const v of versions) {
      const a = v.kind === "service" ? v.row : v.album, key = a.image_key;
      const row = document.createElement("div"); row.className = "album-version-row" + (v.current ? " is-current" : ""); row.setAttribute("role", "button"); row.tabIndex = 0;
      const art = document.createElement("div"); art.className = "album-version-art";
      if (key) { const img = document.createElement("img"); img.loading = "lazy"; img.alt = ""; img.src = "/api/image/" + encodeURIComponent(key) + "?size=120"; art.appendChild(img); }
      const words = document.createElement("div"); words.className = "album-version-words";
      const t = document.createElement("div"); t.className = "album-version-title"; t.textContent = v.label;
      const s = document.createElement("div"); s.className = "album-version-sub"; s.textContent = [FROM[v.source] || v.source, a.year, a.quality].filter(Boolean).join(" · ") + (v.main ? " · Main" : "") + (v.current ? " · Viewing" : "");
      words.append(t, s); row.append(art, words);
      const c = control(v); if (c) row.appendChild(c);
      const open = () => { if (v.current) return; if (v.kind === "service") { if (w.__openAppAlbum) w.__openAppAlbum(v.row); } else w.__openAlbum(v.album, { filter: null }); };
      row.addEventListener("click", open); row.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
      pane.appendChild(row);
    }
  }

  async function read() {
    if (!cur || cur.read) return;
    cur.read = true;
    const mine = cur;
    pane.textContent = ""; const wait = document.createElement("div"); wait.className = "album-versions-none"; wait.textContent = "Looking for versions…"; pane.appendChild(wait);
    try {
      // a library album by its offset; a Qobuz or TIDAL album's page by its names (item 137), the one it shows Viewing
      const q = mine.ref ? { ...mine.ref, ...(mine.year ? { year: String(mine.year) } : {}), zone: zone() } : { offset: String(mine.offset), zone: zone() };
      const res = await fetch("/api/album/versions?" + new URLSearchParams(q), { cache: "no-store" });
      const j = await res.json().catch(() => ({}));
      if (cur !== mine) return;
      if (!res.ok) throw new Error(j.error || "HTTP " + res.status);
      draw(j.versions || []);
    } catch (e) { if (cur === mine) { mine.read = false; wait.textContent = "Couldn’t look for versions: " + /** @type {Error} */ (e).message; } }
  }
  w.__albumVersionsOpen = read;

  // ⋯ on a copy that isn't its album's main version: make it the one the Library shows (item 64; chained after
  // listen-later.js's rows, which load first)
  const before = w.__albumMenuExtras;
  w.__albumMenuExtras = (/** @type {any} */ album) => (before ? before(album) : []).concat(album && Number.isInteger(album.offset) && album.main === false ? [{
    label: "Make this the main version", onClick: async () => {
      try {
        const res = await fetch("/api/album/main", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ offset: album.offset }) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || "Couldn’t change that");
        album.main = true; if (cur) cur.read = false;
        toast("This is now the main version — the Library shows it");
      } catch (e) { toast(/** @type {Error} */ (e).message, true); }
    },
  }] : []);

  // three columns: under More, read as the album opens
  const wide = w.matchMedia ? w.matchMedia("(min-aspect-ratio: 9/10) and (min-width: 700px) and (min-height: 600px)") : null;
  const opening = w.__albumOpening;
  w.__albumOpening = (/** @type {any} */ album, /** @type {boolean} */ other) => {
    if (opening) opening(album, other);
    const lib = !other && album && Number.isInteger(album.offset) && !album.app && !album.token;
    const ref = !other && album && album.app && album.about_artist && w.__appAlbumRules ? w.__appAlbumRules.refOf(album.app) : null;
    cur = lib ? { offset: album.offset, read: false } : ref ? { ref, year: album.year || undefined, read: false } : null;
    pane.textContent = "";
    tab.classList.toggle("hidden", !cur);
    if (cur && wide && wide.matches) read();
  };
})();
