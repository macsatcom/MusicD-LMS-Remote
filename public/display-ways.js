// @ts-check
/*
 * display-ways.js — the wall display's ways out (owner, 6 Dec, item 249: "top left corner put a button like those on
 * the shelf to go back to the Shelf. Top right corner add Remote. Same style as the shelfs").
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 * Two corner pills, shown with the controls bar (a tap; display-controls.js's body.show-ui): Shelf at the top left,
 * offered only while the Shelf is switched on, and Remote at the top right. The wall display and the Shelf REPLACE
 * each other (shelf-ways.js), so flipping between them never grows the history, and only a zone that was GIVEN goes
 * along — chosen in the zone chooser or in the address. Remote loads the remote: "/" from the server, Lyrion's
 * /mallard/ when the plugin serves this page (its <meta name="mallard-home"> says so).
 * Where the controls bar would run under a pill (a phone, or many chips) it drops below them (body.controls-low).
 */
(() => {
  "use strict";
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const toShelf = $("to-shelf"), toRemote = $("to-remote"), bar = $("controls");
  const HOME = /** @type {HTMLMetaElement|null} */ (document.querySelector('meta[name="mallard-home"]'))?.content || "/";
  const wall = () => /** @type {any} */ (window).__wall;

  /** The Shelf's address, with the zone if one was given. */
  function shelfUrl() {
    const z = wall() && wall().pinned();
    return "/shelf" + (z ? "?zone=" + encodeURIComponent(z) : "");
  }
  toShelf.addEventListener("click", (e) => { e.stopPropagation(); location.replace(shelfUrl()); });
  toRemote.addEventListener("click", (e) => { e.stopPropagation(); location.assign(HOME); });

  // Offered only while the Shelf is switched on in Settings: off, /shelf is only a page saying so.
  async function lookShelf() {
    try {
      const r = await fetch("/api/settings/shelf", { cache: "no-store" });
      if (r.ok) toShelf.classList.toggle("hidden", !(await r.json()).enabled);
    } catch (e) { /* a blip: as it was */ }
    place();
  }

  // The bar sits between the pills while it fits; else below them.
  function place() {
    document.body.classList.remove("controls-low");
    const b = bar.getBoundingClientRect();
    const under = [toShelf, toRemote].some((p) => {
      if (p.classList.contains("hidden")) return false;
      const c = p.getBoundingClientRect();
      return c.width > 0 && b.left < c.right + 8 && b.right > c.left - 8;
    });
    document.body.classList.toggle("controls-low", under);
  }
  window.addEventListener("resize", place);
  if (typeof ResizeObserver === "function") new ResizeObserver(place).observe(bar);

  /** @type {any} */ (window).WallWays = { shelfUrl, place };
  lookShelf();
  setInterval(lookShelf, 60000);
})();
