// @ts-check
// The Library's Focus has single YEARS beside decades (owner, 3 Dec, item 132: "Focus on library has decades but not
// years. Shelf has years"): every year is listed, newest first — never cut to the 40 most common as other facets are —
// and a year chosen (or left out) narrows the wall. The server (lib/libraryview.js) and the plugin (Views.pm) agree.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { execFileSync } = require("child_process");
const search = require("./search");
const LV = require("./libraryview");

/** @param {any[]} calls */
const perl = (calls) => JSON.parse(execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 }).toString());

const row = (/** @type {number} */ n, /** @type {string} */ title, /** @type {string} */ artist, /** @type {any} */ year) => ({ id: String(500 + n), offset: n, title, subtitle: artist, year, coverId: "c" + n });
const ROWS = Array.from({ length: 60 }, (_, i) => row(i, "Album " + i, "Artist " + (i % 7), 1950 + i))
  .concat([row(60, "Twin", "Other", 1997), row(61, "Undated", "Other", null)]);
const index = search.makeIndex(); search.loadRecords(index, ROWS);
const os = require("os"), fs = require("fs");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "focusyears-"));
const plays = require("./plays").makePlaysLog(path.join(dir, "plays.json"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const lv = LV.makeLibraryView({ index: () => index, plays: () => plays, labelName: () => null, now: () => 0 });

test("every year is in the Focus sheet, newest first, an undated album in none", () => {
  const year = lv.facets().facets.find((f) => f.id === "year");
  assert.ok(year, "a Year facet");
  assert.equal(year.values.length, 60, "all sixty years, not the forty most common");
  assert.deepEqual(year.values.slice(0, 2).map((v) => [v.value, v.count]), [["2009", 1], ["2008", 1]]);
  assert.deepEqual(year.values.find((v) => v.value === "1997")?.count, 2);
  assert.equal(year.covered, 61, "the undated album has no year");
  const ids = lv.facets().facets.map((f) => f.id);
  assert.equal(ids.indexOf("year"), ids.indexOf("decade") + 1, "under Decade");
});

test("a year narrows the wall, and a year left out is left out", () => {
  assert.deepEqual(lv.libraryView({ year: "1997" }).map((r) => r.title).sort(), ["Album 47", "Twin"]);
  assert.equal(lv.libraryView({ year: "!1997" }).length, ROWS.length - 2);
  assert.deepEqual(lv.libraryView({ year: ["1950", "2009"], sort: "year" }).map((r) => r.year), [1950, 2009]);
});

test("the plugin lists and narrows by year as the server does", () => {
  const PLAYS = /** @type {any[]} */ ([]);
  const [facets] = perl([{ module: "Views", fn: "_facets", args: [index.records, PLAYS, 0, {}, {}] }]);
  const js = JSON.parse(JSON.stringify(lv.facets()));
  assert.deepEqual(facets.facets.find((/** @type {any} */ f) => f.id === "year"), js.facets.find((/** @type {any} */ f) => f.id === "year"));
  const QUERIES = [{ year: "1997" }, { year: "!1997" }, { year: ["1950", "2009"], sort: "year" }];
  assert.deepEqual(perl(QUERIES.map((q) => ({ module: "Views", fn: "_wall", args: [index.records, q, PLAYS, 0, {}, {}] }))),
    QUERIES.map((q) => lv.libraryView(q).map(LV.albumOut)));
});
