// @ts-check
/*
 * update-words.js — Settings → System's update row in words that fit what answers /api/update/status: the Mallard
 * SERVER, or Mallard IN LYRION (`via` "lyrion"), whose update is Lyrion's own plugin update — downloaded, then Lyrion
 * restarts to finish (owner, 1 Dec: the server's update button is repurposed to update the plugin). Mallard's core
 * UpdateWords.kt says the same: change one, change both (lib/updatewords.test.js and UpdateWordsTest hold one table).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;

  const lyrion = (/** @type {any} */ s) => !!s && s.via === "lyrion";
  const words = {
    lyrion,
    /** The row's name. @param {any} s */
    title: (s) => (lyrion(s) ? "Mallard in Lyrion" : "Updates"),
    /** Said once the update has been asked for. @param {any} s */
    applying: (s) => (lyrion(s) ? "Updating — Lyrion downloads it and restarts by itself to finish" : "Updating — the server restarts by itself in a minute"),
    /** Why there is nothing to update (Lyrion's plugin warning not accepted, say), or null. @param {any} s */
    blocked: (s) => (s && !s.available && typeof s.error === "string" && s.error ? s.error : null),
  };
  w.__updateWords = words;
  if (typeof document === "undefined") return;

  /** The row as the status says, read as the System pane opens. */
  async function load() {
    const label = document.getElementById("update-label");
    if (!label) return;
    let s = null;
    try { const r = await fetch("/api/update/status", { cache: "no-store" }); if (r.ok) s = await r.json(); } catch (e) { /* offline */ }
    if (!s) return;
    label.textContent = words.title(s);
    const why = words.blocked(s), notes = document.getElementById("settings-release-notes");
    if (why && notes) { notes.textContent = why; notes.classList.remove("hidden"); }
  }
  const pane = document.getElementById("update-label") && /** @type {HTMLElement} */ (document.getElementById("update-label")).closest("[data-pane]");
  if (pane) new MutationObserver(() => { if (!pane.classList.contains("hidden")) load(); }).observe(pane, { attributes: true, attributeFilter: ["class"] });
  load();
})();
