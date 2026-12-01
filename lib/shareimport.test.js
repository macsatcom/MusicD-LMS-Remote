"use strict";
// A playlist share resolved against the library (lib/shareimport.js): never a coin toss.
const test = require("node:test");
const assert = require("node:assert/strict");
const search = require("./search");
const SI = require("./shareimport");

const lib = (rows) => { const index = search.makeIndex(); search.loadRecords(index, rows); return index; };

test("a credit listing several artists is found by the one the share names, once", () => {
  const index = lib([{ id: "1", offset: 0, title: "Watch the Throne", subtitle: "Jay-Z & Kanye West" }, { id: "4", offset: 3, title: "Watch the Throne", subtitle: "A Tribute Band" },
    { id: "2", offset: 1, title: "Duets", subtitle: "Ann & Bob" },
    { id: "3", offset: 2, title: "Duets", subtitle: "Ann & Cy" }]);
  const hit = SI.resolveEntry(index, { title: "Otis", creator: "Kanye West", album: "Watch the Throne" });
  assert.equal(hit && hit.offset, 0, "one album credits Kanye West among others");
  assert.equal(SI.resolveEntry(index, { title: "Duet", creator: "Ann", album: "Duets" }), null, "two do: a coin toss, refused");
});

test("an artist of symbols alone matches no other by credit", () => {
  const index = lib([{ id: "1", offset: 0, title: "!!!", subtitle: "!!!" }, { id: "2", offset: 1, title: "+", subtitle: "Ed Sheeran" }]);
  assert.equal(SI.resolveEntry(index, { title: "Heart", creator: "@@@", album: "÷" }), null);
});

test("a stored playlist's tracks carry the album's own track number, else their place", () => {
  assert.deepEqual(SI.playlistEntries([{ title: "A", trackNum: 7, duration: 61.5 }, { title: "B" }]).map((e) => [e.track_no, e.duration_ms]), [[7, 61500], [2, null]]);
});
