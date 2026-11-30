"use strict";
// The Qobuz favourites as the server keeps them (lib/qobuzfavcache.js, bug-list item 58): a failed read never makes them
// none; an old list answers at once while it is read again; one walk at a time.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeQobuzFavs } = require("./qobuzfavcache");

function setup() {
  let t = 1000, answer = [{ title: "Tungl", artist: "Eivør" }], walks = 0, hold = null;
  const lms = { qobuzFavoriteAlbums: async () => { walks++; if (hold) await hold; if (answer instanceof Error) throw answer; return answer; } };
  const f = makeQobuzFavs({ source: () => ({ lms, player: "p" }), key: (a, b) => a + "|" + b, log: { debug() {} }, ttlMs: 60000, now: () => t });
  return { f, set: (a) => { answer = a; }, tick: (ms) => { t += ms; }, walks: () => walks, hold: (p) => { hold = p; } };
}

test("the first read is waited for; then it is known", async () => {
  const s = setup();
  const c = await s.f.get();
  assert.equal(c.read, true);
  assert.ok(c.keys.has("Tungl|Eivør"));
});

test("a read that fails or stops part-way (null) keeps what was known — never none", async () => {
  const s = setup();
  await s.f.get();
  s.set(null); s.tick(61000);
  await s.f.get(true);
  assert.ok(s.f.cache().keys.has("Tungl|Eivør"), "a part-way read isn't the list");
  s.set(new Error("socket hang up")); s.f.forget();
  await s.f.get(true);
  assert.ok(s.f.cache().keys.has("Tungl|Eivør"), "nor a failed one");
});

test("known and old: answered at once while it is read again behind, one walk however many ask", async () => {
  const s = setup();
  await s.f.get();
  let open; s.hold(new Promise((r) => { open = r; }));
  s.set([{ title: "Tungl", artist: "Eivør" }, { title: "Slør", artist: "Eivør" }]); s.tick(61000);
  const before = s.walks();
  const a = await s.f.get(), b = await s.f.get();
  assert.ok(!a.keys.has("Slør|Eivør") && a === b, "the known list, at once");
  assert.equal(s.walks(), before + 1, "one walk");
  open(); await new Promise((r) => setTimeout(r, 0));
  assert.ok(s.f.cache().keys.has("Slør|Eivør"), "the new one once read");
});

test("never read: not known (read false), whatever the keys say", async () => {
  const lms = { qobuzFavoriteAlbums: async () => null };
  const f = makeQobuzFavs({ source: () => ({ lms, player: "p" }), key: (a, b) => a + "|" + b, log: { debug() {} } });
  assert.equal((await f.get()).read, false);
});
