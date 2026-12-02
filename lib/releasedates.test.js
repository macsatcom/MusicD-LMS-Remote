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

test("Qobuz is the second source: asked only where MusicBrainz has no date, its own import by id, kept by album; a helper that can't say isn't kept", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rdq-"));
  const records = [{ mbid: "a", title: "Kid A", subtitle: "Radiohead" }, { mbid: "gone", title: "Amnesiac", subtitle: "Radiohead" },
    { title: "OK Computer", subtitle: "Radiohead", extid: "qobuz:album:9" }, { title: "Nowhere", subtitle: "Nobody" }, { mbid: "busy", title: "Pablo Honey", subtitle: "Radiohead" }];
  const answers = /** @type {Record<string, any>} */ ({ a: { status: 200, json: { date: "2000-10-02" } }, gone: { status: 404 } });
  const terms = /** @type {string[]} */ ([]);
  let old = false;
  const qobuz = async (/** @type {string} */ term) => {
    terms.push(term);
    if (old) return [{ id: "1", title: "Amnesiac", artist: "Radiohead" }];   // a helper from before `released`
    return { "Radiohead Amnesiac": [{ id: "2", title: "Amnesiac", artist: "Radiohead", released: "2001-06-05" }, { id: "3", title: "Amnesiac", artist: "Radiohead", released: "2009-08-31" }],
      "Radiohead OK Computer": [{ id: "8", title: "OK Computer", artist: "Radiohead", released: "1997-05-21" }, { id: "9", title: "OK Computer OKNOTOK", artist: "Radiohead", released: "2017-06-23" }],
      "Nobody Nowhere": [] }[term] || null;
  };
  const make = () => RD.makeReleaseDates({ dataDir: dir, records: () => records, changed: () => {}, pause: 0, qobuz,
    fetchJson: async (url) => answers[decodeURIComponent(url.split("/").pop().split("?")[0])] || { status: 503 } });
  try {
    old = true;
    await make().sweep();
    assert.equal(records[1].released, undefined, "an old helper's answer (no `released`) is not kept");
    old = false;
    await make().sweep();
    assert.deepEqual(terms.slice(1).sort(), ["Nobody Nowhere", "Radiohead Amnesiac", "Radiohead OK Computer"], "never Kid A (MusicBrainz has it) nor Pablo Honey (not answered yet)");
    assert.deepEqual(records.map((r) => /** @type {any} */ (r).released), ["2000-10-02", "2001-06-05", "2017-06-23", undefined, undefined],
      "MusicBrainz's; Qobuz's earliest; the library's own Qobuz import by its id; none");
    const kept = JSON.parse(fs.readFileSync(path.join(dir, "cache", "release-dates.json"), "utf8"));
    assert.equal(kept.qobuz[RD.qobuzKey(records[3])], "", "Qobuz has none: kept, not asked again");
    terms.length = 0;
    await make().sweep();
    assert.deepEqual(terms, [], "nothing asked twice");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the release group is kept beside the date and stamped (item 121); a release asked before groups were kept is asked once more", async () => {
  const G = "f5093c06-23e3-404f-aeaa-40f72885ee3a";
  const records = [{ mbid: "a" }, { mbid: "old" }, { mbid: "gone" }];
  const answers = { a: { status: 200, json: { date: "2007", "release-group": { id: G, "first-release-date": "2007-10-10" } } },
    old: { status: 200, json: { date: "1997", "release-group": { id: G.replace("f", "e") } } }, gone: { status: 404 } };
  const s = setup(answers, records);
  fs.mkdirSync(path.join(s.dir, "cache"), { recursive: true });
  fs.writeFileSync(path.join(s.dir, "cache", "release-dates.json"), JSON.stringify({ dates: { old: "1997" } }));
  let regrouped = 0;
  const rd = RD.makeReleaseDates({ dataDir: s.dir, records: () => records, changed: (g) => { if (g) regrouped++; },
    fetchJson: async (url) => { const id = decodeURIComponent(url.split("/").pop().split("?")[0]); s.asked.push(id); return answers[id] || { status: 503 }; } });
  await rd.sweep();
  assert.deepEqual(s.asked.sort(), ["a", "gone", "old"], "the one dated before groups were kept, asked again");
  assert.deepEqual(records.map((r) => r.mbGroup), [G, G.replace("f", "e"), undefined]);
  assert.ok(regrouped > 0, "the versions are grouped again");
  const kept = JSON.parse(fs.readFileSync(path.join(s.dir, "cache", "release-dates.json"), "utf8"));
  assert.deepEqual(kept.groups, { a: G, old: G.replace("f", "e"), gone: "" });
  s.asked.length = 0; await rd.sweep();
  assert.deepEqual(s.asked, [], "nothing asked twice");
  fs.rmSync(s.dir, { recursive: true, force: true });
});
