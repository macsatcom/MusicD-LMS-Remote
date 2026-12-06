"use strict";
// WHICH SERVICE AN ALBUM OR A TRACK IS FROM, THE SAME IN THE PLUGIN AND THE SERVER: Spotify (Spotty) and YouSee/Telmore
// Musik (Music247e) beside Qobuz and TIDAL. lib/lms.js albumRecord = Rows.pm, lib/discography.js sourceOf =
// Discography.pm, lib/zonesview.js trackSource = Zones.pm (lms-plugin/test/parity.pl runs the Perl).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { execFileSync } = require("child_process");
const { albumRecord } = require("./lms")._internal;
const { sourceOf } = require("./discography");
const { trackSource } = require("./zonesview");

/** The plugin's answers to [calls] ({ module, fn, args }). */
function perl(calls) {
  const out = execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 });
  return JSON.parse(out.toString("utf8"));
}

const EXTIDS = ["qobuz:album:1", "tidal:album:2", "wimp:album:3", "spotify:album:4aawyAB9vmqN3uQ7FjRGTy", "SPOTIFY:album:x",
  "music247e:yousee:album:123", "music247e:telmore:album:9", "MUSIC247E:YouSee:album:5", "music247e:other:album:1", "", null];
const WANT = ["qobuz", "tidal", "tidal", "spotify", "spotify", "yousee", "telmore", "yousee", null, null, null];

test("an album's service: Spotify, YouSee and Telmore beside Qobuz and TIDAL", () => {
  const rows = EXTIDS.map((extid, i) => ({ id: i + 1, album: "A", artist: "B", extid }));
  const js = rows.map((r, i) => albumRecord(r, i));
  assert.deepEqual(js.map((r) => r.source), WANT);
  assert.deepEqual(perl(rows.map((r, i) => ({ module: "Rows", fn: "albumRecord", args: [r, i] }))), js);
});

test("a local file whose path says spotify or music247e is still the library's", () => {
  const rows = [{ id: 1, album: "A", url: "file:///music/spotify-rip/a.flac" }, { id: 2, album: "B", url: "file:///music247e/x.flac" }];
  const js = rows.map((r, i) => albumRecord(r, i));
  assert.deepEqual(js.map((r) => r.source), [null, null]);
  assert.deepEqual(perl(rows.map((r, i) => ({ module: "Rows", fn: "albumRecord", args: [r, i] }))), js);
});

test("an artist page's album says the same service", () => {
  const recs = EXTIDS.map((extid) => ({ extid }));
  const js = recs.map(sourceOf);
  assert.deepEqual(js, WANT.map((w) => w || "library"));
  assert.deepEqual(perl(recs.map((r) => ({ module: "Discography", fn: "sourceOf", args: [r] }))), js);
});

test("a playing Spotify track wears Spotify's mark; a Music247e one none (its address doesn't say which service)", () => {
  const urls = ["spotify://track:1", "SPOTIFY://track:2", "music247e://acc/1", "file:///spotify/a.flac"];
  const js = urls.map(trackSource);
  assert.deepEqual(js, ["spotify", "spotify", null, null]);
  assert.deepEqual(perl(urls.map((u) => ({ module: "Zones", fn: "trackSource", args: [u] }))), js);
});

test("the Library's Source filter lists Spotify, YouSee and Telmore after Qobuz and TIDAL, the same in both", () => {
  const fs = require("fs"), os = require("os");
  const LV = require("./libraryview");
  const search = require("./search");
  const SRC = ["telmore", "spotify", null, "yousee", "tidal", "qobuz"];
  const rows = SRC.map((source, n) => ({ id: String(900 + n), offset: n, title: "T" + n, subtitle: "A", year: 2000, coverId: "c" + n, ...(source ? { source } : {}) }));
  const index = search.makeIndex(); search.loadRecords(index, rows);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "parity-src-"));
  fs.writeFileSync(path.join(dir, "plays.json"), "[]");
  const plays = require("./plays").makePlaysLog(path.join(dir, "plays.json"));
  const NOW = Date.UTC(2026, 11, 6);
  const lv = LV.makeLibraryView({ index: () => index, plays: () => plays, labelName: () => null, now: () => NOW, tags: () => [] });
  const js = JSON.parse(JSON.stringify(lv.facets()));
  const src = js.facets.find((/** @type {any} */ f) => f.id === "source");
  assert.deepEqual(src.values.map((/** @type {any} */ v) => [v.value, v.label]),
    [["local", "Local files"], ["qobuz", "Qobuz"], ["tidal", "TIDAL"], ["spotify", "Spotify"], ["yousee", "YouSee"], ["telmore", "Telmore"]]);
  assert.deepEqual(perl([{ module: "Views", fn: "_facets", args: [index.records, [], NOW, {}, {}] }])[0], js);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a Smart Pick the library has from Spotify, YouSee or Telmore says so, not 'from your library'", () => {
  const { pickSource } = require("./smartpicks");
  const CASES = [[{ service: "qobuz" }, { source: "yousee" }], [{}, { source: "spotify" }], [{ service: "tidal" }, { source: "telmore" }], [{}, { source: null }], [{ service: "tidal" }, null]];
  const js = CASES.map(([p, r]) => pickSource(p, r));
  assert.deepEqual(js, ["yousee", "spotify", "telmore", "library", "tidal"]);
  assert.deepEqual(perl(CASES.map(([p, r]) => ({ module: "SmartStore", fn: "pickSource", args: [p, r] }))), js);
});

test("the online library counts Spotify and YouSee/Telmore albums as theirs, not as local files", () => {
  const SV = require("./services");
  const OL = require("./onlinelib");
  const label = (/** @type {string} */ t) => SV.SERVICE_LABEL[t] || t;
  const recs = [{ source: "spotify" }, { source: "yousee" }, { source: "telmore" }, {}, { source: "qobuz" }];
  const P = { olState: "enabled", qobuz: "1", tidal: null, purchases: null };
  for (const [rs, l] of /** @type {any[]} */ ([[recs, []], [[{}], []], [recs, [{ tag: "spotty", installed: false }]]])) {
    const js = OL.answer(rs, P, l, label, 5);
    assert.deepEqual(perl([{ module: "Services", fn: "onlineAnswer", args: [rs, P, l, 5] }])[0], JSON.parse(JSON.stringify(js)));
  }
  const a = OL.answer(recs, P, [], label, 5);
  assert.equal(a.local_albums, 1);
  assert.deepEqual(a.services.map((/** @type {any} */ s) => [s.tag, s.name, s.albums, s.import_enabled]),
    [["qobuz", "Qobuz", 1, true], ["tidal", "TIDAL", 0, null], ["spotty", "Spotify", 1, null], ["music247e", "YouSee/Telmore Musik", 2, null]]);
  assert.deepEqual(OL.answer([{}], P, [], label, 5).services.map((/** @type {any} */ s) => s.tag), ["qobuz", "tidal"], "no Spotify/YouSee row without albums");
});
