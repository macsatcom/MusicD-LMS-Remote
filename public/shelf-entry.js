/*
 * shelf-entry.js — the way into the Shelf (/shelf) from the remote: the bottom bar's Shelf (its side-menu row only where
 * there is no bottom bar: a computer's mouse) and its switch in Settings →
 * Shelf (its own Settings pane, as Mandarin's). A file of its own because app.js only shrinks (tools/quality). The switch is the server's
 * (/api/settings/shelf, lib/shelf-routes.js) and Mallard reads the same one, so the two apps show Shelf together.
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 */
(() => {
  const row = document.getElementById("menu-item-shelf");
  const toggle = document.getElementById("shelf-enabled");
  const note = document.getElementById("shelf-enabled-note");

  const KEEP = "musicd-shelf-on";
  /** The bottom bar's Shelf, the (desktop's) menu row and the switch, as the server has them; the answer kept, so the
   *  next start draws the bar right at once rather than after the server answers (owner, bug-list item 37). */
  function paint(on) {
    try { localStorage.setItem(KEEP, on ? "1" : "0"); } catch (e) { /* private window: drawn from the server alone */ }
    if (row) row.classList.toggle("hidden", !on);
    const nav = document.getElementById("tnav-shelf");   // the bottom row's Shelf (touch-nav.js), as Mallard's
    if (nav) nav.classList.toggle("feature-off", !on);
    if (toggle) toggle.checked = on;
    if (note) note.textContent = on ? "On: Shelf is in the bottom bar." : "Off. Switch it on to add Shelf to the bottom bar.";
  }
  async function load() {
    try {
      const r = await fetch("/api/settings/shelf", { cache: "no-store" });
      if (r.ok) paint(!!(await r.json()).enabled);
    } catch (e) { /* unreachable: the row stays as it was */ }
  }
  if (row) row.addEventListener("click", () => { location.href = "/shelf"; });
  if (toggle) toggle.addEventListener("change", async () => {
    const on = toggle.checked;
    try {
      const r = await fetch("/api/settings/shelf", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: on }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "Couldn’t save that");
      paint(!!j.enabled);
      if (window.__showToast) window.__showToast(on ? "Shelf on — it's in the bottom bar" : "Shelf off");
    } catch (e) {
      toggle.checked = !on;   // the server refused — don't show what isn't so
      if (window.__showToast) window.__showToast(e.message, "error");
    }
  });
  // The kept answer at once, then the server's: on opening, and each time the page comes back on screen (another
  // device may have switched it). Not on each opening of the menu, which would ask every time.
  try { const kept = localStorage.getItem(KEEP); if (kept != null) paint(kept === "1"); } catch (e) { /* none kept */ }
  load();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") load(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) load(); });
})();
