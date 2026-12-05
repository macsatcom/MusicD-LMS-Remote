// @ts-check
/*
 * transfer-prefs.js — THE QUEUE'S HANDOVER, AS THE OWNER SETS IT (owner, 5 Dec, bug-list item 219), under the zones in
 * Settings → Audio Devices: Transfer Queue (last playing zone), Stop Transfer Zone Playing, Away from Home Transfer Queue
 * and the Default Home Zone. They are the plugin's (/api/settings/transfer, Transfer.pm), followed by Mallard as it leaves
 * home and comes back; Mallard's Audio Devices (SettingsTransfer.kt) shows the same switches in the same words (core
 * Handover.WORDS = WORDS below, lib/transferwords.test.js).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const list = document.getElementById("ad-list");
  const block = list && list.closest(".settings-block");
  if (!block) return;

  const WORDS = {
    "out": "Transfer Queue (last playing zone)",
    "out.on": "Leaving home, the last zone that played hands its queue to this phone, ready to play. Nothing starts until you press Play.",
    "out.off": "Off: leaving home takes no zone's queue.",
    "stop": "Stop Transfer Zone Playing",
    "stop.on": "Yes: once the phone has the queue, that zone stops and its queue is cleared.",
    "stop.off": "No: that zone plays on and keeps the same queue.",
    "in": "Away from Home Transfer Queue",
    "in.on": "Home again, the phone's queue goes to the default home zone, which waits for Play. The phone stops and keeps its place.",
    "in.off": "Off: coming home leaves every zone's queue as it is. The phone stops and keeps its queue.",
    "home": "Default Home Zone",
    "home.note": "A zone playing something when you get home is left to it.",
    "last": "Last playing zone",
    "info": "How a queue follows you. Leaving home's Wi-Fi, Mallard takes the queue of the zone that played last, playing or not, onto This phone and waits for you to press Play. Coming home, This phone's queue goes back to a zone, again waiting for Play. Kept by the Mallard plugin in Lyrion, so the web page and every phone share them.",
  };

  /** @param {string} s */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
  const info = ` <button class="settings-info-btn" data-info="${esc(WORDS.info)}" aria-label="Info">ⓘ</button>`;
  /** @param {string} key @param {string} label @param {boolean} [tip] */
  const toggle = (key, label, tip) => `<div class="settings-row"><span class="settings-label">${esc(label)}${tip ? info : ""}</span>`
    + `<label class="switch"><input type="checkbox" data-transfer="${key}" aria-label="${esc(label)}"><span class="switch-track"><span class="switch-thumb"></span></span></label></div>`
    + `<div class="settings-note" data-transfer-note="${key}"></div>`;

  const divider = document.createElement("div");
  divider.className = "settings-divider";
  // each switch a block of its own, as the other panes; the second of each pair dims while its first is off
  const box = document.createElement("div");
  box.className = "transfer-prefs";
  box.innerHTML = `<div class="settings-block">${toggle("out", WORDS.out, true)}</div>`
    + `<div class="settings-block" data-transfer-dim="out">${toggle("stopHome", WORDS.stop)}</div>`
    + `<div class="settings-block">${toggle("in", WORDS.in, true)}</div>`
    + `<div class="settings-block" data-transfer-dim="in"><div class="settings-row"><span class="settings-label">${esc(WORDS.home)}</span><div class="settings-select-wrap">`
    + `<select class="settings-select" data-transfer="homeRoom" aria-label="${esc(WORDS.home)}"></select>`
    + '<svg class="settings-caret" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>'
    + `</div></div><div class="settings-note">${esc(WORDS["home.note"])}</div></div>`;
  block.after(divider, box);

  /** @type {{ out: boolean, stopHome: boolean, in: boolean, homeRoom: string }} */
  let p = { out: true, stopHome: false, in: true, homeRoom: "" };
  /** @type {{ id: string, name: string }[]} */
  let zones = [];
  /** @param {string} sel */
  const el = (sel) => /** @type {any} */ (box.querySelector(sel));

  function draw() {
    for (const k of /** @type {const} */ (["out", "stopHome", "in"])) el(`[data-transfer="${k}"]`).checked = p[k];
    el('[data-transfer-note="out"]').textContent = WORDS[p.out ? "out.on" : "out.off"];
    el('[data-transfer-note="stopHome"]').textContent = WORDS[p.stopHome ? "stop.on" : "stop.off"];
    el('[data-transfer-note="in"]').textContent = WORDS[p.in ? "in.on" : "in.off"];
    for (const [k, on] of [["out", p.out], ["in", p.in]]) {
      const d = el(`[data-transfer-dim="${k}"]`);
      d.style.opacity = on ? "" : "0.45";
      for (const c of d.querySelectorAll("input,select")) c.disabled = !on;
    }
    // the last zone that played, then every zone but a phone's (core Handover.homeChoices)
    const choices = [{ id: "", name: WORDS.last }, ...zones.filter((z) => z.id && !/^02:6d:/i.test(z.id))];
    if (p.homeRoom && !choices.some((c) => c.id === p.homeRoom)) choices.push({ id: p.homeRoom, name: p.homeRoom });
    const sel = el('[data-transfer="homeRoom"]');
    sel.innerHTML = choices.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
    sel.value = p.homeRoom;
  }

  /** @param {any} j */
  const take = (j) => { p = { out: j.out !== false, stopHome: j.stopHome === true, in: j.in !== false, homeRoom: typeof j.homeRoom === "string" ? j.homeRoom : "" }; };

  async function load() {
    try {
      const [s, z] = await Promise.all([
        fetch("/api/settings/transfer", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/zones", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (s) take(s);
      if (z && Array.isArray(z.zones)) zones = z.zones.map((/** @type {any} */ r) => ({ id: String(r.zone_id || ""), name: String(r.display_name || "") }));
    } catch (e) { /* unreachable: the switches stay as they were */ }
    draw();
  }

  /** @param {Record<string, any>} patch */
  async function save(patch) {
    const before = p;
    p = { ...p, ...patch };
    draw();
    try {
      const r = await fetch("/api/settings/transfer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "Couldn’t save that");
      take(j); draw();
    } catch (e) {
      p = before; draw();   // the plugin refused — don't show what isn't so
      if (w.__showToast) w.__showToast(/** @type {Error} */ (e).message, "error");
    }
  }

  box.addEventListener("change", (e) => {
    const t = /** @type {any} */ (e.target);
    const k = t && t.dataset && t.dataset.transfer;
    if (k === "homeRoom") save({ homeRoom: t.value });
    else if (k) save({ [k]: !!t.checked });
  });
  // Asked as the pane opens (another device may have changed them), and once now.
  document.addEventListener("click", (e) => {
    const t = /** @type {any} */ (e.target);
    if (t && t.closest && t.closest('[data-pane="playback"].settings-nav-item')) load();
  });
  draw();
  load();
})();
