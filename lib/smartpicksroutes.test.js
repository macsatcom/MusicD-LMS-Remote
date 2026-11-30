"use strict";
// Smart Picks' Rebuild and Tune routes (lib/smartpicks-routes.js), on a stand-in app: a Tune is checked whole and
// saved, a save rebuilds today's picks as a TUNED rebuild (nothing favourited), and a pick's artists are matched by
// name on the server.
const test = require("node:test");
const assert = require("node:assert/strict");
const { mountSmartPicksRoutes } = require("./smartpicks-routes");
const { defaultTune } = require("./smarttune");
const { artistKey } = require("./search");

function harness(o = {}) {
  const routes = {};
  const app = { get: (p, h) => { routes["GET " + p] = h; }, post: (p, h) => { routes["POST " + p] = h; } };
  let saved = defaultTune();
  const rebuilds = [];
  mountSmartPicksRoutes(app, {
    connected: () => o.connected !== false, notConnected: (res) => res.status(503).json({ error: "not connected" }),
    rebuild: (tuned) => { rebuilds.push(tuned); return { ok: true, building: o.enabled !== false }; },
    tune: () => saved, saveTune: (t) => { saved = t; }, canon: artistKey,
    listened: async () => ({ genres: [{ name: "Jazz", share: 0.6 }], decades: [{ name: "1970s", share: 1 }] }),
    why: () => o.why || null,
  });
  const call = async (key, body, query) => {
    let status = 200, json = null;
    const res = { status(s) { status = s; return res; }, json(j) { json = j; return res; }, set() {} };
    await routes[key]({ body, query: query || {} }, res);
    return { status, json };
  };
  return { call, rebuilds, saved: () => saved };
}

test("GET tune: the Tune, the listening's genres and decades, the stops' names", async () => {
  const h = harness();
  const r = await h.call("GET /api/smart-picks/tune");
  assert.equal(r.status, 200);
  assert.equal(r.json.tune.window, 2);
  assert.equal(r.json.tune.adventure, 4);
  assert.deepEqual(r.json.windows, ["Recent", "6 weeks", "3 months", "A year", "All time"]);
  assert.deepEqual(r.json.adventures, ["Close", "Near", "Middle", "Wide", "Far"]);
  assert.equal(r.json.genres[0].name, "Jazz");
});

test("POST tune: saved and rebuilt as a tuned rebuild; a bad field refuses it all", async () => {
  const h = harness();
  const ok = await h.call("POST /api/smart-picks/tune", { tune: { window: 0, adventure: 1, genres: { Jazz: "more" }, decades: { "1970s": "never" } } });
  assert.equal(ok.status, 200);
  assert.equal(h.saved().window, 0);
  assert.deepEqual(h.rebuilds, [true], "a Tune change rebuilds, tuned");
  assert.equal(ok.json.rebuilding, true);
  const bad = await h.call("POST /api/smart-picks/tune", { tune: { window: 9, genres: { Rock: "more" } } });
  assert.equal(bad.status, 400);
  assert.equal(h.saved().window, 0, "nothing of a refused Tune is taken");
  assert.equal(h.saved().genres.Rock, undefined);
});

test("POST tune/artist: More or Never by name, matched as the server matches names", async () => {
  const h = harness();
  const r = await h.call("POST /api/smart-picks/tune/artist", { name: "P!nk", as: "more", names: ["Pink", "Talk Talk"] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.states, { Pink: "more", "Talk Talk": "none" }, "\"P!nk\" is \"Pink\" (search.artistKey)");
  const n = await h.call("POST /api/smart-picks/tune/artist", { name: "Pink", as: "never", names: ["P!nk"] });
  assert.deepEqual(n.json.tune.more, [], "an artist is More or Never, never both");
  assert.deepEqual(n.json.states, { "P!nk": "never" });
  assert.equal((await h.call("POST /api/smart-picks/tune/artist", { name: "", as: "more" })).status, 400);
});

test("Smart Picks off: saved, and said that nothing is rebuilt; Rebuild is an untuned rebuild", async () => {
  const h = harness({ enabled: false });
  const r = await h.call("POST /api/smart-picks/tune", { tune: { window: 4 } });
  assert.match(r.json.note, /switched off/);
  await h.call("POST /api/smart-picks/rebuild", {});
  assert.deepEqual(h.rebuilds, [true, false]);
});

test("GET why: the last build's, or null before one", async () => {
  assert.deepEqual((await harness().call("GET /api/smart-picks/why")).json, { why: null });
  const why = { day: "2026-11-30", seeds: [{ name: "Talk Talk", genre: "Rock" }] };
  assert.deepEqual((await harness({ why }).call("GET /api/smart-picks/why")).json, { why });
});
