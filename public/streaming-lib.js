// @ts-check
/*
 * streaming-lib.js — a streaming album in its service's own library, on the album page (owner, 2026-11-30, bug-list
 * items 29-30; Mallard's AlbumScreen and AppAlbumPage do the same): asked of /api/streaming/library (lib/streaminglib.js,
 * which has LMS's own plugin do it) for the album the page shows — a library album from Qobuz or TIDAL, a TIDAL album
 * from Apps, a Qobuz catalogue album. While the service hasn't it, the heart's place is a ⊕ that adds it; once added the
 * app's own heart is back. ⋯ carries "Add to X library" / "Remove from X library". It rides on album-page.js's
 * __albumButtons (every album page builds its row through it), adding its own ⋯ item, hidden until the answer comes.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const fav = /** @type {HTMLElement|null} */ (document.getElementById("modal-fav-btn"));
  /** The album the ⊕ / item act for, what its service said, and its ⋯ item. @type {{ album: any, ref: any, name: string, on: boolean|null, item: any }|null} */
  let now = null;

  /** What names [album] to the server, or null for one of no service. @param {any} album */
  function refOf(album) {
    if (!album) return null;
    const title = album.title || "", artist = album.about_artist || album.subtitle || "";
    if (Number.isInteger(album.offset) && !album.app) return album.source === "qobuz" || album.source === "tidal" || album.source == null ? { offset: album.offset } : null;
    if (album.app && album.app.url) return { url: album.app.url, title, artist };
    if (album.app && album.app.service) return { service: album.app.service, title, artist };   // Qobuz through Apps: no url
    if (album.source === "qobuz" && album.token) return { token: album.token, title, artist };
    return null;
  }

  /** The heart's place: ⊕ while the service hasn't it (its own words in the title). */
  function paint() {
    if (!fav) return;
    const plus = !!(now && now.on === false);
    fav.classList.toggle("svc-add", plus);
    if (plus && now) { fav.title = "Add to " + now.name + " library"; fav.setAttribute("aria-label", fav.title); }
    else if (w.__paintModalFav) w.__paintModalFav();
  }

  /** @param {any} item the ⋯ item @param {any} album */
  async function ask(item, album) {
    const ref = refOf(album);
    now = null; paint();
    if (!ref) return;
    try {
      const r = await fetch("/api/streaming/library?" + new URLSearchParams(ref), { cache: "no-store" });
      const j = await r.json();
      if (album !== w.__currentAlbum || !r.ok || !j.can_change || j.in_library == null) return;
      now = { album, ref, name: j.name, on: !!j.in_library, item };
      item.label = (now.on ? "Remove from " : "Add to ") + now.name + " library"; item.hidden = false;
      paint();
    } catch (e) { /* the server away: no control */ }
  }

  /** @param {boolean} add */
  async function change(add) {
    const n = now;
    if (!n) return;
    try {
      const r = await fetch("/api/streaming/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...n.ref, add }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      if (now !== n) return;
      n.on = !!j.in_library;
      n.item.label = (n.on ? "Remove from " : "Add to ") + n.name + " library";
      paint();
      if (w.__showToast) w.__showToast(n.on ? "Added to your " + n.name + " library" : "Removed from your " + n.name + " library");
    } catch (e) { if (w.__showToast) w.__showToast(/** @type {Error} */ (e).message, "error"); }
  }

  const build = w.__albumButtons;
  if (typeof build === "function") {
    w.__albumButtons = (/** @type {any} */ main, /** @type {any[]} */ items) => {
      /** @type {any} */ const item = { label: "", hidden: true, onClick: () => change(!(now && now.on)) };
      const frag = build(main, (items || []).concat([item]));
      ask(item, w.__currentAlbum);
      return frag;
    };
  }
  // the ⊕: the service's Add, ahead of the app's own heart (app.js), which it stands in for until added
  if (fav) fav.addEventListener("click", (e) => {
    if (!fav.classList.contains("svc-add")) return;
    e.stopImmediatePropagation(); e.preventDefault();
    change(true);
  }, true);
})();
