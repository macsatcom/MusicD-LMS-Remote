"use strict";
// TAGS ON ARTISTS AND TRACKS ARE THE SAME IN THE PLUGIN AND THE SERVER (bug-list item 156): lib/tags.js and the
// plugin's Tags.pm run over one table (lms-plugin/test/parity.pl runs the Perl). Change one, change both.
// (The album half's cases live in lib/plugin-parity.test.js.)
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { execFileSync } = require("child_process");
const T = require("./tags");

/** The plugin's answers to [calls] ({ module, fn, args }). */
function perl(calls) {
  const out = execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 });
  return JSON.parse(out.toString("utf8"));
}
const one = (fn, args) => perl([{ module: "Tags", fn, args }])[0];

const DOC = {
  albums: [{ key: "a|x", title: "A", artist: "X", tags: ["Gym", "Sunday"] }],
  artists: [{ key: "pink", name: "P!nk", tags: [" road  trip", "gym"] }, { key: "pink", name: "dup", tags: ["x"] }, { key: "", name: "n", tags: ["y"] },
    { key: "low", name: null, tags: [] }, null, { key: "mogwai", name: "Mogwai", tags: ["Évening"] }],
  tracks: [{ key: "a|x\u0001intro", title: "Intro", artist: "X", album: "A", albumArtist: "X", tags: ["Gym", "Morning"] }, { key: "b", tags: ["Sunday"] }, "s"],
};

test("A whole document is read the same, its tags listed the same across albums, artists and tracks (item 156)", () => {
  for (const d of [DOC, { albums: [] }, [], null, { artists: "no", tracks: 3 }, { albums: DOC.albums, tracks: DOC.tracks }]) {
    assert.deepEqual(one("docOf", [d]), T.docOf(d), "doc " + JSON.stringify(d).slice(0, 40));
  }
  const d = T.docOf(DOC);
  assert.deepEqual(one("listAll", [d]), T.listAll(d), "list");
  assert.deepEqual(T.listAll(d).find((t) => t.name === "Gym"), { name: "Gym", count: 1, artists: 1, tracks: 1 }, "one spelling, three counts");
});

test("Artists and tracks are tagged, renamed and untagged the same; one spelling across the kinds (item 156)", () => {
  const d = T.docOf(DOC), all = d.albums.concat(d.artists, d.tracks);
  const ARTISTS = [{ key: "pink", name: "P!nk" }, { key: "low", name: "Low" }, { key: "" }, null];
  const TRACKS = [{ key: "a|x\u0001outro", title: "Outro", artist: "X", album: "A", albumArtist: "X" }, { key: "b", title: "B" }];
  for (const [add, remove] of [[["GYM", "New"], []], [[], ["gym", "road trip"]], [["sunday"], ["morning"]]]) {
    assert.deepEqual(one("setArtists", [d.artists, ARTISTS, add, remove, all]), T.setArtists(d.artists, ARTISTS, add, remove, all), "artists " + add + "/" + remove);
    assert.deepEqual(one("setTracks", [d.tracks, TRACKS, add, remove, all]), T.setTracks(d.tracks, TRACKS, add, remove, all), "tracks " + add + "/" + remove);
  }
  assert.equal(T.setArtists(d.artists, ARTISTS, ["GYM"], [], all).find((r) => r.key === "low").tags[0], "Gym", "spelled as the album's tag");
  for (const [f, t] of [["gym", "Sunday"], ["Morning", "Dawn"], ["Évening", "évening"], ["", "x"], ["nope", "Gym"]]) {
    assert.deepEqual(one("renameAll", [d, f, t]), T.renameAll(d, f, t), "rename " + f + " → " + t);
  }
  for (const n of ["GYM", "Sunday", "nope", ""]) assert.deepEqual(one("removeAll", [d, n]), T.removeAll(d, n), "remove " + n);
});

test("An artist's key and each track's key are made the same (item 156)", () => {
  const NAMES = ["P!nk", "  Ke$ha ", "Björk", "!!!", "", null, "AC/DC", "The  Beatles"];
  assert.deepEqual(perl(NAMES.map((n) => ({ module: "Tags", fn: "artistKeyOf", args: [n] }))), NAMES.map(T.artistKeyOf), "artists");
  assert.equal(T.artistKeyOf("P!nk"), T.artistKeyOf("Pink"), "P!nk is Pink");
  assert.equal(T.artistKeyOf("!!!"), "!!!", "a name of symbols keeps its own letters");
  const TITLES = ["Intro", "Interlude", " interlude", "Song  One", "Interlude", null, "Ünder"];
  for (const k of ["a|x", "", null]) assert.deepEqual(one("trackKeys", [k, TITLES]), T.trackKeys(k, TITLES), "tracks of " + k);
  const keys = T.trackKeys("a|x", TITLES);
  assert.equal(new Set(keys).size, keys.length, "a title met again is another key");
  assert.equal(keys[2], "a|x\u0001interlude\u00012", "the second Interlude");
});
