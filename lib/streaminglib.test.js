"use strict";
// A streaming album in its service's own library (lib/streaminglib.js), through fakes shaped as the plugins answer:
// TIDAL's tidal_info / tidal_action (InfoMenu.pm), Qobuz's favourites and its album menu's own Add/Remove row.
const test = require("node:test");
const assert = require("node:assert/strict");
const { mountStreamingLib, identify } = require("./streaminglib");

const RECS = { 1: { offset: 1, title: "Kid A", artist: "Radiohead", extid: "tidal:album:123", source: "tidal" },
  2: { offset: 2, title: "Mezzanine", artist: "Massive Attack", extid: "qobuz:album:0060253", source: "qobuz" },
  3: { offset: 3, title: "Own Files", artist: "Me", extid: null, source: null } };
const key = (t, a) => String(t).toLowerCase() + "|" + String(a).toLowerCase();

function setup(o = {}) {
  const sent = [], favs = new Set([key("Mezzanine", "Massive Attack")]);
  let tidalFav = false;
  const lms = {
    request: async (pid, words) => {
      sent.push(pid + " " + words.join(" "));
      if (words[0] === "tidal_info") return { item_loop: [{ text: tidalFav ? "Remove from TIDAL favorites" : "Add to TIDAL favorites", actions: { go: { cmd: ["tidal_action", tidalFav ? "remove" : "add"], params: {} } } }] };
      if (words[0] === "tidal_action") { tidalFav = words[1] === "add"; return {}; }
      return {};
    },
    qobuzAlbumFavoriteToggle: async (pid, node, want) => { sent.push("qobuz toggle " + node + " " + want); const k = node === "n-tungl" ? key("Tungl", "Eivør") : key("Mezzanine", "Massive Attack"); if (want) favs.add(k); else favs.delete(k); return want; },
  };
  const routes = {};
  const app = { get: (p, f) => { routes["GET " + p] = f; }, post: (p, f) => { routes["POST " + p] = f; } };
  mountStreamingLib(app, { ...(o.tidal ? { tidal: o.tidal } : {}), lms: () => lms, player: () => "aa:bb", record: (o) => RECS[o] || null, notConnected: (res) => res.status(503).json({}), log: { debug() {} },
    qobuz: { favourites: async () => ({ read: !o.unread, ids: o.ids || new Set(), keys: favs, byKey: new Map([...favs].map((k) => [k, { itemId: "fav-" + k }])) }), key,
      byToken: (t) => (t === "tok" ? { favItemId: "n-tungl" } : null),
      resolve: async (pid, artist, title) => (title === "Tungl" ? { favItemId: "n-tungl" } : null), forget() {} } });
  const call = async (method, q) => { let out = null, code = 200; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } };
    await routes[method + " /api/streaming/library"](method === "GET" ? { query: q } : { body: q }, res); return { code, out }; };
  return { call, sent };
}

test("an album is named by what its page has", () => {
  const rec = (o) => RECS[o] || null;
  assert.deepEqual(identify({ offset: 1 }, rec), { service: "tidal", id: "123", title: "Kid A", artist: "Radiohead" });
  assert.equal(identify({ offset: 2 }, rec).service, "qobuz");
  assert.equal(identify({ offset: 3 }, rec), null, "the library's own files: no service");
  assert.deepEqual(identify({ url: "tidal://album:77", title: "X", artist: "Y" }, rec), { service: "tidal", id: "77", title: "X", artist: "Y" });
  assert.equal(identify({ token: "tok", title: "Tungl", artist: "Eivør" }, rec).service, "qobuz");
  assert.equal(identify({ service: "deezer", title: "X", artist: "Y" }, rec), null, "any other service: nothing guessed");
  assert.deepEqual(identify({ service: "qobuz", title: "Tungl", artist: "Eivør" }, rec), { service: "qobuz", title: "Tungl", artist: "Eivør" }, "Qobuz through Apps: by its names");
});

test("TIDAL: its state is tidal_info's action word; add sends tidal_action by id, held over the plugin's word", async () => {
  const { call, sent } = setup();
  assert.deepEqual((await call("GET", { offset: 1 })).out, { service: "tidal", name: "TIDAL", in_library: false, can_change: true });
  const r = await call("POST", { url: "tidal://album:123", add: true });
  assert.equal(r.out.in_library, true);
  assert.ok(sent.includes("aa:bb tidal_action add type:album id:123"), sent.join(" | "));
});

test("Qobuz: the favourites say the state; remove runs the favourite's own row, add a token's menu node", async () => {
  const { call, sent } = setup();
  assert.equal((await call("GET", { offset: 2 })).out.in_library, true);
  assert.equal((await call("POST", { offset: 2, add: false })).out.in_library, false);
  assert.ok(sent.some((s) => /^qobuz toggle fav-mezzanine\|massive attack false$/.test(s)), sent.join(" | "));
  assert.equal((await call("GET", { token: "tok", title: "Tungl", artist: "Eivør" })).out.in_library, false);
  assert.equal((await call("POST", { token: "tok", title: "Tungl", artist: "Eivør", add: true })).out.in_library, true);
  assert.ok(sent.includes("qobuz toggle n-tungl true"));
});

test("Qobuz's favourites never read whole yet: not known — never \"not in it\" (item 58: every heart turned to ⊕)", async () => {
  const { call } = setup({ unread: true });
  assert.equal((await call("GET", { offset: 2 })).out.in_library, null);
});

test("an album of no service: no control", async () => {
  const { call } = setup();
  assert.deepEqual((await call("GET", { offset: 3 })).out, { service: null, in_library: null, can_change: false });
});

test("item 59: the helper plugin's lists — TIDAL by its ids (no menu asked), a Qobuz library album by its extid", async () => {
  let forgot = 0;
  const t = setup({ tidal: { favourites: async () => [{ id: "123" }], forget: () => { forgot++; } } });
  assert.equal((await t.call("GET", { offset: 1 })).out.in_library, true);
  assert.ok(!t.sent.some((x) => x.includes("tidal_info")), "TIDAL's menu not walked");
  await t.call("POST", { offset: 1, add: false });
  assert.equal(forgot, 1, "a change forgets the helper's list");
  const none = setup({ tidal: { favourites: async () => null, forget() {} } });
  assert.equal((await none.call("GET", { offset: 1 })).out.in_library, false, "the helper couldn't say: TIDAL's own menu, as before");
  assert.ok(none.sent.some((x) => x.includes("tidal_info")));
  RECS[4] = { offset: 4, title: "Renamed By Qobuz", artist: "Massive Attack", extid: "qobuz:album:XYZ9", source: "qobuz" };
  assert.equal((await setup({ ids: new Set(["XYZ9"]) }).call("GET", { offset: 4 })).out.in_library, true, "its id, whatever its name");
  assert.equal((await setup().call("GET", { offset: 4 })).out.in_library, false);
});

test("by its id through Mallard helper (item 65): the service's own answer and change, the menus untouched; its silence, the menus", async () => {
  const asked = [];
  let answer = { in_library: false };
  const byId = { library: async (svc, id, pid, set) => { asked.push(`${svc} ${id} ${set}`); return answer ? { ...answer, ...(set !== undefined ? { in_library: set } : {}) } : null; } };
  const sent = [];
  const routes = {};
  mountStreamingLib({ get: (p, f) => { routes["GET " + p] = f; }, post: (p, f) => { routes["POST " + p] = f; } }, {
    byId, lms: () => ({ request: async (pid, words) => { sent.push(words.join(" ")); return {}; } }), player: () => "aa:bb", record: (o) => RECS[o] || null,
    notConnected: (res) => res.status(503).json({}), log: { debug() {} },
    qobuz: { favourites: async () => ({ read: true, keys: new Set(), byKey: new Map() }), key, byToken: () => null, resolve: async () => null, forget() {} } });
  const call = async (method, q) => { let out = null; const res = { status() { return res; }, json(j) { out = j; return res; } };
    await routes[method + " /api/streaming/library"](method === "GET" ? { query: q } : { body: q }, res); return out; };
  assert.equal((await call("GET", { offset: 2 })).in_library, false);
  assert.equal((await call("POST", { offset: 2, add: true })).in_library, true, "added by id, then held as in");
  assert.deepEqual(asked, ["qobuz 0060253 undefined", "qobuz 0060253 true"]);
  assert.deepEqual(sent, [], "no menu asked");
  answer = null;
  await call("GET", { offset: 1 });
  assert.ok(sent.some((w) => w.startsWith("tidal_info items")), "the helper couldn't say: TIDAL's own album menu, as before");
});

test("a Qobuz search row (no id) is found by Mallard helper's own Qobuz search (owner, 2 Dec, item 102: Carmina Burana's ⊕ — \"Qobuz didn't find that album\")", async () => {
  const { qobuzIdOf, qobuzTerm } = require("./streaminglib");
  const ALBUMS = [{ id: "a1", title: "Carmina Burana", artist: "Marin Alsop", year: "2008", hires: "0" },
    { id: "a2", title: "Carl Orff : Carmina Burana", artist: "Eugen Jochum", year: "1995", hires: "0" },
    { id: "a3", title: "Carl Orff : Carmina Burana", artist: "Gundula Janowitz", year: "1995", hires: "0" },
    { id: "a4", title: "Carl Orff : Carmina Burana", artist: "Gundula Janowitz", year: "1995", hires: "1" },
    { id: "a5", title: "Carl Orff : Carmina Burana", artist: "Gundula Janowitz", year: "2005", hires: "1" }];
  const row = { title: "Carl Orff : Carmina Burana (Hi-Res)", artist: "Gundula Janowitz, Gerhard Stolze, Dietrich Fischer-Dieskau (1995)" };
  assert.equal(qobuzTerm(row.title, row.artist), "Gundula Janowitz Carl Orff : Carmina Burana");
  assert.equal(qobuzIdOf(ALBUMS, row.title, row.artist), "a4", "the title without its marks, an artist the row names, its year, Hi-Res as it says");
  assert.equal(qobuzIdOf(ALBUMS, "Carl Orff : Carmina Burana", "Gundula Janowitz (1995)"), "a3", "not Hi-Res: the plain copy");
  assert.equal(qobuzIdOf(ALBUMS, "Carmina Burana", "Kristjan Järvi"), null, "never another artist's album of that title");
  assert.equal(qobuzIdOf([{ id: "v", title: "Kid A", version: "Remastered", artist: "Radiohead" }], "Kid A (Remastered) [E]", "Radiohead"), "v", "its version in the title");

  const asked = [], searched = [];
  const byId = { search: async (svc, term) => { searched.push(svc + " " + term); return ALBUMS; },
    library: async (svc, id, pid, set) => { asked.push(`${svc} ${id} ${set}`); return { in_library: set === undefined ? false : set }; } };
  const routes = {}, sent = [];
  mountStreamingLib({ get: (p, f) => { routes["GET " + p] = f; }, post: (p, f) => { routes["POST " + p] = f; } }, {
    byId, lms: () => ({ request: async (pid, words) => { sent.push(words.join(" ")); return {}; } }), player: () => "aa:bb", record: () => null,
    notConnected: (res) => res.status(503).json({}), log: { debug() {} },
    qobuz: { favourites: async () => ({ read: true, keys: new Set(), byKey: new Map() }), key, byToken: () => null, resolve: async () => null, forget() {} } });
  const call = async (method, q) => { let code = 200, out = null; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } };
    await routes[method + " /api/streaming/library"](method === "GET" ? { query: q } : { body: q }, res); return { code, out }; };
  const got = await call("POST", { service: "qobuz", ...row, add: true });
  assert.equal(got.code, 200, JSON.stringify(got.out));
  assert.equal(got.out.in_library, true);
  assert.deepEqual(asked.slice(0, 1), ["qobuz a4 true"], "added by its id");
  assert.deepEqual(sent, [], "no menu walked");
  await call("GET", { service: "qobuz", ...row });
  assert.equal(searched.length, 1, "its id kept: searched once");
});
