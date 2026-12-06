// @ts-check
/*
 * shelf-rows.js — the Shelf as rows on a phone held upright (bug-list item 250, the owner: "on a phone in portrait I
 * want the shelf albums to be horizontal so you swipe up and down … on the far left will be a small album cover, then
 * two lines of text for artist (top) and album name (bottom) on the far right the quality (top) and date (bottom). Off
 * centred to the right would be the genre … No big album cover … Tapping one opens to the main album view").
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 * On a normal phone upright (ShelfRows.on: narrower than 600 and half again as tall as wide; not a phone on its side,
 * an opened fold or a flip phone's outer screen) <html> is marked shelf-rows: the 3D stage steps aside and #rows lists
 * the shelf in its order, each album a spine lying down, drawn only where it is on screen. A tap opens the album view as
 * a tap on the case in front does (the shelf goes to it, turned over: shelf.js's render opens it). The rules are
 * Mallard's core ShelfRows (lib/shelfrows.test.js runs these on ShelfRowsTest's table); the hub is shelf.js's.
 */
(() => {
  "use strict";
  const PHONE = 600;
  /** A normal phone held upright. @param {number} w @param {number} h */
  const on = (w, h) => w >= 1 && w < PHONE && h * 2 >= w * 3;
  /** The genre on two lines: its first word over the rest. @param {string} genre */
  function genreLines(genre) {
    const g = String(genre || "").trim();
    if (!g) return [];
    const i = g.search(/\s/);
    return i < 0 ? [g] : [g.slice(0, i), g.slice(i).trim()];
  }
  /** @type {any} */ (window).ShelfRows = { on, genreLines, PHONE };
  if (typeof document === "undefined" || !document.getElementById("rows")) return;

  const ROW = 68;            // px a row takes, its gap included
  const root = document.documentElement, rowsEl = /** @type {HTMLElement} */ (document.getElementById("rows"));
  const spacer = document.createElement("div");
  spacer.className = "rows-spacer";
  rowsEl.appendChild(spacer);
  /** @type {Map<number, HTMLElement>} */
  const shown = new Map();
  /** @type {HTMLElement[]} */
  const pool = [];
  /** @type {any[]|null} */
  let drawnList = null;
  let active = false;
  const hub = () => /** @type {any} */ (window).__shelfHub;

  /** @param {HTMLElement} el @param {any} a @param {number} i */
  function fill(el, a, i) {
    const h = hub(), esc = h.esc;
    const title = a.v ? a.v[0] : a.t, genre = genreLines(h.pick.genreOf(a));
    el.dataset.i = String(i);
    el.setAttribute("aria-label", `${title} by ${a.a}`);
    el.innerHTML =
      `<span class="row-cover">${a.k ? `<img src="${esc(h.imageUrl(a.k, 120))}" alt="" loading="lazy" decoding="async">` : ""}</span>` +
      `<span class="row-names"><span class="row-artist">${esc(a.a || "")}</span><span class="row-album">${esc(title || "")}</span></span>` +
      `<span class="row-genre">${genre.map((l) => `<span>${esc(l)}</span>`).join("")}</span>` +
      `<span class="row-facts"><span class="row-quality">${esc(a.fm || "")}</span><span class="row-year">${a.y ? esc(String(a.y)) : ""}</span></span>`;
  }

  // Only the rows on screen (and a few either side) are drawn; the rest is the spacer's height.
  function draw() {
    const h = hub();
    if (!active || !h) return;
    const list = h.list || [], n = list.length;
    if (list !== drawnList) {
      for (const [, el] of shown) { el.remove(); pool.push(el); }
      shown.clear();
      drawnList = list;
      spacer.style.height = n * ROW + "px";
    }
    const from = Math.max(0, Math.floor(rowsEl.scrollTop / ROW) - 6);
    const to = Math.min(n, Math.ceil((rowsEl.scrollTop + rowsEl.clientHeight) / ROW) + 6);
    for (const [i, el] of shown) if (i < from || i >= to) { el.remove(); pool.push(el); shown.delete(i); }
    for (let i = from; i < to; i++) {
      if (shown.has(i)) continue;
      const el = pool.pop() || Object.assign(document.createElement("button"), { type: "button", className: "row" });
      fill(el, list[i], i);
      el.style.transform = `translateY(${i * ROW}px)`;
      rowsEl.appendChild(el);
      shown.set(i, el);
    }
  }

  // A tap: the album view, as a tap on the case in front opens it — the shelf at that album, turned over.
  rowsEl.addEventListener("click", (e) => {
    const row = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest(".row"));
    const h = hub();
    if (!row || !h || !h.N) return;
    const i = Number(row.dataset.i), n = h.N;
    const v = h.wrap() ? i + n * Math.round((h.p - i) / n) : i;   // the nearest place that album is at
    if (h.mode === "spin") h.stopSpin();
    h.flippedV = v;
    h.p = v; h.target = v; h.vp = 0;
    h.kick();
  });

  // Rows while the screen is an upright phone; the shelf as it was otherwise. Entering, the album in front is at the top.
  function look() {
    const now = on(window.innerWidth, window.innerHeight);
    if (now === active) return;
    active = now;
    root.classList.toggle("shelf-rows", now);
    const h = hub();
    if (now && h && h.N) {
      drawnList = null;
      const i = ((Math.round(h.p) % h.N) + h.N) % h.N;
      rowsEl.scrollTop = i * ROW;
    }
    if (!now && h) h.layout();
    draw();
  }
  rowsEl.addEventListener("scroll", draw, { passive: true });
  window.addEventListener("resize", look);
  // The list is rebuilt whenever an order or a choice changes (shelf.js refresh): drawn again when it is a new one.
  setInterval(() => { const h = hub(); if (active && h && h.list !== drawnList) draw(); }, 300);
  look();
})();
