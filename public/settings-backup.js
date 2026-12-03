// @ts-check
/*
 * settings-backup.js — Settings → Backup & restore (owner, bug-list items 41 and 158, its own page under Appearance; lib/backup.js; Mallard's SettingsBackup.kt):
 * Back up now; a schedule (on, its hour, its weekdays); the backups kept on the server (ten, newest first), each to
 * download (a copy on this phone or computer), restore or delete; and Restore from a file kept elsewhere. A restore
 * asks first, then the server restarts, and the page reloads once it answers again.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
  const block = $("backup-block");
  if (!block) return;
  const toast = (/** @type {string} */ m, /** @type {boolean} */ bad = false) => { if (w.__showToast) w.__showToast(m, bad ? "error" : undefined); };
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const KIND = /** @type {Record<string, string>} */ ({ manual: "By hand", scheduled: "Scheduled", uploaded: "From a file", before: "Before a restore" });
  /** @type {{ on: boolean, hour: number, days: number[] }} */ let sched = { on: false, hour: 3, days: [0, 1, 2, 3, 4, 5, 6] };

  for (let h = 0; h < 24; h++) { const o = document.createElement("option"); o.value = String(h); o.textContent = String(h).padStart(2, "0") + ":00"; $("backup-hour").appendChild(o); }
  const dayBtns = DAYS.map((d, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "backup-day"; b.textContent = d; b.dataset.day = String(i);
    b.addEventListener("click", () => { const on = sched.days.includes(i); save({ days: on ? sched.days.filter((x) => x !== i) : sched.days.concat(i) }); });
    $("backup-days").appendChild(b); return b;
  });

  async function call(/** @type {string} */ url, /** @type {any} */ opts) {
    const r = await fetch(url, opts);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
    return j;
  }
  function paint() {
    $("backup-sched").checked = sched.on;
    $("backup-hour").value = String(sched.hour);
    $("backup-when").classList.toggle("hidden", !sched.on); $("backup-days").classList.toggle("hidden", !sched.on);
    dayBtns.forEach((b, i) => b.classList.toggle("is-on", sched.days.includes(i)));
  }
  async function save(/** @type {any} */ patch) {
    try { sched = (await call("/api/settings/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...sched, ...patch }) })).schedule; paint(); }
    catch (e) { toast(/** @type {Error} */ (e).message, true); }
  }
  const when = (/** @type {string} */ at) => { const d = new Date(at); return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) + ", " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); };
  const size = (/** @type {number} */ n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

  async function load() {
    try {
      const j = await call("/api/backups", { cache: "no-store" });
      sched = j.schedule; paint();
      const list = $("backup-list"); list.textContent = "";
      if (!j.backups.length) { const n = document.createElement("div"); n.className = "settings-note"; n.textContent = "No backups yet."; list.appendChild(n); return; }
      for (const b of j.backups) {
        const row = document.createElement("div"); row.className = "backup-row";
        const words = document.createElement("div"); words.className = "backup-words";
        const t = document.createElement("div"); t.className = "backup-when"; t.textContent = when(b.at);
        const s = document.createElement("div"); s.className = "backup-sub"; s.textContent = (KIND[b.kind] || b.kind) + " · " + size(b.bytes);
        words.append(t, s);
        const dl = document.createElement("a"); dl.className = "settings-update-btn"; dl.textContent = "Download"; dl.href = "/api/backups/" + encodeURIComponent(b.id) + "/download"; dl.download = b.id + ".json";
        const rs = document.createElement("button"); rs.type = "button"; rs.className = "settings-update-btn"; rs.textContent = "Restore"; rs.addEventListener("click", () => restore(b.id, when(b.at)));
        const del = document.createElement("button"); del.type = "button"; del.className = "backup-del"; del.textContent = "✕"; del.setAttribute("aria-label", "Delete this backup");
        del.addEventListener("click", async () => { if (!confirm("Delete the backup of " + when(b.at) + "?")) return; try { await call("/api/backups/" + encodeURIComponent(b.id), { method: "DELETE" }); load(); } catch (e) { toast(/** @type {Error} */ (e).message, true); } });
        row.append(words, dl, rs, del); list.appendChild(row);
      }
    } catch (e) { /* the server away: what's shown stays */ }
  }
  async function restore(/** @type {string} */ id, /** @type {string} */ name) {
    if (!confirm("Restore the backup of " + name + "? Everything it holds replaces what the server has now (a copy of how things are is kept first), then the server restarts.")) return;
    try {
      await call("/api/backups/" + encodeURIComponent(id) + "/restore", { method: "POST" });
      toast("Restored — the server is restarting");
      // the page again once the server answers
      const back = async () => { try { if ((await fetch("/api/status", { cache: "no-store" })).ok) return location.reload(); } catch (e) { /* not yet */ } setTimeout(back, 2000); };
      setTimeout(back, 4000);
    } catch (e) { toast(/** @type {Error} */ (e).message, true); }
  }

  $("backup-now").addEventListener("click", async () => {
    const b = $("backup-now"); b.disabled = true;
    try { await call("/api/backups", { method: "POST" }); toast("Backed up"); load(); } catch (e) { toast(/** @type {Error} */ (e).message, true); } finally { b.disabled = false; }
  });
  $("backup-sched").addEventListener("change", () => save({ on: $("backup-sched").checked }));
  $("backup-hour").addEventListener("change", () => save({ hour: Number($("backup-hour").value) }));
  $("backup-file").addEventListener("change", async () => {
    const f = $("backup-file").files[0]; $("backup-file").value = "";
    if (!f) return;
    try {
      const j = await call("/api/backups/upload", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: await f.arrayBuffer() });
      await load();
      restore(j.backup.id, "“" + f.name + "”");
    } catch (e) { toast(/** @type {Error} */ (e).message, true); }
  });
  // read as Settings → System opens
  document.addEventListener("click", (e) => { const t = /** @type {HTMLElement} */ (e.target); if (t.closest && t.closest('[data-pane="backup"].settings-nav-item')) load(); });
  load();
})();
