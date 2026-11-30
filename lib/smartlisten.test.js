"use strict";
// What Smart Picks' seeds read, from this server's play log (lib/smartlisten.js): an album sat through is an album
// played, a few tracks are tracks; a row's album is never a coin toss between two of one title.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createSeedInput, whyOfBuild, SITTING_GAP } = require("./smartlisten");
const { splitArtistNames, artistKey } = require("./search");

const NOW = Date.UTC(2026, 10, 30);
const MIN = 60 * 1000;
const recs = [
  { title: "Spirit of Eden", subtitle: "Talk Talk", genre: "Rock", year: 1988 },
  { title: "Greatest Hits", subtitle: "Diana Ross", genre: "Soul", year: 1976 },
  { title: "Greatest Hits", subtitle: "Michael Bolton", genre: "Pop", year: 1995 },
  { title: "Köln Concert", subtitle: "Keith Jarrett", genre: "Jazz", year: 1975 },
];
/** [n] different tracks of [album] by [artist], 5 minutes apart, from [at]. */
const sat = (album, artist, n, at) => Array.from({ length: n }, (_, i) => ({ ts: at + i * 5 * MIN, album, artist, track: "T" + i }));
const make = (rows) => createSeedInput({ records: () => recs, rows: () => rows, split: splitArtistNames, canon: artistKey, now: () => NOW });

test("four different tracks in one sitting are an album played; three are three tracks", () => {
  const i = make([...sat("Spirit of Eden", "Talk Talk", 4, NOW - 86400000), ...sat("Köln Concert", "Keith Jarrett", 3, NOW - 3600000 * 5)]).input();
  assert.deepEqual(i.albumPlays.map((p) => p.key), ["spirit of eden|talk talk"]);
  assert.equal(i.trackPlays.filter((t) => t.key === "köln concert|keith jarrett").length, 3);
});

test("a gap of more than an hour starts a new sitting", () => {
  const at = NOW - 86400000;
  const rows = [...sat("Spirit of Eden", "Talk Talk", 2, at), ...sat("Spirit of Eden", "Talk Talk", 2, at + SITTING_GAP + 30 * MIN).map((r, k) => ({ ...r, track: "U" + k }))];
  assert.equal(make(rows).input().albumPlays.length, 0, "two halves an evening apart aren't one play");
});

test("a title two albums share goes to the one whose credit names the row's artist, else to neither", () => {
  const i = make([...sat("Greatest Hits", "Diana Ross", 5, NOW - 86400000), ...sat("Greatest Hits", "Somebody Else", 5, NOW - 3600000)]).input();
  assert.deepEqual(i.albumPlays.map((p) => p.key), ["greatest hits|diana ross"], "THE one: a play counted for every Greatest Hits");
  assert.equal(i.trackPlays.filter((t) => t.key === null).length, 5, "the unknown one is no library album's");
});

test("the seeds: the album played, and Tune's Never keeps an artist out", () => {
  const rows = [...sat("Spirit of Eden", "Talk Talk", 6, NOW - 86400000), ...sat("Köln Concert", "Keith Jarrett", 6, NOW - 2 * 86400000)];
  const s = make(rows);
  const names = s.seeds(new Set()).seeds.map((x) => x.name);
  assert.ok(names.includes("Talk Talk") && names.includes("Keith Jarrett"), names.join());
  const tune = { window: 2, adventure: 4, genres: {}, decades: {}, more: [], never: [{ canon: artistKey("Talk Talk"), name: "Talk Talk" }] };
  assert.ok(!s.seeds(new Set(), tune).seeds.some((x) => x.name === "Talk Talk"));
  const l = s.listened(new Set());
  assert.deepEqual(l.genres.map((g) => g.name).sort(), ["Jazz", "Rock"]);
  assert.deepEqual(l.decades.map((d) => d.name), ["1970s", "1980s"]);
});

test("Why these picks for a build: its seeds, the Tune it was built with, each pick's starting artists", () => {
  const rows = [...sat("Spirit of Eden", "Talk Talk", 6, NOW - 86400000)];
  const tune = { window: 4, adventure: 4, genres: {}, decades: {}, more: [], never: [] };
  const chosen = make(rows).seeds(new Set(), tune);
  const w = whyOfBuild("2026-11-30", chosen, ["Talk Talk"], tune, [{ artist: "Labradford", seeds: ["Talk Talk"] }, { artist: "Stretch", seeds: [] }]);
  assert.equal(w.seeds[0].name, "Talk Talk");
  assert.equal(w.seeds[0].used, false, "MusicBrainz didn't know it: said so");
  assert.deepEqual(w.picks, [{ artist: "Labradford", seeds: ["Talk Talk"] }, { artist: "Stretch", seeds: [] }]);
  assert.deepEqual(w.tuned, ["Listening window: All time"]);
  assert.equal(w.numbers.halfLifeDays, null, "All time is said as null");
});
