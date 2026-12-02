// @ts-check
/*
 * album-discs.js — an album's DISCS (owner, 2 Dec, bug-list item 91: "like versions, multi disc albums need a disc tab to
 * show each disc. Disc 1, Disc 2 etc."): a tab after Tracks, shown only when the album's tracks span two discs or more;
 * in it a row of pills, Disc 1, Disc 2…, and the chosen disc's tracks — the Tracks list's own rows (play, the row's
 * actions and selecting all as there), the others hidden, so each disc is numbered from 1. A track whose disc isn't
 * said is on the one before it (or disc 1); a merged set's disc is its part's place (lib/libraryview.js albumDetail).
 * Mallard's core AlbumDiscs.kt holds the same rules (lib/albumdiscs.test.js and AlbumDiscsTest run one table).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = typeof window !== "undefined" ? window : {};

  /** Each track's disc ([discs] as the server sends them, 0/absent where not said). @param {any[]} discs @returns {number[]} */
  function of(discs) {
    let last = 1;
    return (discs || []).map((d, i) => { const n = Number(d); last = n >= 1 ? n : i === 0 ? 1 : last; return last; });
  }
  /** The album's discs in the order they come, when there are two or more; else none. @param {any[]} discs @returns {number[]} */
  function list(discs) { const all = [...new Set(of(discs))]; return all.length > 1 ? all : []; }
  /** The places of disc [d]'s tracks. @param {any[]} discs @param {number} d @returns {number[]} */
  function tracks(discs, d) { return of(discs).flatMap((n, i) => (n === d ? [i] : [])); }
  w.AlbumDiscs = { of, list, tracks };
  if (typeof document === "undefined") return;

  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const modal = $("album-modal"), tabsRow = $("album-tabs"), rows = $("modal-tracks");
  if (!modal || !tabsRow || !rows) return;

  const tab = document.createElement("button");
  tab.type = "button"; tab.className = "album-tab hidden"; tab.dataset.atab = "discs"; tab.setAttribute("role", "tab"); tab.textContent = "Discs";
  const first = tabsRow.querySelector('.album-tab[data-atab="tracks"]');
  if (first) first.after(tab); else tabsRow.appendChild(tab);
  const pills = document.createElement("div"); pills.id = "album-discs"; pills.className = "album-discs"; pills.setAttribute("role", "tablist");
  rows.before(pills);

  /** @type {{ discs: number[], list: number[], shown: number }|null} */ let cur = null;
  let lib = false;

  /** The chosen disc's rows shown, the others hidden (only while the Discs tab is open). */
  function apply() {
    const on = !!cur && modal.classList.contains("album-tab-discs");
    rows.querySelectorAll("li.t-row").forEach((li) => {
      const i = Number(/** @type {HTMLElement} */ (li).dataset.trackIdx);
      li.classList.toggle("disc-off", on && !!cur && Number.isInteger(i) && cur.discs[i] !== cur.shown);
    });
    pills.querySelectorAll("button").forEach((b) => {
      const sel = !!cur && Number(/** @type {HTMLElement} */ (b).dataset.disc) === cur.shown;
      b.classList.toggle("is-on", sel); b.setAttribute("aria-selected", String(sel));
    });
  }

  function draw() {
    pills.textContent = "";
    if (!cur) return;
    for (const d of cur.list) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "album-disc"; b.dataset.disc = String(d); b.setAttribute("role", "tab"); b.textContent = "Disc " + d;
      b.addEventListener("click", () => { if (cur) { cur.shown = d; apply(); } });
      pills.appendChild(b);
    }
  }

  // a tab chosen (album-page.js setTab has marked it): the Discs tab's class on the page, the rows to suit
  tabsRow.addEventListener("click", (e) => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest(".album-tab"));
    if (!b || !b.dataset.atab) return;
    modal.classList.toggle("album-tab-discs", b.dataset.atab === "discs");
    apply();
  });

  const opening = w.__albumOpening;
  w.__albumOpening = (/** @type {any} */ album, /** @type {boolean} */ other) => {
    if (opening) opening(album, other);
    lib = !other && album && Number.isInteger(album.offset) && !album.app && !album.token;
    cur = null;
    modal.classList.remove("album-tab-discs");
    tab.classList.add("hidden");
    draw();
  };

  const shown = w.__albumShown;
  w.__albumShown = (/** @type {any} */ j) => {
    if (shown) shown(j);
    const all = of(((j && j.tracks) || []).map((/** @type {any} */ t) => t.disc));
    const l = lib ? list(all) : [];
    const keep = cur && l.includes(cur.shown) ? cur.shown : l[0];
    cur = l.length ? { discs: all, list: l, shown: keep } : null;
    tab.classList.toggle("hidden", !cur);
    if (!cur && modal.classList.contains("album-tab-discs")) {
      modal.classList.remove("album-tab-discs");
      const t = /** @type {HTMLElement|null} */ (tabsRow.querySelector('.album-tab[data-atab="tracks"]'));
      if (t) t.click();
    }
    draw();
    apply();
  };
})();
