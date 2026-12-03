// @ts-check
"use strict";
/*
 * Mallard's own tags (lib/tags.js, lib/tag-routes.js; bug-list item 83): tags on albums kept in data/tags.json — one
 * spelling per tag, added/taken off a selection, renamed (two become one), deleted — the file read again when it changes
 * under the store (the Lyrion mirror), the routes' answers, and the Library's Tag group (lib/libraryview.js).
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const express = require("express");
const makeTags = require("./tags");
const { mountTags } = require("./tag-routes");
const { makeLibraryView } = require("./libraryview");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "tags-"));

test("the rules: names tidied, one spelling in any letters, at most 20 an album, an album with none dropped", () => {
  assert.strictEqual(makeTags.clean("  Road \t  trip  "), "Road trip");
  assert.strictEqual(makeTags.clean("x".repeat(60)).length, makeTags.NAME_MAX);
  let rows = makeTags.setTags([], [{ key: "a", title: "A", artist: "X" }], ["Road trip", "road TRIP", " "], []);
  assert.deepStrictEqual(rows, [{ key: "a", title: "A", artist: "X", tags: ["Road trip"] }]);
  rows = makeTags.setTags(rows, [{ key: "a" }, { key: "b", title: "B", artist: "Y" }], ["ROAD TRIP", "Gym"], []);
  assert.deepStrictEqual(rows.map((r) => r.tags), [["Road trip", "Gym"], ["Road trip", "Gym"]], "the first spelling is kept");
  const many = Array.from({ length: 30 }, (_, i) => "T" + i);
  assert.strictEqual(makeTags.setTags([], [{ key: "c" }], many, [])[0].tags.length, makeTags.PER_ALBUM);
  rows = makeTags.setTags(rows, [{ key: "b" }], [], ["road trip", "gym"]);
  assert.deepStrictEqual(rows.map((r) => r.key), ["a"], "an album with no tags left is dropped");
  assert.deepStrictEqual(makeTags.listTags(makeTags.setTags(rows, [{ key: "z" }], ["apple"], [])), [{ name: "apple", count: 1 }, { name: "Gym", count: 1 }, { name: "Road trip", count: 1 }]);
});

test("rename merges into an existing tag's spelling; delete takes it off every album", () => {
  let rows = makeTags.setTags([], [{ key: "a" }], ["Gym", "Workout"], []);
  rows = makeTags.setTags(rows, [{ key: "b" }], ["Gym"], []);
  const merged = makeTags.renameTag(rows, "gym", "WORKOUT");
  assert.deepStrictEqual(merged.map((r) => r.tags), [["Workout"], ["Workout"]], "two tags became one, in Workout's spelling");
  assert.deepStrictEqual(makeTags.renameTag(rows, "Gym", "GYM").map((r) => r.tags), [["GYM", "Workout"], ["GYM"]], "a respelling");
  assert.deepStrictEqual(makeTags.removeTag(rows, "GYM").map((r) => r.tags), [["Workout"]]);
});

test("the store: kept in data/tags.json, its revision moves, and a file changed under it is read again", () => {
  const dir = tmp();
  try {
    const t = makeTags({ dataDir: dir });
    assert.deepStrictEqual(t.list(), []);
    const r0 = t.rev();
    t.set([{ key: "k", title: "T", artist: "A" }], ["Live"], []);
    assert.ok(t.rev() > r0);
    assert.deepStrictEqual(t.of("k"), ["Live"]);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, "tags.json"), "utf8")).albums[0].tags, ["Live"]);
    const r1 = t.rev();
    fs.writeFileSync(path.join(dir, "tags.json"), JSON.stringify({ albums: [{ key: "k", tags: ["Mirrored"] }] }));
    const later = new Date(Date.now() + 5000); fs.utimesSync(path.join(dir, "tags.json"), later, later);
    assert.ok(t.rev() > r1, "Lyrion's copy written in: the views kept by revision are dropped");
    assert.deepStrictEqual(t.of("k"), ["Mirrored"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the Library's Focus has a Tags group, and a tag change is seen by a kept view", () => {
  const dir = tmp();
  try {
    const t = makeTags({ dataDir: dir });
    const key = (/** @type {any} */ r) => r.title + "|" + r.subtitle;
    const recs = [{ offset: 0, title: "A", subtitle: "X", sortTitle: "a", sortArtist: "x" }, { offset: 1, title: "B", subtitle: "Y", sortTitle: "b", sortArtist: "y" }];
    const index = { builtAt: 1, records: recs, shown: recs };
    const lv = makeLibraryView({ index: () => index, plays: () => ({ getPlayedTitlesSince: () => new Set(), getPlayStats: () => new Map() }), labelName: () => null,
      tags: (r) => t.of(key(r)), tagsRev: t.rev });
    assert.strictEqual(lv.libraryView({ tag: "Live" }).length, 0);
    t.set([{ key: "B|Y" }], ["Live"], []);
    assert.deepStrictEqual(lv.libraryView({ tag: "Live" }).map((r) => r.offset), [1], "not the kept empty answer");
    assert.deepStrictEqual(lv.libraryView({ tag: "!Live" }).map((r) => r.offset), [0]);
    const g = lv.facets().facets.find((f) => f.id === "tag");
    assert.ok(g && g.label === "Tags" && g.values[0].value === "Live" && g.values[0].count === 1 && g.covered === 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the routes: an album's tags, set on a selection (a copy as its main), renamed, deleted", async () => {
  const dir = tmp();
  const recs = [{ offset: 0, title: "A", subtitle: "X" }, { offset: 1, title: "A (Deluxe)", subtitle: "X", versionOf: 0 }, { offset: 2, title: "B", subtitle: "Y" }];
  const index = { byOffset: new Map(recs.map((r) => [r.offset, r])) };
  const app = express(); app.use(express.json());
  mountTags(app, { tags: makeTags({ dataDir: dir }), index: () => index, ensureIndex: async () => {}, keyFor: (t, a) => t + "|" + a,
    view: (q) => recs.filter((r) => !q.artist || r.subtitle === q.artist) });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", () => r(null)));
  const base = "http://127.0.0.1:" + /** @type {any} */ (server.address()).port;
  /** @param {string} p @param {any} [body] @returns {Promise<{ status: number, j: any }>} */
  const call = async (p, body) => {
    const r = await fetch(base + p, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    return { status: r.status, j: await r.json() };
  };
  try {
    assert.strictEqual((await call("/api/tags/set", { offsets: [], add: ["x"] })).status, 400);
    assert.strictEqual((await call("/api/tags/set", { offsets: [0], add: [" "] })).status, 400);
    assert.strictEqual((await call("/api/tags/set", { offsets: [9], add: ["x"] })).status, 404);
    const set = await call("/api/tags/set", { offsets: [1, 0, 2], add: ["Live"] });
    assert.deepStrictEqual(set.j, { ok: true, count: 2, tags: [{ name: "Live", count: 2, artists: 0, tracks: 0 }] }, "the copy is its main: two albums, not three");
    assert.deepStrictEqual((await call("/api/tags/album?offset=1")).j, { tags: ["Live"], all: [{ name: "Live", count: 2, artists: 0, tracks: 0 }] });
    assert.strictEqual((await call("/api/tags/album?offset=7")).status, 404);
    assert.deepStrictEqual((await call("/api/tags/rename", { from: "live", to: "Concerts" })).j.tags, [{ name: "Concerts", count: 2, artists: 0, tracks: 0 }]);
    assert.strictEqual((await call("/api/tags/rename", { from: "Concerts" })).status, 400);
    assert.deepStrictEqual((await call("/api/tags/delete", { name: "concerts" })).j, { ok: true, tags: [] });
    assert.deepStrictEqual((await call("/api/tags")).j, { tags: [] });
    // an album grid's ⋯ Tags… for the whole page (item 155): every album its Library view shows, none sent one by one
    assert.deepStrictEqual((await call("/api/tags/set", { view: { artist: "X" }, add: ["Page"] })).j, { ok: true, count: 1, tags: [{ name: "Page", count: 1, artists: 0, tracks: 0 }] });
    assert.deepStrictEqual((await call("/api/tags/set", { view: {}, add: ["Page"] })).j.tags, [{ name: "Page", count: 2, artists: 0, tracks: 0 }]);
    assert.strictEqual((await call("/api/tags/set", { view: [], add: ["Page"] })).status, 400, "a view is an object");
  } finally { server.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("artists and tracks (item 156): tagged, read back, a tag's page with all three, its tracks played from one", async () => {
  const dir = tmp();
  const recs = [{ offset: 0, title: "A", subtitle: "X", image_key: "ka", artistNames: [{ name: "X" }] },
    { offset: 1, title: "B", subtitle: "P!nk & X", image_key: "kb", artistNames: [{ name: "P!nk" }, { name: "X" }] }];
  const TRACKS = /** @type {Record<number, any[]>} */ ({ 0: [{ id: "10", title: "Intro", duration: 60 }, { id: "11", title: "Song" }, { id: "12", title: "intro" }],
    1: [{ id: "20", title: "Hit", artist: "P!nk", duration: 200.5 }] });
  const index = { byOffset: new Map(recs.map((r) => [r.offset, r])), records: recs, shown: recs };
  /** @type {any[]} */ const played = [];
  const app = express(); app.use(express.json());
  mountTags(app, { tags: makeTags({ dataDir: dir }), index: () => index, ensureIndex: async () => {}, keyFor: (t, a) => t + "|" + a,
    view: (q) => recs.filter((r) => !q.tag || ["A|X"].includes(r.title + "|" + r.subtitle)), albumOut: (r) => ({ offset: r.offset, title: r.title }),
    tracksFor: async (r) => TRACKS[r.offset], play: async (z, ids, m) => { played.push([z, ids, m]); } });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", () => r(null)));
  const base = "http://127.0.0.1:" + /** @type {any} */ (server.address()).port;
  /** @param {string} p @param {any} [body] @returns {Promise<{ status: number, j: any }>} */
  const call = async (p, body) => {
    const r = await fetch(base + p, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    return { status: r.status, j: await r.json() };
  };
  try {
    assert.deepStrictEqual((await call("/api/tags/set", { artists: ["P!nk", "Pink", " "], add: ["Gym"] })).j.count, 1, "P!nk and Pink are one artist");
    assert.deepStrictEqual((await call("/api/tags/artist?name=Pink")).j.tags, ["Gym"]);
    assert.strictEqual((await call("/api/tags/artist?name=")).status, 400);
    assert.deepStrictEqual((await call("/api/tags/set", { tracks: [{ offset: 0, index: 2 }, { offset: 1, index: 0 }, { offset: 0, index: 9 }, { offset: 5, index: 0 }], add: ["gym"] })).j,
      { ok: true, count: 2, tags: [{ name: "Gym", count: 0, artists: 1, tracks: 2 }] }, "the second intro and the hit; one spelling");
    assert.strictEqual((await call("/api/tags/set", { tracks: [{ offset: 5, index: 0 }], add: ["gym"] })).status, 404);
    assert.deepStrictEqual((await call("/api/tags/tracks?offset=0")).j.tracks, [[], [], ["Gym"]], "the first Intro is another track");
    await call("/api/tags/set", { offsets: [0], add: ["Gym"] });
    const page = (await call("/api/tags/page?name=GYM")).j;
    assert.deepStrictEqual(page, { name: "Gym", albums: [{ offset: 0, title: "A" }], album_count: 1, artists: [{ name: "P!nk", albumCount: 1, image_key: "kb" }],
      tracks: [{ offset: 0, index: 2, title: "intro", artist: "X", album: "A", image_key: "ka" }, { offset: 1, index: 0, title: "Hit", artist: "P!nk", album: "B", image_key: "kb", length: 200.5 }],
      missing: 0 });
    assert.deepStrictEqual((await call("/api/tags/play", { name: "gym", from: 1, kind: "play_now", zone_or_output_id: "p1" })).j, { ok: true, action: "play_now", played: 1 });
    assert.deepStrictEqual((await call("/api/tags/play", { name: "gym", kind: "queue", zone_or_output_id: "p1" })).j.played, 2);
    assert.deepStrictEqual((await call("/api/tags/play", { name: "gym", one: true, kind: "play_next", zone_or_output_id: "p1" })).j.played, 1);
    assert.deepStrictEqual(played, [["p1", ["20"], "now"], ["p1", ["12", "20"], "queue"], ["p1", ["12"], "next"]]);
    assert.strictEqual((await call("/api/tags/play", { name: "nope", kind: "queue", zone_or_output_id: "p1" })).status, 409);
    assert.strictEqual((await call("/api/tags/play", { name: "gym", kind: "x", zone_or_output_id: "p1" })).status, 400);
    assert.deepStrictEqual((await call("/api/tags/rename", { from: "gym", to: "Run" })).j.tags, [{ name: "Run", count: 1, artists: 1, tracks: 2 }], "renamed everywhere");
    assert.deepStrictEqual((await call("/api/tags/delete", { name: "run" })).j.tags, [], "deleted everywhere");
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, "tags.json"), "utf8")), { albums: [], artists: [], tracks: [] });
  } finally { server.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
