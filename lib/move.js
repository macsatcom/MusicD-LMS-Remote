// @ts-check
"use strict";
/*
 * move.js — THE MOVE to Lyrion (bug-list item 70, Step 80; owner, 1 Dec: "when a user updates it has to be seamless …
 * it will move over their Tailscale and existing data", then the server retires). Run by launcher.js with the app
 * STOPPED (data/move-requested), so its Tailscale engine and its store mirroring are off and nothing writes underneath:
 *   1. Lyrion runs Mallard's plugin, new enough (`mallard version`) — else nothing is touched (needs_plugin);
 *   2. the store's mirror window passes (the plugin holds its writes while a server listed it in the last 60 s);
 *   3. everything the server keeps, as ONE backup (lib/backup.js: state files and covers; never the caches or the
 *      Tailscale identity), uploaded to the plugin and restored there (Backup.pm reads the server's format; the server's
 *      secrets stay behind: KEEP);
 *   4. the Tailscale node (data/tailscale) handed over (POST /mallard/api/tailscale/identity), so Lyrion is the same
 *      machine on the tailnet and Mallard's away address keeps working;
 *   5. data/moved.json written: from then on launcher.js runs lib/retired.js, never the app.
 * Any step failing writes data/move-status.json { ok: false, step, error } and the app comes back as it was.
 */
const fs = require("fs");
const path = require("path");
const http = require("http");

/** The plugin version that can take a move (Tailscale node hand-over: helper 1.4.59). */
const MIN_PLUGIN = "1.4.59";
/** The plugin's mirror window (Store.pm mirrored: listed within 60 s), and a margin. */
const MIRROR_WAIT_MS = 65000;
/** Files of the engine's folder not worth moving (its logs, which can be large). */
const SKIP = /(^|\/)(logs?|.*\.log(\.\d+)?)$/i;

/** Whether version [a] is at least [b] (dotted numbers). @param {string} a @param {string} b */
function atLeast(a, b) {
  const x = String(a || "").split(".").map((n) => parseInt(n, 10) || 0), y = String(b).split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return true;
}

/** The Lyrion the server talks to, as index.js reads it (env first, then data/lms-settings.json). @param {string} dataDir */
function lyrionOf(dataDir) {
  /** @type {any} */ let s = {};
  try { s = JSON.parse(fs.readFileSync(path.join(dataDir, "lms-settings.json"), "utf8")) || {}; } catch (e) { /* none */ }
  const host = process.env.LMS_HOST || s.host || null;
  if (!host) return null;
  return { host: String(host), port: Number(process.env.LMS_PORT || s.port) || 9000, username: process.env.LMS_USER || s.username || null, password: process.env.LMS_PASS || s.password || null };
}

/** The address apps use for [l]: http://host:port. @param {{ host: string, port: number }} l */
const baseOf = (l) => `http://${/:/.test(l.host) && !/^\[/.test(l.host) ? "[" + l.host + "]" : l.host}:${l.port}`;

/**
 * A request to Lyrion: JSON in, the answer's status and JSON (or text) out.
 * @param {any} l @param {string} method @param {string} p @param {any} [body] @param {number} [ms]
 * @returns {Promise<{ status: number, json: any }>}
 */
function ask(l, method, p, body, ms = 60000) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
    /** @type {Record<string, string|number>} */
    const headers = { Connection: "close" };
    if (data) { headers["Content-Type"] = "application/json"; headers["Content-Length"] = data.length; }
    if (l.username) headers.Authorization = "Basic " + Buffer.from(l.username + ":" + (l.password || "")).toString("base64");
    const req = http.request({ host: l.host, port: l.port, path: p, method, headers, timeout: ms, agent: false }, (res) => {
      const chunks = /** @type {Buffer[]} */ ([]);
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let json;
        try { json = JSON.parse(text); } catch (e) { json = { text }; }
        resolve({ status: res.statusCode || 0, json });
      });
    });
    req.on("timeout", () => { req.destroy(new Error("Lyrion didn't answer")); });
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

/** The plugin's version as Lyrion runs it (`mallard version`), or null when it isn't there. @param {any} l */
async function pluginVersion(l) {
  try {
    const r = await ask(l, "POST", "/jsonrpc.js", { id: 1, method: "slim.request", params: ["", ["mallard", "version"]] }, 10000);
    const v = r.status === 200 && r.json && r.json.result ? r.json.result.version : null;
    return v ? String(v) : null;
  } catch (e) { return null; }
}

/** Every file of the engine's folder [dir] to move, { name: base64 }, its logs left behind. @param {string} dir */
function identityFiles(dir) {
  /** @type {Record<string, string>} */
  const out = {};
  const walk = (/** @type {string} */ d, /** @type {string} */ rel) => {
    /** @type {string[]} */
    let names;
    try { names = fs.readdirSync(d); } catch (e) { return; }
    for (const n of names.sort()) {
      const p = path.join(d, n), r = rel ? rel + "/" + n : n;
      if (SKIP.test(r)) continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p, r);
      else if (st.isFile() && st.size < 5 * 1024 * 1024) out[r] = fs.readFileSync(p).toString("base64");
    }
  };
  walk(dir, "");
  return out;
}

/**
 * The move. Resolves { ok, to?, step?, error?, tailscale? }; writes data/moved.json on success, data/move-status.json on
 * a failure (and on success too, for the apps to read).
 * @param {{ dataDir: string, version: string, log?: (...a: any[]) => void, wait?: (ms: number) => Promise<void>,
 *   backups?: ReturnType<typeof import("./backup").makeBackups>, hostname?: string }} o
 */
async function move(o) {
  const log = o.log || (() => {});
  const wait = o.wait || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const status = (/** @type {any} */ s) => { try { fs.writeFileSync(path.join(o.dataDir, "move-status.json"), JSON.stringify({ ...s, at: new Date().toISOString() })); } catch (e) { /* the data folder */ } return s; };
  const fail = (/** @type {string} */ step, /** @type {string} */ error) => { log(`move: ${step}: ${error}`); return status({ ok: false, step, error }); };
  const l = lyrionOf(o.dataDir);
  if (!l) return fail("lyrion", "this server doesn't know its Lyrion yet");
  const v = await pluginVersion(l);
  if (!v || !atLeast(v, MIN_PLUGIN)) return fail("needs_plugin", v ? `Lyrion runs Mallard ${v}: ${MIN_PLUGIN} or newer is needed` : "Lyrion doesn't run Mallard's plugin yet");
  log(`move: Lyrion at ${baseOf(l)} runs Mallard ${v}; waiting for the store to be the plugin's (${Math.round(MIRROR_WAIT_MS / 1000)} s)`);
  await wait(MIRROR_WAIT_MS);

  // everything the server keeps, as one backup, restored into the plugin
  const backups = o.backups || require("./backup").makeBackups({ dataDir: o.dataDir, version: o.version, log: { info: log, warn: log, debug: () => {} } });
  const made = backups.make("manual");
  const file = made && backups.fileOf(made.id);
  if (!file) return fail("backup", "the backup couldn't be made");
  let r;
  try { r = await ask(l, "POST", "/mallard/api/backups/upload", fs.readFileSync(file, "utf8"), 120000); } catch (e) { return fail("backup", "Lyrion didn't take the backup: " + /** @type {Error} */ (e).message); }
  const id = r.json && r.json.backup && r.json.backup.id;
  if (r.status !== 200 || !id) return fail("backup", "Lyrion didn't take the backup: " + ((r.json && r.json.error) || "HTTP " + r.status));
  try { r = await ask(l, "POST", `/mallard/api/backups/${encodeURIComponent(id)}/restore`, {}, 120000); } catch (e) { return fail("restore", /** @type {Error} */ (e).message); }
  if (r.status !== 200 || !(r.json && r.json.ok)) return fail("restore", (r.json && r.json.error) || "HTTP " + r.status);
  log(`move: everything restored in Lyrion (${r.json.written || 0} files)`);

  // the Tailscale node, when the server had one
  let tailscale = "none";
  const files = identityFiles(path.join(o.dataDir, "tailscale"));
  if (Object.keys(files).length) {
    try {
      r = await ask(l, "POST", "/mallard/api/tailscale/identity", { hostname: o.hostname || process.env.TS_HOSTNAME || "musicd-lms", files }, 60000);
      tailscale = r.status === 200 ? "moved" : "kept: " + ((r.json && r.json.error) || "HTTP " + r.status);
    } catch (e) { tailscale = "kept: " + /** @type {Error} */ (e).message; }
    log(`move: Tailscale ${tailscale}`);
  }

  const to = baseOf(l);
  fs.writeFileSync(path.join(o.dataDir, "moved.json"), JSON.stringify({ to, at: new Date().toISOString(), version: o.version, plugin: v, tailscale }, null, 2));
  log(`move: done — Mallard now runs in Lyrion at ${to}; this server retires`);
  return status({ ok: true, to, tailscale });
}

module.exports = { move, atLeast, lyrionOf, baseOf, identityFiles, pluginVersion, MIN_PLUGIN, MIRROR_WAIT_MS };
