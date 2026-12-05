// @ts-check
"use strict";
/*
 * lmshelper.js — Mallard's own small Lyrion plugin, "Mallard helper" (owner, bug-list item 59: "a Mallard helper plugin
 * … although it may mean doing things twice"). Lyrion's JSON-RPC can't say what the Qobuz and TIDAL plugins keep; the
 * helper (lms-plugin/MallardHelper, Perl) asks their own code, read-only (the owner's rule: other plugins are never
 * changed), under its own word: `mallard favorites service:qobuz|tidal` answers the account's favourite albums WITH their
 * ids, where the menus give names only (item 58: the favourites walked through menus, slow and fragile).
 *
 * THIS SERVER IS ITS REPOSITORY: no release to cut, always the plugin that goes with this server. It packs the folder
 * into a zip once (deterministic: the same files give the same sha1, which LMS checks) and serves
 *   GET /lms-helper/repo.xml           LMS's repository file (lib/lmsplugins.js reposForm adds it, on the person's tap)
 *   GET /lms-helper/MallardHelper.zip  the plugin
 *   GET /api/lms/helper                { repo, installed, version, running, update, offered, behind, added, waiting } — the
 *                                      repository's address as LMS can reach it, for the apps' Plugins → Repositories row
 * UPDATE IS WHAT LYRION OFFERS (item 68): `update` only when Lyrion's own plugin page lists one (its repositories are what
 * it installs from — the website follows main, so a :dev server can be ahead of it); `behind` when it runs an older one
 * than this server's, `added` whether this server's repository is in Lyrion's list (adding it offers the newer one).
 * LMS fetches from the address the app reached this server at (the LAN one at home); away, over the tailnet, that is a
 * loopback or tailnet address LMS can't use, so the server's own address on its way to LMS is used instead.
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");
const net = require("net");

const DIR = path.join(__dirname, "..", "lms-plugin", "MallardHelper");
const NAME = "MallardHelper";
/** The fixed public address (owner): the project's own website serves the same zip (docs/helper, `npm run helper:pack`). */
const PUBLIC = { repo: "https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml", zip: "https://meltface-80.github.io/MusicD-LMS-Remote/helper/MallardHelper.zip" };
/** The TEST channel (owner): every push to dev that changes the plugin publishes it as a TEST BUILD of install.xml's
 *  version, which is the NEXT release's (owner, 5 Dec: "test builds of the plugin should have a tx so we aren't burning
 *  through release numbers"): 1.6.66t1, t2 … — Lyrion orders a "tN" welded to the last number below that version and in
 *  N's order (`lyrionOrder`), where a "-tN" is nothing to it. On the rolling pre-release `mallard-helper-test`
 *  (.github/workflows/helper-test.yml, tools/helper-pack.js testBuild) — one fixed address Lyrion follows dev by. */
const TEST = { repo: "https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-helper-test/repo.xml", zip: "https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-helper-test/MallardHelper.zip" };

/** CRC-32 as zip needs it (zlib's own where Node has it). @param {Buffer} b */
function crc32(b) {
  const z = /** @type {any} */ (zlib);
  if (typeof z.crc32 === "function") return z.crc32(b) >>> 0;
  let c = ~0;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}

/**
 * A zip of [files] ({ name, data }), deflated, every file dated from [version] (`stampOf`): the same files of the same
 * version always make the same bytes, and a new version brings new dates — Lyrion re-reads a plugin's strings only when a
 * strings file's date changes (item 71: one fixed date left 1.4.1's new name unread). A file marked [exec] (the plugin's own
 * programs, Bin/…: its opusenc) is written as made on Unix with mode 0755, which Lyrion's unzip (Archive::Zip) sets on
 * it; every other entry is written as before.
 * @param {{ name: string, data: Buffer, exec?: boolean }[]} files @param {string} [version] @returns {Buffer}
 */
function zip(files, version) {
  const { time, date } = stampOf(version || "0");
  /** @type {Buffer[]} */ const parts = []; /** @type {Buffer[]} */ const central = [];
  let at = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8"), packed = zlib.deflateRawSync(f.data, { level: 9 }), crc = crc32(f.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(f.data.length, 22); local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(time, 12); cen.writeUInt16LE(date, 14); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(packed.length, 20);
    cen.writeUInt32LE(f.data.length, 24); cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(at, 42);
    if (f.exec) { cen.writeUInt16LE((3 << 8) | 20, 4); cen.writeUInt32LE((0o100755 << 16) >>> 0, 38); }   // made on Unix; rwxr-xr-x
    parts.push(local, name, packed); central.push(cen, name);
    at += local.length + name.length + packed.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}

/**
 * A version's date for the zip, as DOS time and date: 2020-01-01 plus a day for each step of major*1000 + minor*100 + patch,
 * at noon — so a later version is always a later date, and one version always the same.
 * @param {string} version @returns {{ time: number, date: number }}
 */
function stampOf(version) {
  const [ma, mi, pa] = String(version).split(".").map((n) => parseInt(n, 10) || 0);
  const d = new Date(Date.UTC(2020, 0, 1) + ((ma || 0) * 1000 + (mi || 0) * 100 + (pa || 0)) * 86400000);
  // a test build (…tN) is dated that day, N minutes past midnight: each its own date, all before the release's noon
  const t = /t(\d+)$/.exec(String(version));
  const minutes = t ? (Number(t[1]) % 720) || 1 : 12 * 60;
  return { time: (Math.floor(minutes / 60) << 11) | ((minutes % 60) << 5), date: ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate() };
}

/**
 * The plugin packed: its folder's files under "MallardHelper/", in name order, with its version from install.xml — or
 * [as] (a test build, 1.6.66t3), written into its install.xml (what Lyrion reads) and Plugin.pm (`mallard version`).
 * @param {string} [dir] @param {string} [as] @returns {{ zip: Buffer, sha1: string, version: string }}
 */
function pack(dir = DIR, as) {
  /** @type {{ name: string, data: Buffer, exec?: boolean }[]} */ const files = [];
  const walk = (/** @type {string} */ d, /** @type {string} */ rel) => {
    for (const n of fs.readdirSync(d).sort()) {
      const p = path.join(d, n);
      if (fs.statSync(p).isDirectory()) walk(p, rel + n + "/");
      else files.push({ name: NAME + "/" + rel + n, data: fs.readFileSync(p), ...(rel.startsWith("Bin/") ? { exec: true } : {}) });
    }
  };
  walk(dir, "");
  const xml = (files.find((f) => f.name === NAME + "/install.xml") || { data: Buffer.from("") }).data.toString("utf8");
  let version = (/<version>([^<]+)<\/version>/.exec(xml) || [])[1] || "0";
  if (as) {
    for (const f of files) {
      if (f.name === NAME + "/install.xml") f.data = Buffer.from(f.data.toString("utf8").replace(/<version>[^<]*<\/version>/, "<version>" + as + "</version>"));
      if (f.name === NAME + "/Plugin.pm") f.data = Buffer.from(f.data.toString("utf8").replace(/use constant VERSION => '[^']*';/, "use constant VERSION => '" + as + "';"));
    }
    version = as;
  }
  const z = zip(files, version);
  return { zip: z, sha1: crypto.createHash("sha1").update(z).digest("hex"), version };
}

/** @param {string} s */
const xmlEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * LMS's repository file for the plugin at [base] (http://host:port), or with its zip at [zipUrl] (the public one).
 * @param {string} base @param {{ sha1: string, version: string }} p @param {string} [zipUrl]
 */
function repoXml(base, p, zipUrl) {
  return `<?xml version="1.0"?>
<extensions>
  <details><title lang="EN">Mallard</title></details>
  <plugins>
    <plugin name="${NAME}" version="${xmlEsc(p.version)}" minTarget="9.0" maxTarget="*">
      <title lang="EN">Mallard</title>
      <desc lang="EN">A modern UI experience</desc>
      <category>misc</category>
      <url>${xmlEsc(zipUrl || base + "/lms-helper/" + NAME + ".zip")}</url>
      <link>https://meltface-80.github.io/MusicD-LMS-Remote/</link>
      <creator>MusicD Projects</creator>
      <sha>${p.sha1}</sha>
    </plugin>
  </plugins>
</extensions>
`;
}

/** A host LMS can't reach this server at: loopback, or the tailnet's range (100.64.0.0/10). @param {string} host */
function unreachable(host) {
  const b = /^\[([^\]]+)\]/.exec(host), h = b ? b[1] : host.split(":").length === 2 ? host.replace(/:\d+$/, "") : host;   // [v6]:port, v4:port, name:port
  if (/^(localhost|::1)$/i.test(h) || /^127\./.test(h)) return true;
  const m = /^100\.(\d+)\./.exec(h);
  return !!m && Number(m[1]) >= 64 && Number(m[1]) <= 127;
}

/**
 * Lyrion's order of two versions (Slim::Utils::Versions compareVersions) as the plugin's are written: dotted numbers,
 * the last one perhaps with a test build's "tN" welded on — below the plain version, in N's order. -1, 0 or 1.
 * @param {string} a @param {string} b @returns {number}
 */
function lyrionOrder(a, b) {
  const parse = (/** @type {string} */ v) => { const m = /^(.*?)(?:t(\d+))?$/.exec(String(v)) || ["", "", ""]; return { n: m[1].split(".").map((x) => parseInt(x, 10) || 0), t: m[2] == null ? null : Number(m[2]) }; };
  const x = parse(a), y = parse(b);
  for (let i = 0; i < Math.max(x.n.length, y.n.length); i++) { const d = (x.n[i] || 0) - (y.n[i] || 0); if (d) return d < 0 ? -1 : 1; }
  if (x.t === y.t) return 0;
  if (x.t == null) return 1;
  if (y.t == null) return -1;
  return x.t < y.t ? -1 : 1;
}

/** Whether version [a] is older than [b] ("1.0.9" < "1.1.0", "1.6.66t1" < "1.6.66"). @param {string} a @param {string} b */
function older(a, b) { return lyrionOrder(a, b) < 0; }

/**
 * The helper read: whether LMS has it (asked a minute at a time) and each service's favourite albums (kept a minute).
 * @param {{ lms: () => any, log: any, now?: () => number }} deps
 */
function makeHelper(deps) {
  const now = deps.now || Date.now;
  /** @type {{ at: number, yes: boolean }|null} */ let has = null;
  /** @type {{ at: number, v: string|null }|null} */ let ran = null;
  /** @type {Map<string, { at: number, list: any[] }>} */ const kept = new Map();
  /** @returns {Promise<boolean>} */
  async function installed() {
    const lms = deps.lms();
    if (!lms) return false;
    if (has && now() - has.at < 60 * 1000) return has.yes;
    try { const r = await lms.request("", ["can", "mallard", "favorites", "?"]); has = { at: now(), yes: Number(r && r._can) === 1 }; }
    catch (e) { deps.log.debug("helper: can failed:", /** @type {Error} */ (e).message); return has ? has.yes : false; }   // no answer: not "no"
    return has.yes;
  }
  /** The version LMS really runs (`mallard version`), asked a minute at a time; null when it doesn't say. @returns {Promise<string|null>} */
  async function running() {
    if (ran && now() - ran.at < 60 * 1000) return ran.v;
    if (!(await installed())) return null;
    try { const r = await deps.lms().request("", ["mallard", "version"]); ran = { at: now(), v: r && r.version ? String(r.version) : null }; }
    catch (e) { deps.log.debug("helper: version failed:", /** @type {Error} */ (e).message); return ran ? ran.v : null; }
    return ran.v;
  }
  /**
   * [service]'s favourite albums ({ id, title, version, artist }), or null when the helper isn't there or the service
   * couldn't say (never "none" for that). @param {"qobuz"|"tidal"} service @param {string|null} pid @param {boolean} [force]
   */
  async function favourites(service, pid, force = false) {
    const k = kept.get(service);
    if (!force && k && now() - k.at < 60 * 1000) return k.list;
    if (!(await installed())) return null;
    try {
      const r = await deps.lms().request(pid || "", ["mallard", "favorites", "service:" + service]);
      if (!r || r.count == null) { deps.log.debug(`helper: ${service} favourites:`, r && r.error); return null; }
      const list = (r.albums_loop || []).map((/** @type {any} */ a) => ({ id: String(a.id), title: String(a.title || ""), version: String(a.version || ""), artist: String(a.artist || "") }));
      kept.set(service, { at: now(), list });
      return list;
    } catch (e) { deps.log.debug(`helper: ${service} favourites failed:`, /** @type {Error} */ (e).message); return null; }
  }
  // ---- by album id (helper 1.2.0, item 65): the services' own code, no menus; null = not here or couldn't say (the menus then)
  /** @type {{ at: number, yes: boolean }|null} */ let byIdHas = null;
  /** Whether LMS's helper works by album id (`mallard search`, 1.2.0), asked a minute at a time. @returns {Promise<boolean>} */
  async function byId() {
    if (byIdHas && now() - byIdHas.at < 60 * 1000) return byIdHas.yes;
    const lms = deps.lms();
    if (!lms) return false;
    try { const r = await lms.request("", ["can", "mallard", "search", "?"]); byIdHas = { at: now(), yes: Number(r && r._can) === 1 }; }
    catch (e) { deps.log.debug("helper: can search failed:", /** @type {Error} */ (e).message); return byIdHas ? byIdHas.yes : false; }
    return byIdHas.yes;
  }
  /** One by-id question: its answer, or null (no helper for it, or the service couldn't say). @param {string} pid @param {any[]} words */
  async function ask(pid, words) {
    if (!(await byId())) return null;
    try {
      const r = await deps.lms().request(pid || "", words);
      if (!r || r.error) { deps.log.debug("helper:", words.slice(0, 3).join(" "), (r && r.error) || "no answer"); return null; }
      return r;
    } catch (e) { deps.log.debug("helper:", words.slice(0, 3).join(" "), "failed:", /** @type {Error} */ (e).message); return null; }
  }
  /** [service]'s albums for [term]: [{ id, title, version, artist, year, image, hires, url }], or null. @param {string} service @param {string} term @param {string} pid */
  async function search(service, term, pid, count = 50) {
    const r = await ask(pid, ["mallard", "search", "service:" + service, "term:" + term, "count:" + count]);
    return r && r.count != null ? (r.albums_loop || []) : null;
  }
  /** Whether album [id] is in [service]'s library, after setting it when [set] is given: { in_library, changed, confirmed }, or null. */
  async function library(/** @type {string} */ service, /** @type {string} */ id, /** @type {string} */ pid, /** @type {boolean} */ set) {
    const words = ["mallard", "library", "service:" + service, "id:" + id];
    if (set !== undefined) words.push("set:" + (set ? 1 : 0));
    const r = await ask(pid, words);
    return r && r.in_library != null ? { in_library: Number(r.in_library) === 1, changed: Number(r.changed) === 1, confirmed: Number(r.confirmed) === 1 } : null;
  }
  /** Album [id]'s cover address on [service] (`mallard cover`, helper 1.5.48, as player [pid]'s account), or null — Listen Later's albums saved with none (item 124). */
  async function cover(/** @type {string} */ service, /** @type {string} */ id, /** @type {string} */ pid) {
    const r = await ask(pid, ["mallard", "cover", "service:" + service, "id:" + id]);
    return r && r.image ? String(r.image) : null;
  }
  /** Album [id] played ("play") or queued ("add", "insert") on player [pid]: { count }, or null (the queue untouched). */
  async function play(/** @type {string} */ service, /** @type {string} */ id, /** @type {string} */ cmd, /** @type {string} */ pid) {
    if (!pid) return null;
    const r = await ask(pid, ["mallard", "play", "service:" + service, "id:" + id, "cmd:" + cmd]);
    return r && r.count != null ? { count: Number(r.count) } : null;
  }

  return { installed, running, favourites, byId, search, library, play, cover,
    forget: (/** @type {string} */ s) => { kept.delete(s); }, reset: () => { has = null; ran = null; byIdHas = null; kept.clear(); } };
}

/**
 * The routes. [port]: this server's; [lmsAt]: LMS's host and port (for the address on the way to it).
 * @param {any} app @param {ReturnType<typeof makeHelper>} helper
 * @param {{ port: number, lmsAt: () => ({ host: string, port: number|string }|null), log: any,
 *   offer?: () => Promise<{ offered: string|null, repos: string[], waiting: boolean }> }} deps offer: what Lyrion's plugin page offers of it
 */
function mountHelper(app, helper, deps) {
  /** @type {ReturnType<typeof pack>|null} */ let packed = null;
  const get = () => (packed = packed || pack());
  /** This server's own address on its way to LMS (what LMS can reach). @returns {Promise<string|null>} */
  const ownAddress = () => new Promise((ok) => {
    const at = deps.lmsAt();
    if (!at) return ok(null);
    const s = net.connect(Number(at.port), at.host);
    const end = (/** @type {string|null} */ v) => { s.destroy(); ok(v); };
    s.setTimeout(3000, () => end(null));
    s.on("connect", () => end(s.localAddress || null));
    s.on("error", () => end(null));
  });
  /** The base address LMS is to fetch from, for a request. @param {any} req */
  async function base(req) {
    const host = String(req.headers.host || "");
    if (/^[\w.\-:[\]]+$/.test(host) && !unreachable(host)) return "http://" + host;
    const own = await ownAddress();
    return own ? `http://${own.includes(":") ? "[" + own + "]" : own}:${deps.port}` : null;
  }
  app.get("/lms-helper/repo.xml", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const b = await base(req);
    if (!b) return res.status(503).send("");
    res.type("application/xml").send(repoXml(b, get()));
  });
  app.get(`/lms-helper/${NAME}.zip`, (/** @type {any} */ req, /** @type {any} */ res) => { res.type("application/zip").send(get().zip); });
  app.get("/api/lms/helper", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const b = await base(req);
    const installed = await helper.installed(), running = installed ? await helper.running() : null, version = get().version;
    const repo = b ? b + "/lms-helper/repo.xml" : null;
    /** @type {{ offered: string|null, repos: string[], waiting: boolean }|null} */ let o = null;
    if (installed && deps.offer) try { o = await deps.offer(); } catch (e) { deps.log.debug("helper: Lyrion's plugin page:", /** @type {Error} */ (e).message); }
    // [running]: what LMS really runs (item 62); [update]: Lyrion lists an update; [behind]: older than this server's
    res.json({ repo, installed, version, running, update: !!o && o.offered != null, offered: o ? o.offered : null,
      behind: !!running && older(running, version), added: !!o && !!repo && o.repos.includes(repo), waiting: !!o && o.waiting });
  });
}

/** @type {ReturnType<typeof makeHelper>|null} */ let one = null;
/**
 * The server's one helper reader: made by the first call with [deps] (the Plugins routes' mount), then the same one
 * for the Qobuz favourites, the TIDAL library state and a reconnect's reset.
 * @param {{ lms: () => any, log: any }} [deps]
 */
function shared(deps) {
  if (!one && deps) one = makeHelper(deps);
  if (!one) throw new Error("the helper reader is made where the Plugins routes are mounted");
  return one;
}

module.exports = { older, lyrionOrder, makeHelper, mountHelper, shared, pack, zip, stampOf, repoXml, unreachable, crc32, PUBLIC, TEST, NAME };
