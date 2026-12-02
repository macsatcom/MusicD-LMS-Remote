// @ts-check
"use strict";
/*
 * backup.js — backup and restore (owner, bug-list item 41: "everything Mallard keeps (settings, its database) backed up
 * by hand or on a schedule (time and weekday), ten kept (the oldest dropped), in the data folder outside the container;
 * restore from any of them; no passphrase; a backup to the phone too"). Rouen's lib/backup.js and Mandarin's Admin/Backup
 * are the models; neither has the schedule, which is new here.
 *
 * A backup is ONE JSON file in data/backups (the data volume, outside the container): every file of the server's own
 * state (STATE: its settings — the Lyrion connection and the API keys too, as asked, no passphrase —, favourites, album
 * edits and merges, Dynamic Playlists, label choices, radio rooms, the play history, Smart Picks) and the rescued covers
 * (artwork/). Never the caches (rebuilt from Lyrion), the logs, nor the Tailscale engine's identity (one node, this
 * machine's). Named mallard-backup-<YYYYMMDD-HHMMSS>-<kind>.json; kinds: manual, scheduled, uploaded (a file brought back
 * from a phone) — ten kept of these together, the oldest dropped — and before (kept just ahead of a restore, three).
 *
 *   GET    /api/backups                 { backups: [{ id, kind, at, bytes }], schedule, keep }
 *   POST   /api/backups                 one now (manual)                          → { ok, backup }
 *   POST   /api/backups/upload          a backup file's bytes, kept as "uploaded"  → { ok, backup }
 *   GET    /api/backups/:id/download    the file itself (to keep on a phone)
 *   DELETE /api/backups/:id
 *   POST   /api/backups/:id/restore     keeps a "before" backup, writes the files back, then restarts (exit 75)
 *   POST   /api/settings/backup         { on, hour, days: [0-6, Sunday 0] } — the schedule
 */
const fs = require("fs");
const path = require("path");

const STATE = ["lms-settings.json", "favourites.json", "album-edits.json", "album-merges.json", "live-playlists.json", "labels-override.json",
  "radio-zones.json", "plays.json", "smart-picks.json", "album-versions.json", "cache/albumart.json",
  // the label merges, Home's picks and the labels found (item 70's audit: mirrored into Lyrion, but missing from every
  // backup — so from the move's — and lost if the move ran before the mirror had sent them)
  "home-picks.json", "cache/labels-merges.json", "cache/labels-cache.json", "bookmarks.json", "tags.json"];   // + the Library's bookmarks (item 82), tags (item 83)
const FOLDERS = ["artwork"];
const KEEP = 10, KEEP_BEFORE = 3;
const KINDS = ["manual", "scheduled", "uploaded", "before"];
const ID_RE = /^mallard-backup-(\d{8}-\d{6})(?:-(\d+))?-(manual|scheduled|uploaded|before)$/;
const APP = "musicd-lms-remote";

/** The default schedule: off, 03:00, every day. */
const DEFAULT_SCHEDULE = { on: false, hour: 3, days: [0, 1, 2, 3, 4, 5, 6] };

/** A schedule as stored or asked for, made sound. @param {any} s */
function scheduleOf(s) {
  const o = s && typeof s === "object" ? s : {};
  const hour = Number.isInteger(o.hour) && o.hour >= 0 && o.hour <= 23 ? o.hour : DEFAULT_SCHEDULE.hour;
  const days = Array.isArray(o.days) ? [...new Set(o.days.filter((/** @type {any} */ d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : DEFAULT_SCHEDULE.days;
  return { on: o.on === true, hour, days };
}

/** Whether a scheduled backup is due at [now], the last one made on [last] (YYYY-MM-DD). @param {any} schedule @param {Date} now @param {string|null} last */
function due(schedule, now, last) {
  const s = scheduleOf(schedule);
  if (!s.on || !s.days.includes(now.getDay()) || now.getHours() < s.hour) return false;
  return last !== dayOf(now);
}
const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");
const dayOf = (/** @type {Date} */ d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const stamp = (/** @type {Date} */ d) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());

/**
 * @param {{ dataDir: string, version: string, log: any, now?: () => Date }} o
 */
function makeBackups(o) {
  const dir = path.join(o.dataDir, "backups");
  const now = o.now || (() => new Date());

  /** Every kept backup, newest first. @returns {{ id: string, kind: string, at: string, bytes: number }[]} */
  function list() {
    /** @type {string[]} */ let names;
    try { names = fs.readdirSync(dir); } catch (e) { return []; }
    return names.filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5)).filter((id) => ID_RE.test(id)).map((id) => {
      const m = /** @type {RegExpExecArray} */ (ID_RE.exec(id));
      const s = m[1];
      let bytes = 0;
      try { bytes = fs.statSync(path.join(dir, id + ".json")).size; } catch (e) { /* gone meanwhile */ }
      return { id, kind: m[3], at: s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8) + "T" + s.slice(9, 11) + ":" + s.slice(11, 13) + ":" + s.slice(13, 15), bytes, n: Number(m[2] || 0) };
    }).sort((a, b) => (a.at === b.at ? b.n - a.n || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.at < b.at ? 1 : -1)).map(({ n, ...b }) => b);   // a full tie by name, never the disk's order
  }

  /** Ten of the ordinary kinds, three "before": the oldest dropped. */
  function prune() {
    const all = list();
    const drop = all.filter((b) => b.kind !== "before").slice(KEEP).concat(all.filter((b) => b.kind === "before").slice(KEEP_BEFORE));
    for (const b of drop) { try { fs.rmSync(path.join(dir, b.id + ".json"), { force: true }); } catch (e) { o.log.warn("backup: couldn't drop " + b.id); } }
  }

  /** The state as one object: each STATE file (parsed), each FOLDERS file (base64). */
  function snapshot(/** @type {string} */ kind) {
    /** @type {Record<string, any>} */ const files = {};
    for (const rel of STATE) {
      try { files[rel] = JSON.parse(fs.readFileSync(path.join(o.dataDir, rel), "utf8")); } catch (e) { /* not there: nothing kept of it yet */ }
    }
    /** @type {Record<string, Record<string, string>>} */ const folders = {};
    for (const f of FOLDERS) {
      const at = path.join(o.dataDir, f);
      /** @type {string[]} */ let names;
      try { names = fs.readdirSync(at); } catch (e) { continue; }
      folders[f] = {};
      for (const n of names) {
        const p = path.join(at, n);
        try { if (fs.statSync(p).isFile()) folders[f][n] = fs.readFileSync(p).toString("base64"); } catch (e) { /* gone meanwhile */ }
      }
    }
    return { app: APP, format: 1, version: o.version, kind, made: now().toISOString(), files, folders };
  }

  /** A new id for [kind] now (a second in the same second gets -1, -2…). @param {string} kind */
  function newId(kind) {
    const base = "mallard-backup-" + stamp(now());
    let id = base + "-" + kind;
    for (let n = 1; fs.existsSync(path.join(dir, id + ".json")); n++) id = base + "-" + n + "-" + kind;
    return id;
  }

  /** Write [body] (a backup object) as a new [kind] backup; the oldest dropped. @param {string} kind @param {any} body */
  function keep(kind, body) {
    fs.mkdirSync(dir, { recursive: true });
    const id = newId(kind);
    const file = path.join(dir, id + ".json"), tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(body));
    fs.renameSync(tmp, file);   // never a half-written backup
    prune();
    return /** @type {any} */ (list().find((b) => b.id === id));
  }

  /** A backup now. @param {"manual"|"scheduled"|"before"} kind */
  const make = (kind) => keep(kind, snapshot(kind));

  /** A backup file brought back (a phone's): checked it is one of ours, then kept as "uploaded". @param {any} bytes its bytes (or already read) */
  function upload(bytes) {
    let body;
    try { body = typeof bytes === "object" && !Buffer.isBuffer(bytes) ? bytes : JSON.parse(String(bytes)); } catch (e) { throw Object.assign(new Error("That isn't a backup file"), { status: 400 }); }
    if (!body || body.app !== APP || body.format !== 1 || typeof body.files !== "object") throw Object.assign(new Error("That isn't a backup of this server"), { status: 400 });
    return keep("uploaded", body);
  }

  /** The path of backup [id], or null for one that isn't kept (or an id that isn't a backup's). @param {string} id */
  function fileOf(id) {
    if (!ID_RE.test(String(id))) return null;
    const p = path.join(dir, id + ".json");
    return fs.existsSync(p) ? p : null;
  }

  /**
   * Backup [id] put back: a "before" backup first, then each of its files written over what is there (atomically), the
   * covers added back. Files it hasn't are left as they are. Returns what was written.
   * @param {string} id
   */
  function restore(id) {
    const p = fileOf(id);
    if (!p) throw Object.assign(new Error("That backup isn't kept any more"), { status: 404 });
    const body = JSON.parse(fs.readFileSync(p, "utf8"));
    if (!body || body.app !== APP || typeof body.files !== "object") throw Object.assign(new Error("That isn't a backup of this server"), { status: 400 });
    make("before");
    let written = 0;
    for (const rel of STATE) {
      if (!(rel in body.files)) continue;
      const to = path.join(o.dataDir, rel), tmp = to + ".restore";
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(body.files[rel], null, 2));
      fs.renameSync(tmp, to);
      written++;
    }
    for (const f of FOLDERS) {
      const files = body.folders && body.folders[f];
      if (!files || typeof files !== "object") continue;
      const at = path.join(o.dataDir, f);
      fs.mkdirSync(at, { recursive: true });
      for (const [n, b64] of Object.entries(files)) {
        if (n !== path.basename(n) || n.startsWith(".")) continue;   // a name, never a path
        fs.writeFileSync(path.join(at, n), Buffer.from(String(b64), "base64"));
        written++;
      }
    }
    o.log.info(`backup: restored ${id} (${written} files)`);
    return written;
  }

  function remove(/** @type {string} */ id) { const p = fileOf(id); if (!p) return false; fs.rmSync(p, { force: true }); return true; }

  return { list, make, upload, restore, remove, fileOf, snapshot, dir };
}

/**
 * The routes and the schedule's clock (every 10 minutes; once a scheduled day's hour is reached).
 * @param {any} app @param {ReturnType<typeof makeBackups>} b
 * @param {{ load: () => any, save: (patch: any) => void, raw: any, restart: () => void, log: any, now?: () => Date }} deps
 */
function mountBackups(app, b, deps) {
  const now = deps.now || (() => new Date());
  const schedule = () => scheduleOf(deps.load().backupSchedule);
  /** @param {any} res @param {any} e */
  const fail = (res, e) => { const err = /** @type {any} */ (e); deps.log.warn("backup:", err && err.message); res.status(err && err.status ? err.status : 500).json({ error: (err && err.message) || "Couldn't do that" }); };

  app.get("/api/backups", (/** @type {any} */ req, /** @type {any} */ res) => res.json({ backups: b.list(), schedule: schedule(), keep: KEEP }));
  app.post("/api/backups", (/** @type {any} */ req, /** @type {any} */ res) => { try { res.json({ ok: true, backup: b.make("manual") }); } catch (e) { fail(res, e); } });
  app.post("/api/backups/upload", deps.raw, (/** @type {any} */ req, /** @type {any} */ res) => { try { res.json({ ok: true, backup: b.upload(req.body) }); } catch (e) { fail(res, e); } });
  app.get("/api/backups/:id/download", (/** @type {any} */ req, /** @type {any} */ res) => {
    const p = b.fileOf(req.params.id);
    if (!p) return res.status(404).json({ error: "That backup isn't kept any more" });
    res.download(p, req.params.id + ".json");
  });
  app.delete("/api/backups/:id", (/** @type {any} */ req, /** @type {any} */ res) => res.json({ ok: b.remove(req.params.id) }));
  app.post("/api/backups/:id/restore", (/** @type {any} */ req, /** @type {any} */ res) => {
    try {
      const written = b.restore(req.params.id);
      res.json({ ok: true, written, restarting: true });
      setTimeout(deps.restart, 500);   // every part of the server reads its files afresh
    } catch (e) { fail(res, e); }
  });
  app.post("/api/settings/backup", (/** @type {any} */ req, /** @type {any} */ res) => {
    const s = scheduleOf({ ...schedule(), ...(req.body || {}) });
    deps.save({ backupSchedule: s });
    res.json({ ok: true, schedule: s });
  });

  const t = setInterval(() => {
    try {
      const at = now();
      if (!due(deps.load().backupSchedule, at, deps.load().backupLast || null)) return;
      deps.save({ backupLast: dayOf(at) });
      const made = b.make("scheduled");
      deps.log.info("backup: scheduled " + made.id);
    } catch (e) { deps.log.warn("backup: the scheduled one failed:", /** @type {Error} */ (e).message); }
  }, 10 * 60 * 1000);
  if (t.unref) t.unref();
  return t;
}

module.exports = { makeBackups, mountBackups, scheduleOf, due, STATE, KEEP, KINDS };
