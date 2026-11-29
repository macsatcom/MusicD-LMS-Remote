// @ts-check
/*
 * shelf-later.js — the Shelf's album page offers Add to Listen Later and Add to Wish List under Play now and Queue,
 * while LMS has SimonArnold002's Listen Later plugin (owner request; the MPP's lib/listenlater.js sends the plugin's own
 * `listenlater add`). The album is the one in front (shelf.js window.__shelfCentre). Mallard's Shelf offers the same.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const toast = (/** @type {string} */ msg) => {
    const t = document.getElementById("toast"); if (!t) return;
    t.textContent = msg; t.classList.add("on"); setTimeout(() => t.classList.remove("on"), 2400);
  };
  const LISTS = [["later", "Listen Later"], ["wishlist", "Wish List"]];
  const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  /** @param {string} list @param {HTMLButtonElement} btn */
  async function add(list, btn) {
    const a = w.__shelfCentre && w.__shelfCentre();
    if (!a || !Number.isInteger(a.o)) return;
    btn.disabled = true;
    try {
      const r = await fetch("/api/listenlater/add", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ offset: a.o, list }) });
      const j = await r.json().catch(() => ({}));
      toast(r.ok ? `${a.t}: ${j.said}` : (j.error || "Listen Later couldn’t save it"));
    } catch (e) { toast("Couldn’t reach the server"); }
    btn.disabled = false;
  }
  async function draw() {
    let installed = false;
    try { const r = await fetch("/api/listenlater", { cache: "no-store" }); installed = r.ok && !!(await r.json()).installed; } catch (e) { /* none */ }
    const row = document.getElementById("later-acts");
    if (!installed) { if (row) row.remove(); return; }
    if (row) return;
    const acts = document.getElementById("actions");
    if (!acts || !acts.parentNode) return;
    const box = document.createElement("div");
    box.className = "mt-acts later-acts"; box.id = "later-acts"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "Listen Later");
    for (const [list, name] of LISTS) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "act quiet"; b.dataset.list = list; b.setAttribute("aria-label", "Add to " + name);
      b.innerHTML = PLUS + name;
      b.addEventListener("click", () => add(list, b));
      box.appendChild(b);
    }
    acts.parentNode.insertBefore(box, acts.nextSibling);
  }
  draw();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) draw(); });
})();
