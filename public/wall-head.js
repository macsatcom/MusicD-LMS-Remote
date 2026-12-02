/*
 * wall-head.js — the heading over a wall as Mallard draws it (WallGrid.kt WallHead; bug-list item 86): the top bar's
 * words (#album-count: "Library · 1,234 albums", a wall's or a label's name) written again as #wall-head at the head of
 * the page, the count's thousands grouped as Mallard groups them. touch-layout.css shows it, and hides the bar's copy, on
 * a phone or a tablet in the Mallard theme; anywhere else it stays out of sight. A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  /** The words with an album count's thousands grouped ("1234 albums" → "1,234 albums"). @param {string} text */
  function group(text) {
    return String(text || "").trim().replace(/\b(\d{4,})(?=\s+albums?\b)/g, (n) => Number(n).toLocaleString("en-GB"));
  }
  window.__wallHead = { group };
  const count = document.getElementById("album-count"), head = document.getElementById("wall-head");
  if (!count || !head) return;
  function sync() {
    const text = count.classList.contains("hidden") ? "" : group(count.textContent || "");
    if (head.textContent !== text) head.textContent = text;
  }
  new MutationObserver(sync).observe(count, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });
  sync();
})();
