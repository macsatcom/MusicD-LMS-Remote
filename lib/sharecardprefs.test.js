"use strict";
// The share card's review switch (lib/sharecardprefs.js, bug-list item 35): the server's one setting, on by default,
// carried on /api/album/extras as `card`, and the page's card leaving the review out when it says so (share-sheet.js's
// cardFields, read out of the file as lib/favourites.test.js reads app.js's keyFor; Mallard's CardFields.parse is
// ShareCardTest's half).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { mountShareCardPrefs } = require("./sharecardprefs");

function setup(stored) {
  let settings = stored || {};
  const routes = {};
  const app = { get: (p, f) => { routes["GET " + p] = f; }, post: (p, f) => { routes["POST " + p] = f; } };
  const prefs = mountShareCardPrefs(app, { load: () => settings, save: (patch) => { settings = { ...settings, ...patch }; return settings; } });
  const call = (method, body) => { let out = null, code = 200; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } };
    routes[method + " /api/settings/share-card"](method === "GET" ? { query: {} } : { body }, res); return { code, out }; };
  return { prefs, call, settings: () => settings };
}

test("on by default; switched off it is kept and the extras' card says so", () => {
  const s = setup();
  assert.deepEqual(s.call("GET").out, { review: true });
  assert.deepEqual(s.prefs.card(), { review: true });
  assert.deepEqual(s.call("POST", { review: false }).out, { ok: true, review: false });
  assert.equal(s.settings().shareCardReview, false);
  assert.deepEqual(s.prefs.card(), { review: false });
  assert.deepEqual(s.call("GET").out, { review: false });
  assert.deepEqual(s.call("POST", { review: true }).out, { ok: true, review: true });
});

test("only true or false is taken", () => {
  const s = setup({ shareCardReview: false });
  assert.equal(s.call("POST", { review: "no" }).code, 400);
  assert.equal(s.call("POST", {}).code, 400);
  assert.deepEqual(s.prefs.card(), { review: false }, "a refused change changes nothing");
});

test("the page's card leaves the review out while the switch is off", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "share-sheet.js"), "utf8");
  const m = /\n {2}function cardFields\(j\) \{[\s\S]*?\n {2}\}\n/.exec(src);
  assert.ok(m, "cardFields not found in share-sheet.js");
  const L = { trimReview: (t) => t };
  const cardFields = new Function("L", m[0] + "; return cardFields;")(L);
  const j = { year: 2006, album: { score: 8, isBestNewMusic: true, description: "Good. Very good.", descriptionSource: "Wikipedia" } };
  assert.equal(cardFields(j).review, "Good. Very good.");
  assert.equal(cardFields({ ...j, card: { review: true } }).review, "Good. Very good.");
  const off = cardFields({ ...j, card: { review: false } });
  assert.deepEqual([off.review, off.reviewSource, off.releaseRaw, off.score, off.bestNewMusic], ["", "", "2006", 8, true]);
  assert.equal(off.signature, "2006|||8|true");
});
