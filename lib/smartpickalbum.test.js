"use strict";
// A Smart Pick's own album page (lib/smartpickalbum.js, bug-list item 29): the pick found again in the catalogue and
// answered as the Qobuz browser's album row — a token minted for its actions, the library's album when it has it.
const test = require("node:test");
const assert = require("node:assert/strict");
const { mountSmartPickAlbum } = require("./smartpickalbum");

function setup(found) {
  const routes = {}, minted = [];
  const app = { get: (p, f) => { routes[p] = f; } };
  mountSmartPickAlbum(app, { ready: () => true, player: () => "aa:bb",
    find: async (pid, artist, album, service) => (album === "Tungl" && found ? { service: service || "qobuz", row: found } : null),
    put: (play, add, fav) => { minted.push([play, add, fav]); return "tok" + minted.length; },
    imageKey: (img) => (img ? "url-" + img : null), inLibrary: (t) => (t === "Owned" ? { year: 2001, album_offset: 7, album: { offset: 7 } } : {}) });
  const get = async (q) => { let out = null, code = 200; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } };
    await routes["/api/smart-picks/album"]({ query: q }, res); return { code, out }; };
  return { get, minted };
}

test("a pick not in the library: the Qobuz album row, its actions behind a token", async () => {
  const { get, minted } = setup({ title: "Tungl", artist: "Eivør (2026)", image: "x.jpg", play: { p: 1 }, add: { a: 1 }, favItemId: "n1" });
  const r = await get({ artist: "Eivør", album: "Tungl" });
  assert.equal(r.code, 200);
  assert.deepEqual(r.out.album, { kind: "album", token: "tok1", title: "Tungl", subtitle: "Eivør (2026)", source: "qobuz", image_key: "url-x.jpg", can_queue: true, can_favorite: true });
  assert.deepEqual(minted[0], [{ p: 1 }, { a: 1 }, "n1"]);
});

test("one the library has carries its own album; one Qobuz no longer has is a 404; names are required", async () => {
  assert.equal((await setup({ title: "Owned", artist: "X", play: {}, favItemId: null }).get({ artist: "X", album: "Tungl" })).out.album.album_offset, 7);
  assert.equal((await setup(null).get({ artist: "X", album: "Gone" })).code, 404);
  assert.equal((await setup(null).get({ artist: "", album: "Tungl" })).code, 400);
});

test("a pick found on TIDAL answers the engine's own album row, opened as a plugin's album page", async () => {
  const row = { kind: "playable", title: "Tungl", subtitle: "Eivør", album_page: true, go: "g1", play: "p1", url: "tidal://album:42" };
  const r = await setup(row).get({ artist: "Eivør", album: "Tungl", service: "tidal" });
  assert.equal(r.code, 200);
  assert.deepEqual(r.out, { app: row });
  assert.match((await setup(null).get({ artist: "X", album: "Gone", service: "tidal" })).out.error, /TIDAL/);
});
