// @ts-check
"use strict";
/* The release-date finder (lib/releasedates.js, item 85): what is kept, what isn't, and the records stamped. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const RD = require("./releasedates");

/** @param {Record<string, { status: number, json?: any }>} answers */
function setup(answers, records) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rd-"));
  const asked = /** @type {string[]} */ ([]);
  let changed = 0;
  const rd = RD.makeReleaseDates({ dataDir: dir, records: () => records, changed: () => { changed++; },
    fetchJson: async (url) => { const id = decodeURIComponent(url.split("/").pop().split("?")[0]); asked.push(id); return answers[id] || { status: 503 }; } });
  return { rd, dir, asked, changed: () => changed };
}

test("found dates are stamped and kept; a release MusicBrainz hasn't is kept as none; a failure is asked again", async () => {
  const records = [{ mbid: "a", year: 2007 }, { mbid: "b", year: 1997 }, { mbid: "gone" }, { mbid: "busy" }, { mbid: "a", year: 2007 }, { year: 1999 }];
  const answers = { a: { status: 200, json: { date: "2007-12-03", "release-group": { "first-release-date": "2007-10-10" } } },
    b: { status: 200, json: { date: "1997-05" } }, gone: { status: 404 } };
  const s = setup(answers, records);
  await s.rd.sweep();
  assert.deepEqual(s.asked.sort(), ["a", "b", "busy", "gone"], "each release once, a version sharing it costs nothing");
  assert.equal(records[0].released, "2007-10-10");
  assert.equal(records[4].released, "2007-10-10");
  assert.equal(records[1].released, "1997-05");
  assert.equal(records[2].released, undefined);
  assert.ok(s.changed() > 0, "the Library's views were told");
  const kept = JSON.parse(fs.readFileSync(path.join(s.dir, "cache", "release-dates.json"), "utf8")).dates;
  assert.deepEqual(kept, { a: "2007-10-10", b: "1997-05", gone: "" }, "a 503 is not kept");
  s.asked.length = 0;
  await s.rd.sweep();
  assert.deepEqual(s.asked, ["busy"], "the next pass asks only what failed");
  fs.rmSync(s.dir, { recursive: true, force: true });
});

test("five failures in a row end the pass", async () => {
  const records = Array.from({ length: 9 }, (_, i) => ({ mbid: "x" + i }));
  const s = setup({}, records);
  await s.rd.sweep();
  assert.equal(s.asked.length, 5);
  fs.rmSync(s.dir, { recursive: true, force: true });
});

test("the sort's key: the date, else the year, else nothing", () => {
  assert.equal(RD.sortKey({ released: "1997-05", year: 1997 }), "1997-05");
  assert.equal(RD.sortKey({ year: 1999 }), "1999");
  assert.equal(RD.sortKey({ year: 0 }), null);
  assert.equal(RD.sortKey({}), null);
});
