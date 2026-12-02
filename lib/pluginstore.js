// @ts-check
"use strict";
/*
 * pluginstore.js — YOUR DATA KEPT IN LYRION (owner, bug-list item 70: Step 2 of "Mallard without Docker"). The server's
 * state files are mirrored, as they are, into the Mallard plugin's own database (helper 1.4.0, `mallard store`,
 * lms-plugin/MallardHelper/Store.pm), so they live with Lyrion and a new container takes them back from it. The files
 * stay the server's working copy — every module reads and writes them as before — and this keeps the two in step:
 *   - every TICK, a file whose content changed since it was last in step is PUSHED (written over the revision it was
 *     read at: a newer copy in Lyrion is never overwritten — it is a conflict, settled below);
 *   - on connecting, and whenever a revision in Lyrion moves, each document is compared: in Lyrion only (a new
 *     container, an empty data/) → PULLED; changed there and not here → pulled; changed in both → Lyrion's wins. A pull
 *     writes the file atomically and RESTARTS the server (exit 75, as a restored backup does: the modules hold their
 *     files in memory). Nothing is ever thrown away — the copy that loses is kept in data/plugin-sync/ first.
 *   - the first time, a file here and a different one in Lyrion: this one wins (it is the one in use), unless this file
 *     was made since the server started (a module's empty default) — then Lyrion's.
 * NEVER MIRRORED: secrets and this machine's own settings (`lms-settings.json`'s LMS login and address, API keys: KEEP),
 * caches, logs, backups, Tailscale's identity; rescued covers and label logos (binary; they move with Step 5).
 * In step = data/plugin-sync.json: per document, the revision and content hash last agreed.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

/** Document name → its file under data/. */
const DOCS = {
  settings: "lms-settings.json", favourites: "favourites.json", "album-edits": "album-edits.json", "album-merges": "album-merges.json",
  "album-versions": "album-versions.json", "live-playlists": "live-playlists.json", "radio-zones": "radio-zones.json", plays: "plays.json",
  "smart-picks": "smart-picks.json", "home-picks": "home-picks.json", "labels-override": "labels-override.json", "labels-merges": "cache/labels-merges.json",
  bookmarks: "bookmarks.json",   // the Library's bookmarks (item 82)
  tags: "tags.json",   // Mallard's own tags on albums (item 83)
  "labels-cache": "cache/labels-cache.json",   // the labels found (item 70: the plugin shows the same labels, and they survive the move to Lyrion)
};
/** Nothing in it: {}, [], or only empty lists and objects (a module's default). @param {any} j @returns {boolean} */
function empty(j) {
  if (j == null) return true;
  if (Array.isArray(j)) return j.length === 0;
  if (typeof j === "object") return Object.values(j).every((v) => v !== null && typeof v === "object" && empty(v));
  return false;
}

/** Settings that stay on this machine: its way to Lyrion, and secrets. */
const KEEP = ["host", "port", "username", "password", "discogsToken", "fanartKey", "youtubeKey", "backupLast"];
const TICK_MS = 15000;

/**
 * @param {{ dataDir: string, lms: () => ({ request: (p: string, c: any[]) => Promise<any> } | null), log: any,
 *   restart: () => void, now?: () => number, startedAt?: number }} o
 */
function makePluginStore(o) {
  const now = o.now || Date.now;
  const startedAt = o.startedAt || now();
  const SYNC = path.join(o.dataDir, "plugin-sync.json");
  const ASIDE = path.join(o.dataDir, "plugin-sync");
  /** @type {Record<string, { rev: number, hash: string }>} */
  let synced = {};
  try { synced = JSON.parse(fs.readFileSync(SYNC, "utf8")).docs || {}; } catch (e) { synced = {}; }
  let busy = false;
  /** @type {boolean|null} */ let has = null;

  const file = (/** @type {string} */ name) => path.join(o.dataDir, DOCS[/** @type {keyof typeof DOCS} */ (name)]);
  const hash = (/** @type {string} */ s) => crypto.createHash("sha1").update(s).digest("hex");
  const save = () => {
    fs.mkdirSync(o.dataDir, { recursive: true });
    fs.writeFileSync(SYNC + ".tmp", JSON.stringify({ docs: synced }));
    fs.renameSync(SYNC + ".tmp", SYNC);
  };
  /** A copy kept before it loses. @param {string} name @param {string} which @param {string} text */
  const aside = (name, which, text) => {
    fs.mkdirSync(ASIDE, { recursive: true });
    fs.writeFileSync(path.join(ASIDE, `${name}.${which}.${new Date(now()).toISOString().replace(/[:.]/g, "-")}.json`), text);
  };

  /** This machine's copy as it is mirrored (settings without what stays here); null: none, or half-written. @param {string} name */
  function local(name) {
    let text;
    try { text = fs.readFileSync(file(name), "utf8"); } catch (e) { return null; }
    let j;
    try { j = JSON.parse(text); } catch (e) { return undefined; }   // being written: next time
    if (name === "settings" && j && typeof j === "object") for (const k of KEEP) delete j[k];
    const born = (() => { try { return fs.statSync(file(name)).birthtimeMs || 0; } catch (e) { return 0; } })();   // 0 where the filesystem doesn't say
    // COMPACT, whatever the file's layout: Lyrion reads a tagged param only up to a line break (Request.pm /([^:]+):(.*)/),
    // so a file written with JSON.stringify(x, null, 2) was refused as "not JSON"; and so the same data is the same text
    return { text: JSON.stringify(j), fresh: empty(j) || born >= startedAt };
  }

  /** Lyrion's copy written here, atomically (settings: what stays here kept). @param {string} name @param {string} text */
  function writeLocal(name, text) {
    let out = text;
    if (name === "settings") {
      /** @type {any} */ const mine = (() => { try { return JSON.parse(fs.readFileSync(file(name), "utf8")); } catch (e) { return {}; } })();
      const j = JSON.parse(text);
      for (const k of KEEP) if (mine[k] !== undefined) j[k] = mine[k];
      out = JSON.stringify(j, null, 2);
    }
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.writeFileSync(file(name) + ".pull", out);
    fs.renameSync(file(name) + ".pull", file(name));
  }

  /** @param {any[]} cmd */
  const ask = async (cmd) => { const l = o.lms(); if (!l) throw new Error("not connected"); return l.request("", cmd); };

  /** One document set in step; true when Lyrion's copy was written here (the server must restart). @param {string} name @param {{ rev: number, value?: string }} remote */
  async function settle(name, remote) {
    const mine = local(name);
    if (mine === undefined) return false;   // half-written here: next tick
    const s = synced[name];
    const push = async (/** @type {number} */ rev) => {
      const r = await ask(["mallard", "store", "set", "name:" + name, "rev:" + rev, "value:" + /** @type {any} */ (mine).text]);
      if (r && r.conflict) return "conflict";
      if (r && r.error) throw new Error(r.error);
      synced[name] = { rev: Number(r.rev), hash: hash(/** @type {any} */ (mine).text) };
      return "pushed";
    };
    const pull = () => {
      if (mine) aside(name, "here", mine.text);
      writeLocal(name, /** @type {string} */ (remote.value));
      synced[name] = { rev: remote.rev, hash: hash(/** @type {string} */ (remote.value)) };
      o.log.info(`plugin store: ${name} taken from Lyrion (revision ${remote.rev})`);
      return true;
    };
    if (!remote.rev) { if (mine && (await push(0)) === "pushed") o.log.info(`plugin store: ${name} kept in Lyrion`); return false; }
    if (!mine) return pull();
    const mineHash = hash(mine.text);
    if (!s) {   // the first time with this plugin
      if (mineHash === hash(/** @type {string} */ (remote.value))) { synced[name] = { rev: remote.rev, hash: mineHash }; return false; }
      if (mine.fresh) return pull();   // empty, or made since start-up (a module's default): Lyrion's is the real one
      aside(name, "lyrion", /** @type {string} */ (remote.value));
      await push(remote.rev);
      return false;
    }
    const changedHere = mineHash !== s.hash, changedThere = remote.rev !== s.rev;
    if (changedThere) return pull();   // Lyrion's wins (if both changed, this copy is kept aside by pull)
    if (changedHere) await push(s.rev);
    return false;
  }

  /** Everything compared with Lyrion; restarts when Lyrion's copies were written here. */
  async function sync() {
    const list = await ask(["mallard", "store", "list"]);
    if (!list || list.error) throw new Error((list && list.error) || "no answer");
    /** @type {Record<string, number>} */ const revs = {};
    for (const d of list.docs_loop || []) revs[d.name] = Number(d.rev);
    let pulled = false;
    for (const name of Object.keys(DOCS)) {
      const s = synced[name], rev = revs[name] || 0;
      const mine = local(name);
      const quiet = s && rev === s.rev && mine && hash(mine.text) === s.hash;
      if (quiet || (!rev && !mine)) continue;   // in step, or nowhere
      const remote = rev ? await ask(["mallard", "store", "get", "name:" + name]) : { rev: 0 };
      if (!remote || remote.error) throw new Error((remote && remote.error) || "no answer");
      if (await settle(name, { rev: Number(remote.rev) || 0, value: remote.value })) pulled = true;
    }
    save();
    if (pulled) { o.log.info("plugin store: restarting to load what was taken from Lyrion"); o.restart(); }
    return pulled;
  }

  /** One tick: only once the helper has the store (asked again after a reconnect). */
  async function tick() {
    if (busy || !o.lms()) return;
    busy = true;
    try {
      if (has === null) has = await ask(["can", "mallard", "store", "list", "?"]).then((r) => Number(r && r._can) === 1, () => null);
      if (has) await sync();
    } catch (e) { o.log.debug("plugin store:", /** @type {Error} */ (e).message); }
    finally { busy = false; }
  }

  /** @type {NodeJS.Timeout|null} */ let timer = null;
  made.push({ reset: () => { has = null; } });
  return {
    tick, sync,
    start() { if (!timer) { timer = setInterval(tick, TICK_MS); if (timer.unref) timer.unref(); setTimeout(tick, 1500).unref(); } },
    /** Lyrion reconnected (or changed its plugins): ask again whether the helper has the store. */
    reset() { has = null; },
  };
}

/** @type {{ reset: () => void }[]} */ const made = [];
/** Lyrion reconnected or changed its plugins: every store asks again whether the helper has it. */
function resetAll() { for (const m of made) m.reset(); }

module.exports = { makePluginStore, resetAll, DOCS, KEEP, empty };
