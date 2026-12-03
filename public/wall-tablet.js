// @ts-check
// wall-tablet.js — the Random albums wall on a tablet (owner, 3 Dec, bug-list item 133): sideways seven columns by four
// rows; upright five columns at the SAME cover size, five rows when the fifth row's names stay on screen, else four. One
// cover size both ways round: the smaller of a seventh of the long side and a fifth of the short one, so the covers keep
// their size as the tablet turns and are never squeezed to fit rows. A tablet is a touch screen that isn't a phone
// (app.js decides the phone first); a desktop with a mouse keeps its 9 × 5. app.js asks it from applyWallGridSizing,
// computeAlbumCount, the resize watch and loadRandom; Mallard's core WallPrefs.randomLayout holds the same rule.
(function () {
  "use strict";
  const COL_GAP = 14, ROW_GAP = 16;   // .album-grid.tablet-fit's gaps
  const TEXT = 56;                    // under a tile: its margin, two lines of title and the artist line
  const PAD = 28;                     // <main>'s sides on a narrow screen (the room's fallback)
  const SIDES = 44;                   // <main>'s sides at their widest (22 each from 1200 px): one size whichever way round

  /** Whether this screen's wall is a tablet's: a touch screen first (app.js has already ruled a phone out). */
  function is() {
    return typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  }

  /** The width and height the wall has: <main>'s width inside its padding, and from the grid's top to the player. */
  function room(/** @type {HTMLElement | null} */ grid) {
    const main = document.querySelector("main");
    let w = window.innerWidth - PAD, h = window.innerHeight - 204;
    if (main && main.clientHeight > 0) {
      const cs = window.getComputedStyle(main), box = main.getBoundingClientRect();
      w = main.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      const foot = box.bottom - (parseFloat(cs.paddingBottom) || 0);
      const top = grid ? grid.getBoundingClientRect().top + main.scrollTop : 0;   // the grid's own top, below any heading
      h = foot - (top > box.top ? top : box.top + (parseFloat(cs.paddingTop) || 0));
    }
    return { w, h };
  }

  /** This screen's wall: { cols, rows, art } — art the cover's side in CSS pixels. */
  function layout(/** @type {HTMLElement | null} */ grid) {
    const r = room(grid);
    const sideways = window.innerWidth > window.innerHeight;
    const s = window.screen || /** @type {any} */ ({});
    const a = s.width || window.innerWidth, b = s.height || window.innerHeight;
    const long = Math.max(a, b, window.innerWidth, window.innerHeight), short = Math.min(a, b);
    const cols = sideways ? 7 : 5;
    const art = Math.max(1, Math.floor(Math.min((long - SIDES - 6 * COL_GAP) / 7, (short - SIDES - 4 * COL_GAP) / 5,
      (r.w - (cols - 1) * COL_GAP) / cols)));
    const rows = sideways ? 4 : (5 * (art + TEXT) + 4 * ROW_GAP <= r.h ? 5 : 4);
    return { cols, rows, art };
  }

  /** How many albums the wall asks for: its columns times its rows. */
  function count() {
    const l = layout(document.getElementById("album-grid"));
    return l.cols * l.rows;
  }

  /** Fit [grid] as a tablet's wall (or take the fit off where this isn't one). */
  function fit(/** @type {HTMLElement} */ grid) {
    if (!is()) { grid.classList.remove("tablet-fit"); return; }
    const l = layout(grid);
    grid.style.setProperty("--tablet-art", l.art + "px");
    grid.style.setProperty("--tablet-cols", String(l.cols));
    grid.classList.add("tablet-fit");
  }

  /** @type {any} */ (window).__tabletWall = { is, fit, count, layout };
})();
