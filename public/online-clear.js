/*
 * online-clear.js — Settings → LMS server's streaming albums (owner, bug-list item 159): a service whose plugin is gone
 * while its albums are still in Lyrion's library (the Mallard Plugin's /api/library/online says `clear`) gets a Clear
 * button; asked first, it has the plugin take that service's tracks out of Lyrion's library (POST
 * /api/library/online/clear), then the list is read again. Mallard's OnlineLibraryBlock does the same. A file of its own
 * because app.js only shrinks (tools/quality).
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 */
(() => {
  /** The question asked first, as Mallard's (core SettingsLists.clearAsk). @param {string} name @param {number} n */
  const ask = (name, n) => "Take the " + n + " " + name + " album" + (n === 1 ? "" : "s") + " out of Lyrion’s library? Your own files and your " + name + " account aren’t touched.";

  /**
   * The button for one service's row. @param {{ tag: string, name: string, albums: number }} svc
   * @param {() => void} reload @returns {HTMLButtonElement}
   */
  window.__onlineClear = (svc, reload) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "action-btn online-clear";
    b.style.marginTop = "8px";
    b.style.display = "block";
    b.textContent = "Clear " + svc.name + " albums";
    b.addEventListener("click", async () => {
      if (!confirm(ask(svc.name, svc.albums))) return;
      b.disabled = true;
      try {
        const r = await fetch("/api/library/online/clear", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tag: svc.tag }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.why || j.error || "Couldn’t clear them");
        if (window.__showToast) window.__showToast(svc.name + " albums cleared from Lyrion’s library");
      } catch (e) {
        if (window.__showToast) window.__showToast(e instanceof Error ? e.message : String(e), "error");
      }
      reload();
    });
    return b;
  };
})();
