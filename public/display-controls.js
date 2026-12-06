// @ts-check
/*
 * display-controls.js — the wall display's controls bar (moved out of display.js for item 247), and its zone chooser.
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 * A tap (or the mouse moving) shows the bar for five seconds: the zone chooser, then the mode chips (Auto rotates,
 * any other chip pins that screen). The zone chooser (owner, 6 Dec, item 247: "This only changes which zone the display
 * is for. It does nothing more") lists Follow the music and every zone, in the mini player's zone picker look
 * (zone-picker.css); a choice pins this display to that zone (written into the address as ?zone=, so a reload keeps
 * it) or, Follow the music, lets it follow the playing zone again. It sends nothing to Lyrion.
 * display.js hands over window.__wall: kinds(), mode(), setMode(m), zone(), pinned(), pin(id).
 */
(() => {
  "use strict";
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const wall = () => /** @type {any} */ (window).__wall;
  const modesEl = $("ctl-modes"), zoneBtn = $("ctl-zone"), zoneName = $("ctl-zone-name"), pop = $("zone-pop"), list = $("zone-list");
  const FOLLOW = "Follow the music";
  const MODE_LABELS = [
    ["auto",   "Auto"],
    ["art",    "Art"],
    ["photo",  "Photos"],
    ["bio",    "Bio"],
    ["review", "Review"],
    ["more",   "Library"],
    ["video",  "Video"]
  ];

  // ---- The mode chips ----------------------------------------------------------
  function redraw() {
    const w = wall();
    if (!w || !modesEl) return;
    modesEl.textContent = "";
    const kinds = w.kinds();
    for (const [m, label] of MODE_LABELS) {
      if (m !== "auto" && !kinds.has(m)) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ctl-btn" + (w.mode() === m ? " active" : "");
      b.textContent = label;
      b.addEventListener("click", (e) => { e.stopPropagation(); w.setMode(m); showUI(); });
      modesEl.appendChild(b);
    }
    paintZone();
  }

  // ---- The zone chooser ----------------------------------------------------------
  /** @type {{zone_id: string, display_name?: string}[]} */
  let zones = [];
  async function loadZones() {
    try {
      const r = await fetch("/api/zones", { cache: "no-store" });
      if (r.ok) zones = (await r.json()).zones || [];
    } catch (e) { /* a blip: the names last read stay */ }
    paintZone();
  }
  /** The zone's name, or its id while the names aren't read. @param {string|null} id */
  const nameOf = (id) => { const z = zones.find((x) => x.zone_id === id); return z ? z.display_name || z.zone_id : id; };
  // The button says the zone on screen; Follow the music while nothing is.
  function paintZone() {
    const w = wall();
    if (!w || !zoneName) return;
    zoneName.textContent = nameOf(w.zone()) || FOLLOW;
    zoneBtn.classList.toggle("is-pinned", !!w.pinned());
  }
  function drawList() {
    const w = wall();
    list.textContent = "";
    const pinned = w.pinned(), shown = w.zone();
    const row = (/** @type {string} */ label, /** @type {string|null} */ id, /** @type {boolean} */ current) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "np-device-item" + (current ? " is-current" : "");
      b.textContent = label;
      b.addEventListener("click", (e) => { e.stopPropagation(); choose(id); });
      list.appendChild(b);
    };
    row(FOLLOW, null, !pinned);
    for (const z of zones) row(z.display_name || z.zone_id, z.zone_id, !!pinned && (z.zone_id === shown || z.zone_id === pinned));
    if (!zones.length) {
      const empty = document.createElement("div");
      empty.className = "np-device-empty";
      empty.textContent = "No zones found";
      list.appendChild(empty);
    }
  }
  /** Pin the display to [id], or follow the music (null): the address says it, nothing is sent to Lyrion. @param {string|null} id */
  function choose(id) {
    const url = new URL(location.href);
    if (id) url.searchParams.set("zone", id); else url.searchParams.delete("zone");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    wall().pin(id);
    closePop();
    paintZone();
  }
  function openPop() {
    drawList();
    pop.classList.remove("hidden");
    zoneBtn.setAttribute("aria-expanded", "true");
    loadZones().then(() => { if (!pop.classList.contains("hidden")) drawList(); });
  }
  function closePop() {
    pop.classList.add("hidden");
    zoneBtn.setAttribute("aria-expanded", "false");
  }
  zoneBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (pop.classList.contains("hidden")) openPop(); else closePop();
    showUI();
  });
  pop.addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("pointerdown", (e) => {
    const t = /** @type {Node} */ (e.target);
    if (!pop.contains(t) && !zoneBtn.contains(t)) closePop();
  });

  // ---- Shown on a tap, hidden after five seconds untouched ---------------------
  /** @type {any} */
  let uiTimer = null;
  function showUI() {
    document.body.classList.add("show-ui");
    clearTimeout(uiTimer);
    uiTimer = setTimeout(() => { closePop(); document.body.classList.remove("show-ui"); }, 5000);
  }
  document.addEventListener("pointerdown", showUI);
  document.addEventListener("pointermove", showUI);

  /** @type {any} */ (window).WallControls = { redraw, showUI };
  redraw();
  loadZones();
  setInterval(loadZones, 60000);
  setInterval(paintZone, 2000);   // the playing zone an unpinned display follows changes on its own
})();
