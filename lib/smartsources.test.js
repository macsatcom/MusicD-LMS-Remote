"use strict";
// Smart Picks from every source (lib/smartsources.js, bug-list items 31 and 34): Qobuz first, then TIDAL (and any other
// service) through its own search; play/queue/add go back to the service a pick was found on; Listen Later for any pick.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeSmartSources, mountSmartSources, addToOf, albumIdOf } = require("./smartsources");
const { serviceWords, addWords } = require("./listenlater");

const key = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
function setup(o = {}) {
  const sent = [], acted = [], qobuzRuns = [], favs = [];
  const tidalRows = o.tidalRows || [];
  const deps = {
    artistKey: key, normalize: key, bareTitle: (t) => String(t).replace(/\s*\(Hi-Res\)$/, ""), log: { debug() {}, info() {} },
    lms: () => ({ request: async (pid, words) => { sent.push([pid, words]); return o.lmsAnswer ? o.lmsAnswer(words) : { count: 1 }; } }),
    engine: () => ({ act: async (token, pid) => { acted.push([token, pid]); return { ok: true }; } }),
    appSearch: () => ({
      apps: async () => (o.apps || [{ tag: "tidal" }]),
      search: async (tag, term) => { if (o.tidalThrows) throw new Error("socket"); return { tag, menu: { rows: [] }, albums: { rows: tidalRows.filter((r) => term.includes(r.subtitle)) } }; },
    }),
    player: (z) => z || "pid",
    record: (album, artist) => (o.owned && album === o.owned.title ? o.owned : null),
    later: { installed: async () => o.later !== false, serviceWords, libraryWords: addWords },
    qobuz: {
      usable: async () => o.qobuz !== false,
      search: async () => { if (o.qobuzThrows) throw new Error("gone"); return o.qobuzRows || []; },
      rowArtist: (s) => String(s || "").replace(/\s*\(\d{4}\)$/, ""),
      favourite: async (pid, node) => { favs.push(node); },
      run: async () => {}, keys: async () => new Set(o.qobuzKeys || []), key: (t, a) => key(t) + "|" + key(a),
    },
  };
  const s = makeSmartSources(/** @type {any} */ (deps));
  return { s, sent, acted, qobuzRuns, favs, deps };
}
const tidalAlbum = { kind: "playable", album_page: true, title: "Tungl", subtitle: "Eivør", url: "tidal://album:42", image_key: "url-abc", play: "P", add: "A", go: "G" };

test("a pick is found on Qobuz first; only when Qobuz has no album by the artist, on TIDAL", async () => {
  const q = setup({ qobuzRows: [{ title: "Slør", artist: "Eivør (2015)", image: "/i.jpg", favItemId: "n9" }], tidalRows: [tidalAlbum] });
  assert.deepEqual(await q.s.resolve("Eivør", "pid"), { service: "qobuz", album: "Slør", artist: "Eivør", image: "/i.jpg", image_key: null, url: null, favItemId: "n9" });
  const t = setup({ qobuzRows: [{ title: "Other", artist: "Someone Else (2001)" }], tidalRows: [tidalAlbum] });
  assert.deepEqual(await t.s.resolve("Eivør", "pid"), { service: "tidal", album: "Tungl", artist: "Eivør", image: null, image_key: "url-abc", url: "tidal://album:42", favItemId: null });
  // no Qobuz at all (absent or signed out): TIDAL alone
  assert.equal((await setup({ qobuz: false, tidalRows: [tidalAlbum] }).s.resolve("Eivør", "pid")).service, "tidal");
});

test("no service has the artist: a miss (null); a service that failed: not a miss (undefined, asked again next build)", async () => {
  assert.equal(await setup({ tidalRows: [] }).s.resolve("Eivør", "pid"), null);
  assert.equal(await setup({ qobuzThrows: true, tidalRows: [] }).s.resolve("Eivør", "pid"), undefined);
  assert.equal((await setup({ qobuzThrows: true, tidalRows: [tidalAlbum] }).s.resolve("Eivør", "pid")).service, "tidal");
  assert.deepEqual(await setup({ qobuz: false, apps: [] }).s.services("pid"), []);
  assert.deepEqual(await setup({ apps: [{ tag: "spotty" }, { tag: "tidal" }, { tag: "radioparadise" }] }).s.services("pid"), ["qobuz", "tidal", "spotty"]);
});

test("a TIDAL pick plays and queues through the engine's tokens, on the room asked for", async () => {
  const { s, acted } = setup({ tidalRows: [tidalAlbum] });
  const routes = {};
  mountSmartSources({ post: (p, f) => { routes[p] = f; } }, s, { ready: () => true, player: (z) => z || "pid", engine: () => ({ act: async (t, z) => { acted.push([t, z]); } }), qobuzRun: async () => {}, log: { debug() {} } });
  const call = async (path, body) => { let out = null, code = 200; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } }; await routes[path]({ body }, res); return { code, out }; };
  assert.equal((await call("/api/smart-picks/play", { artist: "Eivør", album: "Tungl", service: "tidal", zone_or_output_id: "kitchen" })).out.service, "tidal");
  await call("/api/smart-picks/play", { artist: "Eivør", album: "Tungl", service: "tidal", kind: "queue", zone_or_output_id: "kitchen" });
  assert.deepEqual(acted, [["P", "kitchen"], ["A", "kitchen"]]);
  assert.equal((await call("/api/smart-picks/play", { artist: "Eivør", album: "Gone", service: "tidal" })).code, 404);
  // Add: TIDAL's own tidal_action add, by the album's id
  const add = await call("/api/smart-picks/add", { artist: "Eivør", album: "Tungl", service: "tidal" });
  assert.equal(add.out.said, "Added to your TIDAL library");
});

test("into the library: Qobuz by its favourite node, TIDAL by tidal_action add <id>; another service says it can't", async () => {
  const { s, sent, favs } = setup();
  await s.keep("pid", { service: "qobuz", row: { favItemId: "n1" } });
  await s.keep("pid", { service: "tidal", row: { url: "tidal://album:42" } });
  assert.deepEqual(favs, ["n1"]);
  assert.deepEqual(sent, [["pid", ["tidal_action", "add", "type:album", "id:42"]]]);
  await assert.rejects(s.keep("pid", { service: "deezer", row: { url: "deezer://album:7" } }), (e) => e.status === 409);
  await assert.rejects(s.keep("pid", { service: "qobuz", row: { favItemId: null } }), (e) => e.status === 409);
});

test("Listen Later: a library album by its LMS id; a streaming one by its service (and id where it has one)", async () => {
  const owned = { id: 88, title: "Owned", origTitle: "Owned", artist: "Eivør", year: 2020 };
  const { s, sent } = setup({ owned });
  await s.later({ artist: "Eivør", album: "Owned", service: "qobuz" }, "later");
  await s.later({ artist: "Eivør", album: "Tungl", service: "tidal", url: "tidal://album:42" }, "later");
  await s.later({ artist: "Eivør", album: "Slør", service: "qobuz" }, "wishlist");
  await s.later({ artist: "Eivør", album: "Slør", service: "spotty" }, "later");
  assert.deepEqual(sent.map((x) => x[1]), [
    ["listenlater", "add", "source:library", "albumid:88", "artist:Eivør", "album:Owned", "year:2020", "list:later"],
    ["listenlater", "add", "source:tidal", "svc:tidal", "albumid:42", "artist:Eivør", "album:Tungl", "list:later"],
    ["listenlater", "add", "source:qobuz", "svc:qobuz", "artist:Eivør", "album:Slør", "list:wishlist"],
    ["listenlater", "add", "source:spotify", "svc:spotify", "artist:Eivør", "album:Slør", "list:later"],
  ]);
  assert.ok(sent.every((x) => x[0] === ""), "the plugin's verbs need no player");
  await assert.rejects(setup({ later: false }).s.later({ artist: "A", album: "B" }, "later"), (e) => e.status === 503);
  await assert.rejects(setup({ lmsAnswer: () => ({ count: 0 }) }).s.later({ artist: "A", album: "B" }, "later"), (e) => e.status === 409);
});

test("auto-add follows the switch: library or Listen Later; a cached Qobuz find (no node) adds nothing", async () => {
  const a = setup();
  await a.s.autoAdd("library", "pid", { service: "qobuz", favItemId: "n2", artist: "X", album: "Y" });
  await a.s.autoAdd("library", "pid", { service: "qobuz", favItemId: null, artist: "X", album: "Y" });
  await a.s.autoAdd("library", "pid", { service: "tidal", url: "tidal://album:5", artist: "X", album: "Y" });
  await a.s.autoAdd("later", "pid", { service: "tidal", url: "tidal://album:5", artist: "X", album: "Y" });
  await a.s.autoAdd("off", "pid", { service: "tidal", url: "tidal://album:5", artist: "X", album: "Y" });
  assert.deepEqual(a.favs, ["n2"]);
  assert.deepEqual(a.sent.map((x) => x[1][0] + " " + x[1][1]), ["tidal_action add", "listenlater add"]);
  // never the build's failure
  await setup({ lmsAnswer: () => { throw new Error("closed"); } }).s.autoAdd("later", "pid", { service: "tidal", url: "x", artist: "X", album: "Y" });
});

test("the switch reads the older yes/no; in its library: Qobuz by its favourites, TIDAL by its own album menu", async () => {
  assert.equal(addToOf({}), "off");
  assert.equal(addToOf({ smartPicksAutoAdd: true }), "library");
  assert.equal(addToOf({ smartPicksAutoAdd: true, smartPicksAddTo: "later" }), "later");
  assert.equal(addToOf({ smartPicksAddTo: "bogus" }), "off");
  assert.equal(albumIdOf("tidal://album:42"), "42");
  assert.equal(albumIdOf("qobuz://x"), null);
  const { s } = setup({ qobuzKeys: [key("Slør") + "|" + key("Eivør")], lmsAnswer: () => ({ item_loop: [{ actions: { go: { cmd: ["tidal_action", "remove"] } } }] }) });
  assert.deepEqual(await s.added([{ album: "Slør", artist: "Eivør" }, { album: "No", artist: "Eivør", service: "qobuz" },
    { album: "Tungl", artist: "Eivør", service: "tidal", url: "tidal://album:42" }, { album: "Z", artist: "Z", service: "deezer" }], "pid"), [true, false, true, null]);
});

test("by its id through Mallard helper (item 65): played and added by the service's own code, the menus never walked; without it, the menus", async () => {
  const calls = [];
  let canById = true;
  const helper = { byId: async () => canById,
    search: async (svc, term) => { calls.push("search " + svc + " " + term); return [{ id: "q9", title: "Tungl", version: "", artist: "Eivør" }, { id: "x", title: "Tungl", artist: "Someone Else" }]; },
    play: async (svc, id, cmd, zone) => { calls.push(`play ${svc} ${id} ${cmd} ${zone}`); return { count: 9 }; },
    library: async (svc, id, pid, set) => { calls.push(`library ${svc} ${id} ${set}`); return { in_library: true }; } };
  const { s, acted, favs, deps } = setup({ qobuzRows: [{ title: "Tungl", artist: "Eivør (2026)", play: "QP", favItemId: "n1" }] });
  deps.helper = () => helper;
  const s2 = makeSmartSources(/** @type {any} */ (deps));
  const routes = {}, ran = [];
  mountSmartSources({ post: (p, f) => { routes[p] = f; } }, s2, { ready: () => true, player: (z) => z || "pid", engine: () => ({ act: async (t, z) => { acted.push([t, z]); } }),
    qobuzRun: async (z, a) => { ran.push(a); }, log: { debug() {} } });
  const call = async (path, body) => { let out = null, code = 200; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } }; await routes[path]({ body }, res); return { code, out }; };
  assert.equal((await call("/api/smart-picks/play", { artist: "Eivør", album: "Tungl", service: "qobuz", kind: "queue", zone_or_output_id: "kitchen" })).code, 200);
  assert.deepEqual(calls, ["search qobuz Eivør Tungl", "play qobuz q9 add kitchen"], "found by artist AND title, queued by id on the room asked for");
  assert.deepEqual(ran, [], "no menu replayed");
  await call("/api/smart-picks/add", { artist: "Eivør", album: "Tungl", service: "qobuz" });
  assert.ok(calls.includes("library qobuz q9 true") && favs.length === 0, "added by id, not through the favourite menu row");
  await call("/api/smart-picks/play", { artist: "Eivør", album: "Tungl", service: "tidal", url: "tidal://album:42" });
  assert.equal(calls[calls.length - 1], "play tidal 42 play pid", "TIDAL by its url's id, no search");
  canById = false; calls.length = 0;
  await call("/api/smart-picks/play", { artist: "Eivør", album: "Tungl", service: "qobuz" });
  assert.deepEqual(calls, [], "a helper older than 1.2.0: not asked");
  assert.deepEqual(ran, ["QP"], "the menus as before");
  void s;
});
