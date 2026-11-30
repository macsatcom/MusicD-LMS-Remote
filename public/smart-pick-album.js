// @ts-check
/*
 * smart-pick-album.js — a Smart Pick opens its album page (owner, bug-list item 29: a pick played rather than added had
 * no way to add it). One the library has opens the library's own page, as before; any other is found again in the
 * catalogue (/api/smart-picks/album, lib/smartpickalbum.js) and opens as the Qobuz browser opens an album — the
 * qobuz-mode page, with its tracks, About and ⊕ "Add to Qobuz library". Mallard's PicksScreen and Home do the same.
 * Home's pick tiles call window.__openSmartPick; on the Smart Picks screen the card's cover and words open it (the
 * buttons under them keep their own jobs).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const toast = (/** @type {string} */ m, /** @type {string} */ k) => { if (w.__showToast) w.__showToast(m, k); };

  /** @param {any} pick */
  async function openSmartPick(pick) {
    if (pick.offset !== null && pick.offset !== undefined) {
      return w.__openAlbum({ offset: pick.offset, title: pick.library_title || pick.album || "", subtitle: pick.library_subtitle || pick.artist || "",
        image_key: pick.image_key || null }, { filter: null });
    }
    try {
      const r = await fetch("/api/smart-picks/album?" + new URLSearchParams({ artist: pick.artist || "", album: pick.album || "" }), { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.album) throw new Error(j.error || "Couldn’t open that album");
      const a = j.album;
      w.__openAlbum(a.album || a, a.album ? { source: "qobuz", filter: null } : { source: "qobuz" });   // the library's own page when it has it
    } catch (e) { toast(/** @type {Error} */ (e).message, "error"); }
  }
  w.__openSmartPick = openSmartPick;

  /**
   * Now playing's album tapped when the library hasn't it (app.js): streamed from Qobuz, it opens its catalogue page the
   * way a pick does (bug-list item 29). True when it did. @param {string} zone @param {string} album @param {string} artist
   */
  w.__nowServiceAlbum = async (zone, album, artist) => {
    try {
      const r = await fetch("/api/album/now-playing?zone=" + encodeURIComponent(zone || ""), { cache: "no-store" });
      const j = r.ok ? await r.json() : null;
      if (!j || !j.album || j.album.service !== "qobuz") return false;
      await openSmartPick({ artist: j.album.subtitle || artist, album: j.album.title || album });
      return true;
    } catch (e) { return false; }
  };

  // The Smart Picks screen's cards: the cover and the words open the album.
  const card = w.__smartPickCard;
  if (card) w.__smartPickCard = (/** @type {any} */ pick, /** @type {boolean} */ full) => {
    const el = card(pick, full);
    if (full) for (const part of el.querySelectorAll(".pick-art, .pick-artist, .pick-album")) {
      part.classList.add("pick-opens");
      part.addEventListener("click", () => openSmartPick(pick));
    }
    return el;
  };
})();
