// @ts-check
/*
 * menu-services.js — the side menu's streaming-service rows (Qobuz, TIDAL), shown only while the SERVER can use them.
 * A plugin the owner removed, or one they've signed out of, must leave no trace in the UI: an entry that only fails
 * when tapped is worse than no entry. /api/services tells "not installed" from "not signed in"; both hide.
 *
 * WITHIN SECONDS OF AN UPDATE (owner, bug-list item 57): the rows last known are drawn at once from this browser's own
 * copy, asked again each time the menu opens (the server answers from what it keeps, at once), and an answer that knows
 * nothing yet (`known: false`, or Lyrion not connected: the server or Lyrion just updated or restarted) leaves the rows
 * as they are and is asked again a few seconds later, instead of hiding them until the page is reloaded.
 */
(function initMenuServices() {
  const overlay = document.getElementById("menu-overlay");
  if (!overlay) return;
  const KEY = "mallard-services-v1";
  let ready = false;
  /** @type {Set<string>} */ const usable = new Set();
  /** @type {any} */ const w = window;
  w.__serviceUsable = (/** @type {string} */ tag) => !ready || usable.has(tag);

  /** @param {any[]} list */
  function paint(list) {
    usable.clear();
    for (const s of list) if (s && s.usable) usable.add(s.tag);
    ready = true;
    const browse = overlay && overlay.querySelector('.menu-item[data-target="server-browse-toggle"]');
    if (browse) {
      browse.classList.toggle("hidden", !usable.has("qobuz"));
      // The label is the server's bare service name ("Qobuz"), as the Roon build's menu.
      const q = list.find((s) => s && s.tag === "qobuz");
      const label = browse.querySelector("span");
      if (label && q && q.name) label.textContent = q.name;
    }
    const tidal = document.getElementById("menu-item-tidal");   // its plugin's page (apps-browser.js standIn)
    if (tidal) tidal.classList.toggle("hidden", !usable.has("tidal"));
    if (w.__repaintServiceUI) w.__repaintServiceUI();
  }

  let retry = 0, tries = 0;
  /** @param {boolean} force */
  async function load(force) {
    try {
      const r = await fetch("/api/services" + (force ? "?refresh=1" : ""), { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      if (j.known === false || j.connected === false) {   // nothing known yet: keep the rows, ask again shortly
        clearTimeout(retry);
        if (tries++ < 20) retry = window.setTimeout(() => load(false), 3000);
        return;
      }
      tries = 0;
      const list = j.services || [];
      try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* private mode: drawn from the server only */ }
      paint(list);
    } catch (e) { /* leave the rows as they are rather than hide them on a blip */ }
  }

  try { const kept = JSON.parse(localStorage.getItem(KEY) || "null"); if (Array.isArray(kept)) paint(kept); } catch (e) { /* none kept */ }
  w.__refreshServices = () => load(true);
  document.addEventListener("mallard-menu", () => { tries = 0; load(false); });
  load(false);
})();
