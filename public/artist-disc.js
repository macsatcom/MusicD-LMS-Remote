// @ts-check
/*
 * artist-disc.js — an artist's page lists every album of theirs (owner, bug-list item 32; Mandarin's artist-discography):
 * after the library's, the ones the library hasn't, from each streaming service Lyrion has (lib/discography.js: Qobuz
 * first, then TIDAL…), one edition each, newest first, under "More on Qobuz and TIDAL". Each tile wears its service's
 * mark (source-badge.js) and a ＋ that puts it in that service's library (item 30's /api/streaming/library); a tap opens
 * its album page (app-album.js). Asked once the library's are drawn, so the page never waits on a service; nothing is
 * added once another screen has the grid. Mallard's ArtistTabs serviceShelf does the same.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const zone = () => { const z = /** @type {HTMLSelectElement|null} */ (document.getElementById("zone-select")); return (z && z.value) || ""; };
  const NAMES = /** @type {Record<string, string>} */ ({ qobuz: "Qobuz", tidal: "TIDAL", deezer: "Deezer", spotty: "Spotify" });
  const toast = (/** @type {string} */ m, /** @type {string} */ [k] = "") => { if (w.__showToast) w.__showToast(m, k || undefined); };

  /** What item 30's route needs to name [r] on its service: TIDAL's by its url, Qobuz's by its names. @param {any} r */
  const refOf = (r) => (r.url ? { url: r.url } : r.service === "qobuz" ? { service: "qobuz", title: r.title, artist: String(r.subtitle || "").replace(/\s*\(\d{4}\)\s*$/, "") } : null);

  /** ＋ on a tile: into its service's library, then ✓. @param {any} r @param {HTMLElement} tile */
  function plus(r, tile) {
    const ref = refOf(r);
    if (!ref) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "disc-add"; b.textContent = "＋";
    b.setAttribute("aria-label", "Add to your " + (NAMES[r.service] || r.service) + " library");
    b.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (b.classList.contains("is-done")) return;
      b.disabled = true;
      try {
        const res = await fetch("/api/streaming/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...ref, add: true }) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok || j.in_library === false) throw new Error(j.error || "Couldn’t add that album");
        b.textContent = "✓"; b.classList.add("is-done");
        toast("Added to your " + (NAMES[r.service] || r.service) + " library");
      } catch (err) { toast(/** @type {Error} */ (err).message, ["error"]); }
      finally { b.disabled = false; }
    });
    (tile.querySelector(".album-art-wrap") || tile).appendChild(b);
  }

  /** After the library's albums in [grid]: [artist]'s on the services. @param {string} artist @param {HTMLElement} grid */
  w.__artistDiscography = async (artist, grid) => {
    const here = document.createElement("div"); here.className = "artist-disc-anchor"; grid.appendChild(here);   // still this page while it's in the grid
    try {
      const res = await fetch("/api/artist-discography?" + new URLSearchParams({ artist, zone: zone() }), { cache: "no-store" });
      const j = res.ok ? await res.json() : null;
      if (!here.isConnected || !j || !(j.albums || []).length) return;
      const hdr = document.createElement("div"); hdr.className = "artist-section-header artist-disc"; hdr.textContent = j.heading;
      const frag = document.createDocumentFragment(); frag.appendChild(hdr);
      for (const r of j.albums) {
        const t = w.__buildAlbumTile({ title: r.title, subtitle: r.year ? String(r.year) : (r.subtitle || ""), year: null, image_key: r.image_key || null, source: r.service },
          () => (w.__openAppAlbum ? w.__openAppAlbum(r) : null));
        plus(r, t);
        frag.appendChild(t);
      }
      here.replaceWith(frag);
      const empty = grid.querySelector(".artist-view-empty"); if (empty) empty.remove();   // an artist the library hasn't (item 105): their services' albums say it
    } catch (e) { /* the services away: the library's stand alone */ }
  };
})();
