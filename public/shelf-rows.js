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
 * an opened fold or a flip phone's outer screen), and on the web page a tablet upright too (ShelfRows.page, item 256),
 * <html> is marked shelf-rows: the 3D stage steps aside and #rows lists
 * the shelf in its order, each album a spine lying down, drawn only where it is on screen. A tap opens the album view as
 * a tap on the case in front does (the shelf goes to it, turned over: shelf.js's render opens it). The album in front is
 * marked, and while the shelf spins (the bar's Spin) the list follows it, the album in front in the middle, until it
 * lands. On the right: the genre over "quality • year" (owner, 6 Dec). The rules are Mallard's core ShelfRows
 * (lib/shelfrows.test.js runs these on ShelfRowsTest's tables); the hub is shelf.js's.
 */
(() => {
  "use strict";
  const PHONE = 600;
  /** A normal phone held upright. @param {number} w @param {number} h */
  const on = (w, h) => w >= 1 && w < PHONE && h * 2 >= w * 3;
  const mod = (/** @type {number} */ a, /** @type {number} */ n) => ((a % n) + n) % n;
  /** The album in front of a shelf of n at place p. @param {number} p @param {number} n */
  const front = (p, n) => (n <= 0 ? 0 : mod(Math.round(p), n));
  /** The first row to show so that row f is in the middle of `shown` rows of n. @param {number} f @param {number} n @param {number} shown */
  const topFor = (f, n, shown) => Math.max(0, Math.min(f - Math.floor(shown / 2), n - shown));
  /**
   * The web page's rule (owner, 6 Dec, item 256: "apply to the webpage portrait versions for tablets"): a phone upright
   * as Mallard's [on], and a tablet upright too — 600 wide or more and a quarter again as tall as wide, so an opened fold
   * (nearly square) and anything on its side keep the shelf. Mallard's tablets keep the shelf.
   * @param {number} w @param {number} h
   */
  const page = (w, h) => on(w, h) || (w >= PHONE && h * 4 >= w * 5);
  /** @type {any} */ (window).ShelfRows = { on, page, front, topFor, PHONE };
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
  let marked = -1;            // the row marked as the album in front
  let active = false;
  const hub = () => /** @type {any} */ (window).__shelfHub;

  /** @param {HTMLElement} el @param {any} a @param {number} i */
  function fill(el, a, i) {
    const h = hub(), esc = h.esc;
    const title = a.v ? a.v[0] : a.t, genre = h.pick.genreOf(a) || "";
    el.dataset.i = String(i);
    el.setAttribute("aria-label", `${title} by ${a.a}`);
    el.innerHTML =
      `<span class="row-cover">${a.k ? `<img src="${esc(h.imageUrl(a.k, 120))}" alt="" loading="lazy" decoding="async">` : ""}</span>` +
      `<span class="row-names"><span class="row-artist">${esc(a.a || "")}</span><span class="row-album">${esc(title || "")}</span></span>` +
      `<span class="row-right"><span class="row-genre">${esc(genre)}</span><span class="row-facts">` +
      (a.fm ? `<span class="row-quality">${esc(a.fm)}</span>` : "") + (a.fm && a.y ? `<span class="row-dot"> • </span>` : "") +
      (a.y ? `<span class="row-year">${esc(String(a.y))}</span>` : "") + `</span></span>`;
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
    mark(front(h.p, n));
    for (let i = from; i < to; i++) {
      if (shown.has(i)) continue;
      const el = pool.pop() || Object.assign(document.createElement("button"), { type: "button", className: "row" });
      fill(el, list[i], i);
      el.classList.toggle("is-front", i === marked);
      el.style.transform = `translateY(${i * ROW}px)`;
      rowsEl.appendChild(el);
      shown.set(i, el);
    }
  }

  /** Mark row f as the album in front. @param {number} f */
  function mark(f) {
    if (f === marked) return;
    shown.get(marked)?.classList.remove("is-front");
    marked = f;
    shown.get(marked)?.classList.add("is-front");
  }

  // While the shelf spins, the list follows it frame by frame: the album in front in the middle, until it lands.
  let following = 0;
  function follow() {
    following = 0;
    const h = hub();
    if (!active || !h || !h.N) return;
    const rows = Math.max(1, Math.floor(rowsEl.clientHeight / ROW));
    const t = topFor(front(h.p, h.N), h.N, rows);
    // between albums the list glides by the part of the turn made, except held at either end of the list
    const glide = t > 0 && t < h.N - rows ? (h.p - Math.round(h.p)) * ROW : 0;
    rowsEl.scrollTop = Math.max(0, t * ROW + glide);
    draw();
    if (h.mode === "spin") following = requestAnimationFrame(follow);
  }
  const startFollow = () => { if (!following) following = requestAnimationFrame(follow); };
  document.getElementById("spin-btn")?.addEventListener("click", () => setTimeout(startFollow, 0));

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

  // Rows while the screen is an upright phone or tablet; the shelf as it was otherwise. Entering, the album in front is at the top.
  function look() {
    const now = page(window.innerWidth, window.innerHeight);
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
  // A spin started another way (a key) is followed too, and the album in front kept marked.
  setInterval(() => {
    const h = hub();
    if (!active || !h) return;
    if (h.mode === "spin") startFollow();
    else if (h.list !== drawnList || front(h.p, h.N) !== marked) draw();
  }, 300);
  look();
})();
