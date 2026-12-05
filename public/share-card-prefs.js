// @ts-check
/*
 * share-card-prefs.js — Settings → Appearance → Review on the share card (owner, bug-list item 35) and Genres on the
 * share card (item 199): the server's switches (/api/settings/share-card, lib/sharecardprefs.js), which Mallard's Settings
 * reads too. The card itself reads them from /api/album/extras (share-sheet.js cardFields), so nothing here touches the card.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  /** Each switch: its key in the answer, its toggle, what it is when the server hasn't said, and the toast. */
  const SWITCHES = [
    { key: "review", id: "share-card-review", dflt: true, said: (/** @type {boolean} */ on) => (on ? "The share card carries the review" : "The share card leaves the review out") },
    { key: "genres", id: "share-card-genres", dflt: false, said: (/** @type {boolean} */ on) => (on ? "The share card carries the genres" : "The share card leaves the genres out") },
  ].map((s) => ({ ...s, toggle: /** @type {HTMLInputElement|null} */ (document.getElementById(s.id)) })).filter((s) => s.toggle);
  if (!SWITCHES.length) return;
  /** @param {any} j @param {{ key: string, dflt: boolean }} s */
  const valueOf = (j, s) => (s.dflt ? j[s.key] !== false : j[s.key] === true);

  async function load() {
    try {
      const r = await fetch("/api/settings/share-card", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      for (const s of SWITCHES) /** @type {HTMLInputElement} */ (s.toggle).checked = valueOf(j, s);
    } catch (e) { /* unreachable: the switches stay as they were */ }
  }

  for (const s of SWITCHES) {
    const toggle = /** @type {HTMLInputElement} */ (s.toggle);
    toggle.addEventListener("change", async () => {
      const on = toggle.checked;
      try {
        const r = await fetch("/api/settings/share-card", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [s.key]: on }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || "Couldn’t save that");
        toggle.checked = valueOf(j, s);
        if (w.__showToast) w.__showToast(s.said(toggle.checked));
      } catch (e) {
        toggle.checked = !on;   // the server refused — don't show what isn't so
        if (w.__showToast) w.__showToast(/** @type {Error} */ (e).message, "error");
      }
    });
  }
  // Asked as the pane opens (another device may have switched them), and once now.
  document.addEventListener("click", (e) => {
    const t = /** @type {any} */ (e.target);
    if (t && t.closest && t.closest('[data-pane="appearance"].settings-nav-item')) load();
  });
  load();
})();
