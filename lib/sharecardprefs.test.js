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
  assert.deepEqual(s.call("GET").out, { review: true, genres: false });
  assert.deepEqual(s.prefs.card(), { review: true, genres: false });
  assert.deepEqual(s.call("POST", { review: false }).out, { ok: true, review: false, genres: false });
  assert.equal(s.settings().shareCardReview, false);
  assert.deepEqual(s.prefs.card(), { review: false, genres: false });
  assert.deepEqual(s.call("GET").out, { review: false, genres: false });
  assert.deepEqual(s.call("POST", { review: true }).out, { ok: true, review: true, genres: false });
});

test("the genre line (item 199): off by default, switched on alone, the review left as it was", () => {
  const s = setup({ shareCardReview: false });
  assert.deepEqual(s.call("POST", { genres: true }).out, { ok: true, review: false, genres: true });
  assert.equal(s.settings().shareCardGenres, true);
  assert.deepEqual(s.prefs.card(), { review: false, genres: true });
  assert.deepEqual(s.call("POST", { review: true, genres: false }).out, { ok: true, review: true, genres: false });
});

test("only true or false is taken", () => {
  const s = setup({ shareCardReview: false });
  assert.equal(s.call("POST", { review: "no" }).code, 400);
  assert.equal(s.call("POST", { genres: 1 }).code, 400);
  assert.equal(s.call("POST", { review: true, genres: "yes" }).code, 400);
  assert.equal(s.call("POST", {}).code, 400);
  assert.deepEqual(s.prefs.card(), { review: false, genres: false }, "a refused change changes nothing");
});

test("the page's card leaves the review out while the switch is off", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "share-sheet.js"), "utf8");
  const m = /\n {2}function cardFields\(j\) \{[\s\S]*?\n {2}\}\n/.exec(src);
  assert.ok(m, "cardFields not found in share-sheet.js");
  const L = { trimReview: (t) => t };
  const cardFields = new Function("L", m[0] + "; return cardFields;")(L);
  const j = { year: 2006, album: { score: 8, isBestNewMusic: true, description: "Good. Very good.", descriptionSource: "Music & Artist Information (LMS)", descriptionOrigin: "Wikipedia" } };
  assert.equal(cardFields(j).review, "Good. Very good.");
  assert.equal(cardFields(j).reviewSource, "(Source: Wikipedia)", "the words' own source alone, not the plugin (item 200)");
  assert.equal(cardFields({ year: 2006, album: { description: "Good.", descriptionSource: "Music & Artist Information (LMS)" } }).reviewSource, "", "none said: no line");
  assert.equal(cardFields({ ...j, card: { review: true } }).review, "Good. Very good.");
  const off = cardFields({ ...j, card: { review: false } });
  assert.deepEqual([off.review, off.reviewSource, off.releaseRaw], ["", "", "2006"]);
  assert.equal(off.score, undefined, "no Pitchfork score on the card (item 201)");
  assert.equal(off.signature, "2006||||");
});

test("the page's card carries the genres only while that switch is on, four at most (item 199)", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "share-sheet.js"), "utf8");
  const m = /\n {2}function cardFields\(j\) \{[\s\S]*?\n {2}\}\n/.exec(src);
  const cardFields = new Function("L", m[0] + "; return cardFields;")({ trimReview: (t) => t });
  const g = ["Alternative & Indie", "Shoegaze", "Dream Pop", "Noise Pop", "Rock"];
  assert.deepEqual(cardFields({ year: 1991, genres: g }).genres, [], "no card: off");
  assert.deepEqual(cardFields({ year: 1991, genres: g, card: { genres: false } }).genres, []);
  assert.deepEqual(cardFields({ year: 1991, genres: g, card: { review: true } }).genres, [], "an older answer's card, without the switch: off");
  const on = cardFields({ year: 1991, genres: g, card: { genres: true } });
  assert.deepEqual(on.genres, g.slice(0, 4));
  assert.equal(on.signature, "1991|||Alternative & Indie/Shoegaze/Dream Pop/Noise Pop|");
  assert.deepEqual(cardFields(null).genres, []);
});

test("both apps' Appearance say the same of the genre line (item 199)", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
  const kt = fs.readFileSync(path.join(__dirname, "..", "android", "app", "src", "main", "java", "com", "musicd", "mallard", "SettingsMallard.kt"), "utf8");
  const web = /Genres on the share card <button class="settings-info-btn" data-info="([^"]*)"[\s\S]*?id="share-card-genres"[\s\S]*?<div class="settings-note">([^<]*)</.exec(html);
  const app = /SetupRow\("Genres on the share card", Modifier, Modifier\.clickable \{ info\("([^"]*)"\) \}\)[\s\S]*?SetupNote\("([^"]*)"/.exec(kt);
  assert.ok(web && app, "the row in both apps");
  assert.equal(web[1].replace(/&amp;/g, "&"), app[1]);
  assert.equal(web[2], app[2]);
  assert.match(kt, /JSONObject\(\)\.put\("genres", genres\)/, "Mallard saves only its own switch");
  assert.doesNotMatch(html.slice(html.indexOf('id="share-card-genres"'), html.indexOf('id="share-card-genres"') + 80), /checked/, "off until switched on");
});

test("the page's card wears the album's service: the extras' own, Qobuz's or TIDAL's only (item 201)", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "share-sheet.js"), "utf8");
  const m = /\n {2}function cardFields\(j\) \{[\s\S]*?\n {2}\}\n/.exec(src);
  const cardFields = new Function("L", m[0] + "; return cardFields;")({ trimReview: (t) => t });
  assert.equal(cardFields({ source: "tidal" }).source, "tidal");
  assert.equal(cardFields({ source: "qobuz" }).signature, "||||qobuz");
  assert.equal(cardFields({ source: "spotify" }).source, "");
  assert.equal(cardFields(null).source, "");
  assert.match(src, /source: input\.source \|\| f\.source/, "what the screen says first");
  assert.match(src, /source: np\.source \|\| ""/, "Now playing's track");
  assert.match(src, /source: a\.source \|\| ""/, "the album page's album");
});
