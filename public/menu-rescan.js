/*
 * menu-rescan.js — the side menu's Rescan library (owner, 3 Dec, bug-list item 162: back above Settings, under the
 * line). Lyrion's everyday scan first ("Look for new and changed media files", POST /api/lms/rescan), then Mallard's
 * library, which the Mallard Plugin builds again by itself once Lyrion says the scan is done: followed here (Lyrion's
 * /api/lms/settings-info `scanning`, then /api/search-status) and said when both are done. Mallard's MenuRescanRun is
 * the same, with the same words (core MenuRescan; lib/rescan.test.js holds them). Every choice of scan is Settings →
 * LMS server's. A file of its own because app.js only shrinks.
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 */
(() => {
  const row = document.getElementById("menu-item-rescan");
  if (!row) return;
  const STARTED = "Lyrion is rescanning. Mallard’s library follows when it finishes.";
  const DONE = "Rescan finished: Mallard’s library is up to date.";
  const FAILED = "Couldn’t start the rescan";
  const POLL_MS = 3000, SETTLE_MS = 3000, MAX_MS = 6 * 60 * 60 * 1000;
  let following = false;
  const toast = (/** @type {string} */ t, /** @type {string} */ kind) => { if (window.__showToast) window.__showToast(t, kind); };
  const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
  /** @param {string} path */
  async function ask(path) {
    try { const r = await fetch(path, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch (e) { return null; }
  }
  /** Lyrion's scan to its end, then Mallard's library built again: true once both are done. */
  async function follow() {
    const until = Date.now() + MAX_MS;
    await wait(POLL_MS);
    for (;;) {
      const info = await ask("/api/lms/settings-info");
      if (info && info.scanning === false) break;
      if (Date.now() > until) return false;
      await wait(POLL_MS);
    }
    await wait(SETTLE_MS);
    for (;;) {
      const s = await ask("/api/search-status");
      if (s && s.ready && !s.building) return true;
      if (Date.now() > until) return false;
      await wait(POLL_MS);
    }
  }
  row.addEventListener("click", async () => {   // app.js closes the menu on any row's tap
    try {
      const r = await fetch("/api/lms/rescan", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || FAILED); }
    } catch (e) { toast(e instanceof Error && e.message ? e.message : FAILED, "error"); return; }
    toast(STARTED, "");
    if (following) return;
    following = true;
    try {
      if (await follow()) {
        toast(DONE, "success");
      }
    } finally { following = false; }
  });
})();
