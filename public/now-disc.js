// @ts-check
/*
 * now-disc.js — the disc on the track playing (owner, 4 Dec, item 196: "an animated indicator that indicates which
 * track is playing on an album … Ensure this indicator is enabled for all screen types, all album view types … Add the
 * same indicator to the queue screens … Between the track number and track name"), as Mallard's (AlbumTracks.kt,
 * QueueParts.kt, NowDisc.kt): 14 px, brass, turning while the room plays, still while it is paused.
 *  - an album page (the library's, a service's, a plugin's, works and movements; every screen's layout): the row of the
 *    album playing whose name is the track playing's (the first of that name), found by names as Mallard finds it;
 *  - the Queue: its playing row, the number moved left to make room (queue-edit.css .q-num.has-now).
 * app.js's poll hands each answer to window.__zoneNow(zone); a list drawn again is seen by a MutationObserver.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor" fill-opacity=".16"/>' +
    '<circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
    '<circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-opacity=".5"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>' +
    '<path d="M12 2.5v3.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  /** What plays: its track's and album's names, and whether it plays. @type {{ title: string, album: string } | null} */
  let now = null;
  const same = (/** @type {any} */ a, /** @type {any} */ b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

  /** The place of the row playing among [titles] when [album] is the album playing [np] is from, or -1: by names, the first of
   * that name (core NowTrack, lib/nowdisc.test.js). @param {any[]} titles @param {any} np @param {any} album */
  function nowRow(titles, np, album) {
    if (!np || !String(np.title || "").trim() || !same(album, np.album)) return -1;
    return titles.findIndex((t) => same(t, np.title));
  }
  w.__nowRow = nowRow;

  /** A disc, made once per row. */
  function disc() { const d = document.createElement("span"); d.className = "t-now"; d.innerHTML = SVG; return d; }

  /** The album page open: its rows, the disc on the one playing (none when the album isn't the one playing). */
  function paintAlbum() {
    const list = document.getElementById("modal-tracks");
    if (!list) return;
    const modal = document.getElementById("album-modal");
    const title = document.getElementById("modal-title");
    const open = modal && !modal.classList.contains("hidden") && !modal.classList.contains("np-mode");
    const rows = /** @type {HTMLElement[]} */ ([...list.querySelectorAll("li.t-row:not(.t-work)")]);
    const at = open && title ? rows[nowRow(rows.map((li) => li.dataset.name || li.querySelector(".t-title")?.textContent), now, title.textContent)] : undefined;
    for (const li of rows) {
      const d = /** @type {HTMLElement|null} */ (li.querySelector(":scope > .t-now"));
      if (li !== at) { if (d) { d.remove(); li.classList.remove("has-now"); } continue; }
      li.classList.add("has-now");
      const el = d || li.insertBefore(disc(), li.firstChild);
      // where Mallard's sits: about the end of the number's box, on the name's first line (the row can open or indent)
      const tx = /** @type {HTMLElement|null} */ (li.querySelector(".t-text"));
      if (!tx) continue;
      const line = parseFloat(getComputedStyle(/** @type {Element} */ (tx.querySelector(".t-title") || tx)).lineHeight) || 19;
      el.style.left = (tx.offsetLeft - 21) + "px";   // centred 14 before the name, as Mallard's on a one-figure number
      el.style.top = (tx.offsetTop + (line - 14) / 2) + "px";
    }
  }

  /** The Queue: its playing row wears the disc between its number and its name. */
  function paintQueue() {
    const list = document.getElementById("queue-list");
    if (!list) return;
    const li = list.querySelector("li.is-now");
    if (!li || li.querySelector(".t-now")) return;
    let num = li.querySelector(".q-num");
    if (!num) {   // no number on its album: the box for the disc alone
      num = document.createElement("span"); num.className = "q-num";
      li.insertBefore(num, li.querySelector(".q-text"));
    }
    num.classList.add("has-now");
    num.appendChild(disc());
  }

  function paint() { paintAlbum(); paintQueue(); }

  /** Each answer of app.js's poll. @param {any} zone */
  w.__zoneNow = (zone) => {
    const np = zone && zone.now_playing;
    now = np && np.line1 ? { title: np.line1, album: np.line3 || "" } : null;
    document.documentElement.classList.toggle("zone-playing", !!(zone && (zone.state === "playing" || zone.state === "loading")));
    paint();
  };

  // a list drawn again (an album opened, the queue read): painted at once, not at the next poll
  let due = false;
  const soon = () => { if (due) return; due = true; queueMicrotask(() => { due = false; paint(); }); };
  const watch = () => {
    for (const id of ["modal-tracks", "queue-list", "modal-title"]) {
      const el = document.getElementById(id);
      if (el) new MutationObserver(soon).observe(el, { childList: true, characterData: id === "modal-title", subtree: id === "modal-title" });
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();
})();
