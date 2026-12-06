// @ts-check
/*
 * mini-skip.js — the mini player's skip (owner, 6 Dec, item 257: on a phone "add a skip button only in the same style as
 * the now playing screen"; Mallard's MiniPlayer the same). Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 * Each [data-mt-skip] button in the bar ("next", "previous") sends that command to the chosen zone as Now playing's own
 * buttons do (/api/control); play-watch.js asks again at once, so the bar follows. The bar shows only while something
 * plays. Where the bar shows a skip is the stylesheet's (touch-layout.css: on a phone, next alone).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  for (const btn of /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll("[data-mt-skip]"))) {
    const command = btn.dataset.mtSkip === "previous" ? "previous" : "next";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const zone = typeof w.__selectedZoneId === "function" ? w.__selectedZoneId() : "";
      if (!zone) return;
      fetch("/api/control", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zone_or_output_id: zone, command }) }).catch(() => { /* transport control is best-effort */ });
    });
  }
})();
