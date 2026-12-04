/*
 * online-rescan.js — Settings → LMS server's "Check for new favourites" (owner, bug-list item 147): how many times a day
 * the Mallard Plugin has Lyrion import the albums favourited in Qobuz or TIDAL (Off, once, 3 or 6 times; 3 unless
 * chosen), besides a minute after each add or remove made in Mallard, and a change in the Qobuz or TIDAL app looked for every
 * 10 minutes (item 188). The plugin's /api/settings/online-rescan;
 * Mallard's Settings → LMS server reads the same one. A file of its own because app.js only shrinks (tools/quality).
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 */
(() => {
  const pick = /** @type {HTMLSelectElement|null} */ (document.getElementById("online-rescan-select"));
  const note = document.getElementById("online-rescan-note");
  if (!pick) return;
  const row = pick.closest(".settings-row");
  const AFTER = "Mallard also looks for albums added in the Qobuz and TIDAL apps every 10 minutes, and has Lyrion check a minute after you add or remove an album in Mallard.";

  /** The setting as the plugin has it; hidden where nothing answers (a Lyrion without the Mallard Plugin). */
  async function load() {
    try {
      const r = await fetch("/api/settings/online-rescan", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      pick.value = String(j.per_day);
      if (row) row.classList.remove("hidden");
      if (note) {
        note.classList.remove("hidden");
        note.textContent = j.usable ? AFTER : "Lyrion's Online Music Library is off, or has neither Qobuz nor TIDAL switched on, so there is nothing to check.";
      }
    } catch (e) {
      if (row) row.classList.add("hidden");
      if (note) note.classList.add("hidden");
    }
  }
  pick.addEventListener("change", async () => {
    const n = Number(pick.value);
    try {
      const r = await fetch("/api/settings/online-rescan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ per_day: n }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "Couldn’t save that");
    } catch (e) {
      if (window.__showToast) window.__showToast(e instanceof Error ? e.message : String(e), "error");
      load();
    }
  });
  load();
})();
