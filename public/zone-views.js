// @ts-check
/*
 * zone-views.js — Group zones and Device power inside the zone picker (owner, 5 Dec, item 214: "I notice for webpage zone
 * selector that grouping is missing from both now playing screen and mini transport bar. I must have this function";
 * "the zone grouper and power selectors … popup in the same position as the selector. Tap group zone and the zone
 * selector changes to the group zone popup. Same for power popup"). Mallard's PlayOnMenu (NowPlayingMenus.kt +
 * ZoneViews.kt) draws the same three views in its one menu.
 *
 * Both pickers (Now playing's #np-device-popover, the mini player's #mt-zone-popover) get a row of two buttons under
 * Play on. A tap swaps the picker's contents for that view, in the same popover; Back returns to the picker, and the
 * picker closing puts it back too. The Shelf page's zone menu (#zones, item 245) is the same picker: it calls
 * window.__zoneViews.attach(pop, { room, toast, refresh }) with its own room and toast.
 * The All zones row's Pause / Mute / Unmute ([data-all], in every picker) are answered here too, delegated from the
 * document (they were app.js's initAllZoneActions).
 *   Group zones: every other player, ticked when it is in the chosen room's sync group; Apply takes the unticked out
 *   and joins the newly ticked to the room (/api/lms/player/<id>/sync {with}: <id> joins with's group).
 *   Device power: every room with its power, a round button lit while on; a tap switches it and the list is read again.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;

  const SVG = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const ICON = {
    group: `<svg ${SVG}><rect x="5" y="2.5" width="14" height="19" rx="2.5"/><circle cx="12" cy="14" r="3.4"/><circle cx="12" cy="6.4" r="1.1"/></svg>`,
    power: `<svg ${SVG}><path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/></svg>`,
    back: `<svg ${SVG}><path d="M15 18l-6-6 6-6"/></svg>`,
    tick: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  };
  const NOTE = "Grouped players play the same music in sync. Each keeps its own volume.";

  /** @param {string} s @returns {string} */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
  /** @param {string} msg @param {string} [kind] */
  const showToast = (msg, kind) => { if (typeof w.__showToast === "function") w.__showToast(msg, kind); };
  const remoteRoom = () => /** @type {HTMLSelectElement|null} */ (document.getElementById("zone-select"))?.value || "";

  /** @param {string} url @param {any} [body] @returns {Promise<any>} */
  async function call(url, body) {
    const r = await fetch(url, body === undefined ? { cache: "no-store" }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `The server said ${r.status}`);
    return j;
  }
  /** @param {string} id */
  const path = (id) => `/api/lms/player/${encodeURIComponent(id)}`;

  /** The head of a view: Back, the view's title; [sub] the line under it (already escaped). @param {string} title @param {string} [sub] */
  const head = (title, sub) => `<div class="zp-head"><button type="button" class="zp-back" data-zp="back" aria-label="Back">${ICON.back}</button>`
    + `<span class="zp-title">${esc(title)}</span></div>${sub ? `<div class="zp-sub">${sub}</div>` : ""}`;

  /**
   * One picker's views. [pop] is the popover; the view lives in a .zp-view inside it, and .zp-mode on the popover hides
   * the picker's own contents while a view shows.
   * @param {HTMLElement} pop
   * @param {{ room?: () => string, toast?: (msg: string, kind?: string) => void, refresh?: () => void }} [o]
   *   the room the picker is for (default the remote's #zone-select), how to say a thing, what to redraw after a regroup
   */
  function attach(pop, o = {}) {
    const room = o.room || remoteRoom;
    const toast = o.toast || showToast;
    const list = pop.querySelector(".np-device-list");
    const tools = document.createElement("div");
    tools.className = "zone-tools-row";
    tools.innerHTML = `<button class="zone-all-btn" type="button" data-zp="group" aria-label="Group zones…">${ICON.group}<span>Group zones</span></button>`
      + `<button class="zone-all-btn" type="button" data-zp="power" aria-label="Device power…">${ICON.power}<span>Device power</span></button>`;
    if (list) list.after(tools); else pop.appendChild(tools);
    const view = document.createElement("div");
    view.className = "zp-view";
    pop.appendChild(view);

    /** @type {{ members: Set<string>, picked: Set<string>, others: {id:string,name:string}[], zone: string, busy: boolean }} */
    let g = { members: new Set(), picked: new Set(), others: [], zone: "", busy: false };
    /** @type {{id:string,name:string,on:boolean|null}[]} */
    let powers = [];
    let shown = "";   // "", "group" or "power"
    let gen = 0;      // a read answered after the view moved on draws nothing

    function picker() { shown = ""; gen++; pop.classList.remove("zp-mode"); view.innerHTML = ""; }
    /** @param {string} which */
    function open(which) { shown = which; gen++; pop.classList.add("zp-mode"); view.dataset.view = which; if (which === "group") loadGroup(); else loadPower(); }

    async function loadGroup() {
      const my = gen, zone = room();
      view.innerHTML = head("Group zones") + '<div class="zp-note">Loading…</div>';
      try {
        const [s, z] = await Promise.all([call(`${path(zone)}/settings`), call("/api/zones").catch(() => ({ zones: [] }))]);
        if (my !== gen) return;
        const sync = (s && s.sync) || {};
        const members = new Set((sync.members || []).map(String));
        const name = ((z.zones || []).find((/** @type {any} */ r) => r.zone_id === zone) || {}).display_name || s.name || "";
        g = { members, picked: new Set(members), others: (sync.others || []).filter((/** @type {any} */ o) => o && o.id), zone, busy: false };
        drawGroup(name);
      } catch (e) {
        if (my === gen) view.innerHTML = head("Group zones") + `<div class="zp-note">${esc(/** @type {Error} */ (e).message || "Couldn't reach the server")}</div>`;
      }
    }
    /** @param {string} [name] */
    function drawGroup(name) {
      if (name !== undefined) view.dataset.room = name;
      const sub = view.dataset.room ? `With <b>${esc(view.dataset.room)}</b>` : "";
      const rows = g.others.map((o) => {
        const on = g.picked.has(o.id);
        return `<button type="button" class="zp-row${on ? " is-on" : ""}" data-zp="pick" data-id="${esc(o.id)}" aria-pressed="${on}"${g.busy ? " disabled" : ""}>`
          + `<span class="zp-check">${on ? ICON.tick : ""}</span><span class="zp-name">${esc(o.name)}`
          + `${g.members.has(o.id) ? "<small>In this group</small>" : ""}</span></button>`;
      }).join("");
      view.innerHTML = head("Group zones", sub)
        + (g.others.length ? `<div class="zp-list">${rows}</div><div class="zp-note">${NOTE}</div>` : '<div class="zp-note">There are no other players to group with.</div>')
        + `<div class="zp-foot"><button type="button" class="zp-btn" data-zp="back"${g.busy ? " disabled" : ""}>Cancel</button>`
        + `<button type="button" class="zp-btn primary" data-zp="apply"${g.busy ? " disabled" : ""}>Apply</button></div>`;
    }
    async function apply() {
      const join = [...g.picked].filter((id) => !g.members.has(id));
      const leave = [...g.members].filter((id) => !g.picked.has(id));
      if (!join.length && !leave.length) return picker();
      g.busy = true; drawGroup();
      try {
        for (const id of leave) await call(`${path(id)}/sync`, { with: null });
        for (const id of join) await call(`${path(id)}/sync`, { with: g.zone });
        toast("Players updated");
        picker();
        if (o.refresh) o.refresh();
        else if (typeof w.__refreshTransport === "function") w.__refreshTransport();
      } catch (e) {
        g.busy = false; drawGroup();
        toast(/** @type {Error} */ (e).message || "Couldn't change the group", "error");
      }
    }

    async function loadPower() {
      const my = gen;
      if (!powers.length) view.innerHTML = head("Device power") + '<div class="zp-note">Loading…</div>';
      try {
        const z = await call("/api/zones");
        const rooms = (z.zones || []).filter((/** @type {any} */ r) => r && r.zone_id);
        const got = await Promise.all(rooms.map(async (/** @type {any} */ r) => {
          const s = await call(`${path(r.zone_id)}/settings`).catch(() => null);
          return { id: String(r.zone_id), name: String(r.display_name || ""), on: s && typeof s.power === "boolean" ? s.power : null };
        }));
        if (my !== gen) return;
        powers = got; drawPower();
      } catch (e) {
        if (my === gen) view.innerHTML = head("Device power") + `<div class="zp-note">${esc(/** @type {Error} */ (e).message || "Couldn't reach the server")}</div>`;
      }
    }
    function drawPower() {
      const rows = powers.map((p) => {
        const lit = p.on === true;
        return `<div class="zp-row zp-power-row"><span class="zp-name">${esc(p.name)}<small>${p.on === true ? "On" : p.on === false ? "Off" : "Unknown"}</small></span>`
          + `<button type="button" class="zp-pwr${lit ? " is-lit" : ""}" data-zp="power-set" data-id="${esc(p.id)}" aria-pressed="${lit}"`
          + ` aria-label="${lit ? "Put " + esc(p.name) + " into standby" : "Wake " + esc(p.name)}">${ICON.power}</button></div>`;
      }).join("");
      view.innerHTML = head("Device power") + (powers.length ? `<div class="zp-list">${rows}</div>` : '<div class="zp-note">No players found.</div>')
        + '<div class="zp-foot"><button type="button" class="zp-btn primary" data-zp="back">Done</button></div>';
    }
    /** @param {string} id */
    async function power(id) {
      const p = powers.find((x) => x.id === id);
      if (!p) return;
      try { await call(`${path(id)}/power`, { on: p.on !== true }); }
      catch (e) { toast(/** @type {Error} */ (e).message || "Couldn't reach the server", "error"); }
      setTimeout(() => { if (shown === "power") loadPower(); }, 600);
    }

    // Every tap inside a view or on the tools row stays in the popover: the document's own "tap outside closes" listeners
    // would read a row this redraw has just taken out as outside.
    /** @param {Event} e */
    function onTap(e) {
      e.stopPropagation();
      const t = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest("[data-zp]"));
      if (!t || /** @type {HTMLButtonElement} */ (t).disabled) return;
      const what = t.dataset.zp;
      if (what === "group" || what === "power") open(what);
      else if (what === "back") picker();
      else if (what === "apply") apply();
      else if (what === "power-set") power(t.dataset.id || "");
      else if (what === "pick" && !g.busy) {
        const id = t.dataset.id || "";
        if (g.picked.has(id)) g.picked.delete(id); else g.picked.add(id);
        drawGroup();
      }
    }
    view.addEventListener("click", onTap);
    tools.addEventListener("click", onTap);
    // The picker closing (a room chosen, a tap outside, the button again) puts the picker back for the next opening.
    new MutationObserver(() => { if (pop.classList.contains("hidden") && shown) picker(); })
      .observe(pop, { attributes: true, attributeFilter: ["class"] });
  }

  for (const id of ["np-device-popover", "mt-zone-popover"]) {
    const pop = document.getElementById(id);
    if (pop) attach(pop);
  }
  w.__zoneViews = { attach };

  // Whole-house actions, every picker's All zones row (delegated, so it answers whichever picker is open).
  let allBusy = false;
  document.addEventListener("click", async (e) => {
    const btn = /** @type {HTMLElement|null} */ (/** @type {any} */ (e.target)?.closest?.("[data-all]") || null);
    if (!btn) return;
    e.stopPropagation();
    if (allBusy) return;
    allBusy = true;
    const what = btn.dataset.all;
    try {
      const j = await call(what === "pause" ? "/api/pause-all" : "/api/mute-all", what === "pause" ? {} : { how: what === "mute" ? "mute" : "unmute" });
      showToast(what === "pause" ? "Paused " + j.paused + " zone" + (j.paused === 1 ? "" : "s")
        : what === "mute" ? "Muted every zone" : "Unmuted every zone");
    } catch (err) {
      showToast(/** @type {Error} */ (err).message, "error");
    } finally { allBusy = false; }
  });
})();
