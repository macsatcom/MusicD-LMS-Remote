"use strict";
// Backup and restore (lib/backup.js, bug-list item 41): one file of the server's own state in data/backups, ten kept,
// restore puts it back (a "before" backup first), the schedule by hour and weekday.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { makeBackups, mountBackups, scheduleOf, due } = require("./backup");

const log = { info() {}, warn() {}, debug() {} };
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "bk-"));
  fs.writeFileSync(path.join(d, "lms-settings.json"), JSON.stringify({ lmsHost: "10.0.0.2", fanartKey: "k" }));
  fs.writeFileSync(path.join(d, "favourites.json"), JSON.stringify({ rows: [{ title: "Mezzanine" }] }));
  fs.mkdirSync(path.join(d, "cache"));
  fs.writeFileSync(path.join(d, "cache", "albuminfo.json"), "{}");   // a cache: never kept
  fs.mkdirSync(path.join(d, "artwork"));
  fs.writeFileSync(path.join(d, "artwork", "art-1.jpg"), Buffer.from([1, 2, 3]));
  fs.mkdirSync(path.join(d, "tailscale"));
  fs.writeFileSync(path.join(d, "tailscale", "node.key"), "secret");
  return d;
}
let clock = new Date(2026, 10, 30, 15, 0, 0);
const tick = () => { clock = new Date(clock.getTime() + 1000); return clock; };

test("a backup is the server's own state and its covers, never the caches or the Tailscale identity", () => {
  const d = tmp();
  const b = makeBackups({ dataDir: d, version: "1.0.89", log, now: tick });
  const made = b.make("manual");
  assert.match(made.id, /^mallard-backup-\d{8}-\d{6}-manual$/);
  const body = JSON.parse(fs.readFileSync(b.fileOf(made.id), "utf8"));
  assert.deepEqual(Object.keys(body.files).sort(), ["favourites.json", "lms-settings.json"]);
  assert.equal(body.files["lms-settings.json"].fanartKey, "k", "the keys too, as asked: no passphrase");
  assert.deepEqual(body.folders.artwork, { "art-1.jpg": Buffer.from([1, 2, 3]).toString("base64") });
  assert.ok(!JSON.stringify(body).includes("secret") && !("cache/albuminfo.json" in body.files));
  assert.ok(fs.existsSync(path.join(d, "backups")), "in the data folder (the volume outside the container)");
});

test("ten kept, the oldest dropped; three before-restore ones apart", () => {
  const d = tmp();
  const b = makeBackups({ dataDir: d, version: "1", log, now: tick });
  const ids = [];
  for (let i = 0; i < 12; i++) ids.push(b.make(i % 2 ? "manual" : "scheduled").id);
  for (let i = 0; i < 4; i++) b.make("before");
  const kept = b.list();
  assert.equal(kept.filter((x) => x.kind !== "before").length, 10);
  assert.equal(kept.filter((x) => x.kind === "before").length, 3);
  assert.ok(!kept.some((x) => x.id === ids[0] || x.id === ids[1]), "the two oldest dropped");
  assert.equal(kept[0].kind, "before", "newest first");
});

test("restore puts the files back (a before backup kept first), and adds the covers back", () => {
  const d = tmp();
  const b = makeBackups({ dataDir: d, version: "1", log, now: tick });
  const made = b.make("manual");
  fs.writeFileSync(path.join(d, "favourites.json"), JSON.stringify({ rows: [] }));
  fs.rmSync(path.join(d, "artwork", "art-1.jpg"));
  b.restore(made.id);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, "favourites.json"), "utf8")), { rows: [{ title: "Mezzanine" }] });
  assert.deepEqual([...fs.readFileSync(path.join(d, "artwork", "art-1.jpg"))], [1, 2, 3]);
  assert.ok(b.list().some((x) => x.kind === "before"));
  assert.throws(() => b.restore("../../etc/passwd"), /isn't kept/);
});

test("a file from a phone comes back as an uploaded backup; anything else is refused", () => {
  const d = tmp();
  const b = makeBackups({ dataDir: d, version: "1", log, now: tick });
  const body = fs.readFileSync(b.fileOf(b.make("manual").id));
  assert.equal(b.upload(body).kind, "uploaded");
  assert.throws(() => b.upload("not json"), /isn't a backup file/);
  assert.throws(() => b.upload(JSON.stringify({ app: "other", format: 1, files: {} })), /isn't a backup of this server/);
});

test("the schedule: off by default; on, a chosen weekday once its hour is reached, once a day", () => {
  assert.deepEqual(scheduleOf(undefined), { on: false, hour: 3, days: [0, 1, 2, 3, 4, 5, 6] });
  assert.deepEqual(scheduleOf({ on: true, hour: 25, days: [1, 1, 9, 3] }), { on: true, hour: 3, days: [1, 3] });
  const mon = new Date(2026, 10, 30, 4, 0);   // a Monday, 04:00
  assert.equal(due({ on: true, hour: 3, days: [1] }, mon, null), true);
  assert.equal(due({ on: true, hour: 3, days: [1] }, mon, "2026-11-30"), false, "once a day");
  assert.equal(due({ on: true, hour: 5, days: [1] }, mon, null), false, "not before its hour");
  assert.equal(due({ on: true, hour: 3, days: [2] }, mon, null), false, "not on another day");
  assert.equal(due({ on: false, hour: 3, days: [1] }, mon, null), false);
});

test("the routes: list, make, download, restore (then a restart), the schedule saved", async () => {
  const d = tmp();
  const b = makeBackups({ dataDir: d, version: "1", log, now: tick });
  const routes = {}; let settings = {}; let restarted = 0;
  const app = { get: (p, ...f) => { routes["GET " + p] = f.pop(); }, post: (p, ...f) => { routes["POST " + p] = f.pop(); }, delete: (p, f) => { routes["DELETE " + p] = f; } };
  const t = mountBackups(app, b, { load: () => settings, save: (p) => { settings = { ...settings, ...p }; }, raw: () => {}, restart: () => restarted++, log });
  clearInterval(t);
  const call = async (k, req = {}) => { let out = null, code = 200; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; }, download(p, n) { out = { file: p, name: n }; } }; await routes[k]({ params: {}, query: {}, ...req }, res); return { code, out }; };
  const made = (await call("POST /api/backups")).out.backup;
  assert.equal((await call("GET /api/backups")).out.backups[0].id, made.id);
  assert.match((await call("GET /api/backups/:id/download", { params: { id: made.id } })).out.name, /\.json$/);
  const r = await call("POST /api/backups/:id/restore", { params: { id: made.id } });
  assert.equal(r.out.restarting, true);
  await new Promise((ok) => setTimeout(ok, 600));
  assert.equal(restarted, 1);
  assert.equal((await call("POST /api/settings/backup", { body: { on: true, hour: 2, days: [6] } })).out.schedule.hour, 2);
  assert.deepEqual(settings.backupSchedule, { on: true, hour: 2, days: [6] });
  assert.equal((await call("GET /api/backups/:id/download", { params: { id: "nope" } })).code, 404);
});

test("every document kept in Lyrion is in the backup, and the plugin's backup is the same list (item 70's audit)", () => {
  // A NEW STATE FILE goes in backup.js STATE, pluginstore DOCS and Backup.pm %DOC (CLAUDE.md): the label merges and Home's
  // picks were mirrored into Lyrion but in no backup — so not in the move's, which could run before the mirror sent them.
  const { STATE } = require("./backup");
  const { DOCS } = require("./pluginstore");
  for (const [name, file] of Object.entries(DOCS)) assert.ok(STATE.includes(file), `${name} (${file}) is in STATE`);
  const pm = fs.readFileSync(path.join(__dirname, "..", "lms-plugin", "MallardHelper", "Backup.pm"), "utf8");
  const list = (re) => [...(re.exec(pm) || ["", ""])[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(list(/our @STATE = \(([\s\S]*?)\);/), STATE, "Backup.pm @STATE is backup.js STATE");
  const doc = Object.fromEntries([...(/our %DOC = \(([\s\S]*?)\);/.exec(pm) || ["", ""])[1].matchAll(/'([^']+)' => '([^']+)'/g)].map((m) => [m[1], m[2]]));
  for (const [name, file] of Object.entries(DOCS)) assert.equal(doc[file], name, `Backup.pm %DOC names ${file} as the store's ${name}`);
});
