// @ts-check
/*
 * queue-options.js — a queue track's own options, in the zone picker's look (items 253 and 255): the track's name as the
 * popover's title, then a row of boxed buttons (#np-device-popover's All zones row, .zone-all-btn). A played track offers
 * Play next / Play from here / Add to queue (QueueMenu.ONE); an upcoming one Play from here / Play next / Move to end /
 * Remove (QueueMenu.LIVE). Placed by its row: under it, or above it near the foot of the screen. A tap outside or Escape
 * closes it. Mallard's QueuePlayed.kt QueueOptions draws the same. queue-edit.js opens it: window.__queueOptions.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const ICONS = /** @type {Record<string, string>} */ ({   // the zone picker's outlined 24-box glyphs
    "again-next": '<path d="M5 5l8 7-8 7z"/><line x1="16" y1="7" x2="21" y2="7"/><line x1="16" y1="12" x2="21" y2="12"/><line x1="16" y1="17" x2="21" y2="17"/>',
    "again-from": '<path d="M7 4.5l12 7.5-12 7.5z"/>',
    "again-end": '<line x1="3" y1="6" x2="14" y2="6"/><line x1="3" y1="11" x2="14" y2="11"/><line x1="3" y1="16" x2="9" y2="16"/><line x1="17" y1="13" x2="17" y2="21"/><line x1="13" y1="17" x2="21" y2="17"/>',
    "move-end": '<line x1="3" y1="6" x2="13" y2="6"/><line x1="3" y1="11" x2="13" y2="11"/><line x1="3" y1="16" x2="9" y2="16"/><line x1="18" y1="8" x2="18" y2="19"/><path d="M14.5 15.5L18 19l3.5-3.5"/>',
    remove: '<circle cx="12" cy="12" r="8.5"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/>',
  });
  ICONS["live-from"] = ICONS["again-from"]; ICONS["play-next"] = ICONS["again-next"];
  const svg = (/** @type {string} */ inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  /** The one popover, made once. @returns {HTMLElement} */
  function pop() {
    let p = document.getElementById("queue-again-pop");
    if (p) return p;
    p = document.createElement("div"); p.id = "queue-again-pop"; p.className = "np-popover queue-again-pop hidden"; p.setAttribute("role", "dialog");
    document.body.appendChild(p);
    const el = p;
    document.addEventListener("pointerdown", (e) => { if (!el.classList.contains("hidden") && !el.contains(/** @type {Node} */ (e.target))) el.classList.add("hidden"); }, true);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") el.classList.add("hidden"); });
    return p;
  }

  /**
   * Open [ids]' buttons for the track [title] by its row [li]; [onPick] gets the id tapped.
   * @param {HTMLElement} li @param {string} title @param {string[]} ids @param {(id: string) => void} onPick
   */
  w.__queueOptions = (li, title, ids, onPick) => {
    const p = pop();
    const Q = w.QueueMenu;
    p.textContent = "";
    p.setAttribute("aria-label", title || "This track");
    const head = document.createElement("div"); head.className = "np-popover-title"; head.textContent = title || "This track";
    const row = document.createElement("div"); row.className = "zone-all-row";
    for (const id of ids) {
      const b = document.createElement("button"); b.type = "button"; b.className = "zone-all-btn"; b.dataset.option = id; b.innerHTML = svg(ICONS[id] || "");
      b.appendChild(Object.assign(document.createElement("span"), { textContent: Q ? Q.word(id) : id }));
      b.addEventListener("click", () => { p.classList.add("hidden"); onPick(id); });
      row.appendChild(b);
    }
    p.append(head, row);
    p.classList.toggle("is-four", ids.length > 3);
    p.classList.remove("hidden");
    const r = li.getBoundingClientRect(), pw = p.offsetWidth, ph = p.offsetHeight;
    p.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - pw - 8, r.right - pw - 8))) + "px";
    p.style.top = Math.round(r.bottom + 6 + ph > window.innerHeight - 8 ? Math.max(8, r.top - ph - 6) : r.bottom + 6) + "px";
  };
})();
