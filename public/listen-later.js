// @ts-check
/*
 * listen-later.js — "Add to Listen Later" / "Add to Wish List" in the album page's menu, when LMS has SimonArnold002's
 * Listen Later plugin (owner request: its user functions natively, as Mallard's album page offers them). The server
 * (lib/listenlater.js) says whether the plugin is there and sends its `listenlater add`; app.js asks
 * window.__albumMenuExtras(album) for the rows when it builds the album's menu.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  let installed = false;
  async function ask() {
    try { const r = await fetch("/api/listenlater", { cache: "no-store" }); installed = r.ok && !!(await r.json()).installed; }
    catch (e) { installed = false; }
  }
  /** @param {number} offset @param {"later"|"wishlist"} list */
  const add = (offset, list) => post("/api/listenlater/add", { offset, list });
  /** [body] sent to [path]; what came of it said. @param {string} path @param {any} body */
  async function post(path, body) {
    try {
      const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (w.__showToast) w.__showToast(r.ok ? j.said : (j.error || "Listen Later couldn't save it"), r.ok ? undefined : "error");
    } catch (e) { if (w.__showToast) w.__showToast("Couldn't reach the server", "error"); }
  }
  /** The menu's rows for [album] (it needs a library offset), none while the plugin isn't there. @param {any} album */
  w.__albumMenuExtras = (album) => (!installed || !album || !Number.isInteger(album.offset) ? [] : [
    { label: "Add to Listen Later", onClick: () => add(album.offset, "later") },
    { label: "Add to Wish List", onClick: () => add(album.offset, "wishlist") },
  ]);
  w.__listenLaterInstalled = () => installed;   // Smart Picks' cards (smart-pick-album.js)
  /**
   * The same two rows for an album an app's row names that the library hasn't (owner, 2 Dec, item 100: a search's album,
   * a plugin's album page; Mallard's rememberAppLater): saved by its names, service and url (POST /api/listenlater/add-album).
   * Each row carries both menus' shapes (onClick: the album page's, act: apps-browser.js's). @param {any} r @returns {any[]}
   */
  w.__laterForApp = (r) => {
    const artist = r && !r.album && !(r.covers && r.covers.length > 1) ? String(r.subtitle || "").split(" \u00b7 ")[0].trim() : "";
    if (!installed || !artist || !r.title) return [];
    const save = (/** @type {string} */ list) => post("/api/listenlater/add-album", { artist, album: r.title, service: r.service || null, url: r.url || null, year: r.year || null,
      image_key: r.image_key || null, image_path: r.image_path || null, list });   // its picture: the plugin's rows wear it (item 110)
    return [["Add to Listen Later", "later"], ["Add to Wish List", "wishlist"]].map(([label, list]) => ({ label, onClick: () => save(list), act: () => save(list) }));
  };
  ask();
  // a plugin installed or removed while the page is open: asked again when the page comes back into view
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ask(); });
})();
