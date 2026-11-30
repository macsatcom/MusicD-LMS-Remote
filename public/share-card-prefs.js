// @ts-check
/*
 * share-card-prefs.js — Settings → Artwork & metadata → Review on the share card (owner, bug-list item 35): the server's
 * one switch (/api/settings/share-card, lib/sharecardprefs.js), which Mallard's Settings reads too. The card itself
 * reads it from /api/album/extras (share-sheet.js cardFields), so nothing here touches the card.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const toggle = /** @type {HTMLInputElement|null} */ (document.getElementById("share-card-review"));
  if (!toggle) return;
  const said = (/** @type {boolean} */ on) => (on ? "The share card carries the review" : "The share card leaves the review out");

  async function load() {
    try {
      const r = await fetch("/api/settings/share-card", { cache: "no-store" });
      if (r.ok && toggle) toggle.checked = (await r.json()).review !== false;
    } catch (e) { /* unreachable: the switch stays as it was */ }
  }

  toggle.addEventListener("change", async () => {
    const on = toggle.checked;
    try {
      const r = await fetch("/api/settings/share-card", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ review: on }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "Couldn’t save that");
      toggle.checked = j.review !== false;
      if (w.__showToast) w.__showToast(said(toggle.checked));
    } catch (e) {
      toggle.checked = !on;   // the server refused — don't show what isn't so
      if (w.__showToast) w.__showToast(/** @type {Error} */ (e).message, "error");
    }
  });
  // Asked as the pane opens (another device may have switched it), and once now.
  document.addEventListener("click", (e) => {
    const t = /** @type {any} */ (e.target);
    if (t && t.closest && t.closest('[data-pane="metadata"].settings-nav-item')) load();
  });
  load();
})();
