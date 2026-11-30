// @ts-check
/*
 * home-picks.js — Home's Smart Picks row (cut out of app.js, whose length only shrinks). Hidden until there is
 * something in it, deliberately: the first build takes a minute or two, and an empty row with a heading reads as
 * broken where an absent one reads as "not yet".
 *
 * THE DAY COUNTS AS LOADED ONLY ONCE ITS PICKS ARE HERE (owner report, 2026-11-30: "they are being formed and no
 * carousel appears"). The first Home visit of a day is what starts the day's build, so it is answered `building` with
 * no picks; marking the day loaded then kept the row away until the next day, every day. Now an empty answer leaves
 * the day unloaded, and while a build runs Home asks again every 30 s (while Home is on screen and the row is on).
 * The day is the BROWSER's own: a phone left open overnight picks up the next day's picks, and a server clock in
 * another zone can't pin the row. Mallard's HomeRows.kt does the same.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const AGAIN_MS = Number(w.__homePicksAgainMs) || 30000;
  const row = () => document.getElementById("home-picks");
  const homeShown = () => { const h = document.getElementById("home-view"); return !!h && !h.classList.contains("hidden"); };
  const dayKey = () => {
    const t = new Date();
    return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
  };
  /** @type {string|null} */ let loadedDay = null;
  /** @type {any} */ let again = null;

  /** The row drawn from [picks]: hidden when there are none. @param {any[]} picks */
  function render(picks) {
    const el = row();
    if (!el) return;
    const sec = el.closest(".home-section");
    if (!picks.length) { if (sec) sec.classList.add("hidden"); return; }
    el.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (const p of picks) {
      const tile = w.__smartPickCard(p, false);
      // The whole tile opens the pick's album page: the library's own when it has it, else the catalogue's (bug-list
      // item 29: where ⊕ adds it); the full screen, with the reasons, is the row's title.
      tile.setAttribute("role", "button");
      tile.tabIndex = 0;
      const open = () => {
        if (p.offset !== null && p.offset !== undefined) {
          w.__openAlbum({ offset: p.offset, title: p.library_title || p.album || "", subtitle: p.library_subtitle || p.artist || "",
            image_key: p.image_key || null }, { filter: null });
        } else if (w.__openSmartPick) w.__openSmartPick(p); else w.__showSmartPicks();   // its own album page (smart-pick-album.js)
      };
      tile.addEventListener("click", open);
      tile.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
      frag.appendChild(tile);
    }
    el.appendChild(frag);
    if (sec) sec.classList.remove("hidden");
  }

  /** Today's picks asked for; asked again in a while if they are still being made. @param {() => boolean} rowOn */
  async function load(rowOn) {
    clearTimeout(again);
    try {
      const r = await fetch("/api/smart-picks", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      const picks = Array.isArray(j.picks) ? j.picks : [];
      loadedDay = picks.length ? dayKey() : null;
      render(picks);
      if (!picks.length && j.building) again = setTimeout(() => { if (homeShown() && rowOn()) load(rowOn); }, AGAIN_MS);
    } catch (e) { /* the row simply stays hidden */ }
  }

  w.__homePicks = {
    /** A Home visit (app.js showHome): today's picks read unless they already are. @param {() => boolean} rowOn */
    visit(rowOn) { if (row() && loadedDay !== dayKey()) load(rowOn); },
  };
})();
