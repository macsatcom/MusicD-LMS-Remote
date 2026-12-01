"use strict";
// Your data kept in Lyrion (lib/pluginstore.js, bug-list item 70 Step 2): the server's state files mirrored into Mallard
// helper's store, secrets never sent, a new container taking them back, and nothing ever silently lost.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { makePluginStore, empty } = require("./pluginstore");

/** A stand-in Lyrion with Mallard helper 1.4.0's store (Store.pm's rule: a write only over the revision it was read at). */
function lyrion({ store = true } = {}) {
  /** @type {Map<string, { rev: number, value: string }>} */ const docs = new Map();
  const asked = [];
  return {
    docs, asked,
    async request(player, cmd) {
      asked.push(cmd.slice(0, 4).join(" ").replace(/value:.*/, "value:…"));
      // a tagged param as Lyrion reads it (Slim/Control/Request.pm: /([^:]+):(.*)/ — the value ends at a line break)
      const p = (/** @type {string} */ k) => { const a = cmd.find((x) => String(x).startsWith(k + ":")); const m = a == null ? null : String(a).match(/([^:]+):(.*)/); return m ? m[2] : undefined; };
      if (cmd[2] === "set" && (() => { try { JSON.parse(String(p("value"))); return false; } catch (e) { return true; } })()) return { error: "value: not JSON" };
      if (cmd[0] === "can") return { _can: store ? 1 : 0 };
      if (cmd[2] === "list") return { count: docs.size, docs_loop: [...docs].map(([name, d]) => ({ name, rev: d.rev })) };
      if (cmd[2] === "get") { const d = docs.get(p("name")); return d ? { name: p("name"), rev: d.rev, value: d.value } : { name: p("name"), rev: 0 }; }
      if (cmd[2] === "set") {
        const name = p("name"), rev = Number(p("rev")), cur = docs.get(name);
        if ((cur ? cur.rev : 0) !== rev) return { name, rev: cur ? cur.rev : 0, conflict: 1, error: "a newer copy is there: read it again" };
        docs.set(name, { rev: rev + 1, value: /** @type {string} */ (p("value")) });
        return { name, rev: rev + 1 };
      }
      return {};
    },
  };
}
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "pstore-"));
const log = { info() {}, debug() {} };
const make = (/** @type {string} */ d, /** @type {any} */ l, extra = {}) => {
  let restarts = 0;
  const s = makePluginStore({ dataDir: d, lms: () => l, log, restart: () => { restarts++; }, startedAt: Date.now(), ...extra });
  return { s, restarts: () => restarts };
};
const write = (/** @type {string} */ d, /** @type {string} */ f, /** @type {any} */ j) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), JSON.stringify(j)); };
const old = (/** @type {string} */ d) => Date.now() + 60000;   // a server started after these files were made

test("your data moved into Lyrion: every state file, settings WITHOUT the login, address or API keys", async () => {
  const d = dir(), l = lyrion();
  write(d, "favourites.json", { albums: [{ title: "Mezzanine" }] });
  write(d, "lms-settings.json", { host: "192.168.0.10", port: 9000, username: "me", password: "secret", fanartKey: "k", discogsToken: "t", homeRows: [{ id: "today", on: true }] });
  write(d, "cache/labels-merges.json", { merges: { a: "b" } });
  write(d, "index-cache.json", { rows: [] });   // a cache: never mirrored
  const { s, restarts } = make(d, l, { startedAt: old(d) });
  await s.tick();
  assert.deepEqual([...l.docs.keys()].sort(), ["favourites", "labels-merges", "settings"]);
  const settings = JSON.parse(l.docs.get("settings").value);
  assert.deepEqual(settings, { homeRows: [{ id: "today", on: true }] }, "no host, port, username, password, keys");
  assert.equal(restarts(), 0);
  l.asked.length = 0;
  await s.tick();
  assert.deepEqual(l.asked, ["mallard store list"], "in step: one cheap question a tick");
  write(d, "favourites.json", { albums: [{ title: "Mezzanine" }, { title: "Homogenic" }] });
  await s.tick();
  assert.equal(l.docs.get("favourites").rev, 2, "a change here: pushed over the revision it was read at");
  assert.match(l.docs.get("favourites").value, /Homogenic/);
});

test("a new container takes everything back from Lyrion — keeping its own login — and restarts once to load it", async () => {
  const l = lyrion();
  l.docs.set("favourites", { rev: 3, value: JSON.stringify({ albums: [{ title: "Mezzanine" }] }) });
  l.docs.set("settings", { rev: 2, value: JSON.stringify({ homeRows: [{ id: "today", on: false }] }) });
  const d = dir();
  write(d, "lms-settings.json", { host: "10.0.0.5", password: "mine" });   // this machine's, as its set-up wrote it
  const { s, restarts } = make(d, l);
  await s.tick();
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, "favourites.json"), "utf8")), { albums: [{ title: "Mezzanine" }] });
  const set = JSON.parse(fs.readFileSync(path.join(d, "lms-settings.json"), "utf8"));
  assert.deepEqual(set, { homeRows: [{ id: "today", on: false }], host: "10.0.0.5", password: "mine" }, "Lyrion's settings, this machine's login and address");
  assert.equal(restarts(), 1, "restarted once: the modules hold their files in memory");
  const again = make(d, l);
  await again.s.tick();
  assert.equal(again.restarts(), 0, "and not again: in step now");
});

test("changed in Lyrion: taken; changed in both: Lyrion's wins, this copy KEPT aside; a push over a newer copy never lands", async () => {
  const d = dir(), l = lyrion();
  write(d, "plays.json", { plays: [1] });
  const a = make(d, l, { startedAt: old(d) });
  await a.s.tick();
  l.docs.set("plays", { rev: 5, value: JSON.stringify({ plays: [1, 2] }) });   // another writer
  await a.s.tick();
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, "plays.json"), "utf8")), { plays: [1, 2] });
  assert.equal(a.restarts(), 1);
  write(d, "plays.json", { plays: [1, 2, 3] });
  l.docs.set("plays", { rev: 6, value: JSON.stringify({ plays: [1, 2, 9] }) });
  await a.s.tick();
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, "plays.json"), "utf8")), { plays: [1, 2, 9] }, "Lyrion's wins");
  const kept = fs.readdirSync(path.join(d, "plugin-sync"));
  assert.ok(kept.some((f) => f.startsWith("plays.here.") && fs.readFileSync(path.join(d, "plugin-sync", f), "utf8").includes("[1,2,3]")), "…this one kept aside: " + kept);
});

test("the first time, two different copies: the one in use wins (Lyrion's kept aside) — unless this one is an empty default", async () => {
  const l = lyrion();
  l.docs.set("favourites", { rev: 1, value: JSON.stringify({ albums: [{ title: "Old" }] }) });
  l.docs.set("album-edits", { rev: 1, value: JSON.stringify({ edits: { k: { title: "Real" } } }) });
  const d = dir();
  write(d, "favourites.json", { albums: [{ title: "Current" }] });
  write(d, "album-edits.json", { edits: {} });   // a module's empty default
  const { s, restarts } = make(d, l, { startedAt: old(d) });
  await s.tick();
  assert.match(l.docs.get("favourites").value, /Current/, "the copy in use pushed");
  assert.ok(fs.readdirSync(path.join(d, "plugin-sync")).some((f) => f.startsWith("favourites.lyrion.")), "Lyrion's kept aside first");
  assert.match(fs.readFileSync(path.join(d, "album-edits.json"), "utf8"), /Real/, "an empty default never wipes Lyrion's");
  assert.equal(restarts(), 1);
  assert.equal(empty({ a: [], b: {} }), true); assert.equal(empty({ a: [1] }), false); assert.equal(empty({ n: 0 }), false);
});

test("a file half-written: left for the next tick; no helper store: nothing asked beyond whether it is there", async () => {
  const d = dir(), l = lyrion();
  fs.writeFileSync(path.join(d, "favourites.json"), '{"albums":[');
  const a = make(d, l);
  await a.s.tick();
  assert.equal(l.docs.has("favourites"), false);
  const none = lyrion({ store: false });
  const b = make(dir(), none);
  await b.s.tick(); await b.s.tick();
  assert.deepEqual(none.asked, ["can mallard store list"], "asked once, until a reconnect");
});

test("a file written with line breaks (favourites, Home picks, Dynamic Playlists…) still reaches Lyrion whole, and is in step after", async () => {
  const d = dir(), l = lyrion();
  const pretty = { entries: [{ title: "Homogenic", artist: "Björk" }], at: 1 };
  fs.writeFileSync(path.join(d, "favourites.json"), JSON.stringify(pretty, null, 2));
  fs.writeFileSync(path.join(d, "home-picks.json"), JSON.stringify({ random: { key: "2026-12-1", value: ["1", "2"] } }, null, 2));
  const { s, restarts } = make(d, l, { startedAt: old(d) });
  await s.tick();
  assert.deepEqual(JSON.parse(l.docs.get("favourites").value), pretty, "the whole document, not its first line");
  assert.deepEqual(JSON.parse(l.docs.get("home-picks").value).random.value, ["1", "2"]);
  l.asked.length = 0;
  await s.tick();
  assert.deepEqual(l.asked, ["mallard store list"], "in step: the same document, however it is laid out");
  assert.equal(restarts(), 0);
});
