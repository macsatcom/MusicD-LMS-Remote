// @ts-check
// The Library's Focus has the Shelf's TYPES (owner, 3 Dec, item 151: "Types — add this to library focus"): the kinds of
// release in the Shelf's order and words (lib/albumkinds.js KINDS), an album counted under each kind it is (a live
// compilation is both), one with no kind in none; a kind chosen (or left out) narrows the wall. The server
// (lib/libraryview.js) and the plugin (Views.pm) agree, and Live Playlists keep the rule.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { execFileSync } = require("child_process");
const search = require("./search");
const LV = require("./libraryview");

/** @param {any[]} calls */
const perl = (calls) => JSON.parse(execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 }).toString());

const row = (/** @type {number} */ n, /** @type {string} */ title, /** @type {any} */ kinds) => ({ id: String(700 + n), offset: n, title, subtitle: "Artist " + n, year: 1990 + n, coverId: "c" + n, kinds });
const ROWS = [row(0, "OK Computer", ["album"]), row(1, "Kid A", ["album"]), row(2, "Airbag EP", ["ep"]), row(3, "Creep", ["single"]),
  row(4, "Alive 2007", ["live", "compilation"]), row(5, "Greatest Hits", ["compilation"]), row(6, "Odd One", ["other"]), row(7, "Untyped", null)];
const index = search.makeIndex(); search.loadRecords(index, ROWS);
const os = require("os"), fs = require("fs");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "focustypes-"));
const plays = require("./plays").makePlaysLog(path.join(dir, "plays.json"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const lv = LV.makeLibraryView({ index: () => index, plays: () => plays, labelName: () => null, now: () => 0 });

test("Types in the Focus sheet: the Shelf's kinds, its order and words, after Record label", () => {
  const f = lv.facets().facets;
  const type = f.find((x) => x.id === "type");
  assert.ok(type, "a Types facet");
  assert.equal(type.label, "Types");
  assert.deepEqual(type.values.map((v) => [v.value, v.label, v.count]),
    [["album", "Albums", 2], ["ep", "EPs", 1], ["single", "Singles", 1], ["compilation", "Compilations", 2], ["live", "Live", 1], ["other", "Other", 1]]);
  assert.equal(type.covered, 7, "the album Lyrion gives no type is in none");
  const ids = f.map((x) => x.id);
  assert.equal(ids.indexOf("type"), ids.indexOf("label") + 1, "after Record label, as the Shelf's tabs run");
});

test("a kind narrows the wall, and a kind left out is left out", () => {
  assert.deepEqual(lv.libraryView({ type: "compilation" }).map((r) => r.title).sort(), ["Alive 2007", "Greatest Hits"]);
  assert.deepEqual(lv.libraryView({ type: ["album", "!compilation"] }).map((r) => r.title).sort(), ["Kid A", "OK Computer"]);
  assert.equal(lv.libraryView({ type: "!live" }).length, ROWS.length - 1);
});

test("a Live Playlist keeps a Types rule", () => {
  const { sanitizeView } = require("./liveplaylists").makeRules([...LV.LIB_SORTS], ["any", "never", "6", "12"]);
  assert.deepEqual(sanitizeView({ type: ["ep", "!live"] }).type, ["ep", "!live"]);
});

test("the plugin lists and narrows by kind as the server does", () => {
  const PLAYS = /** @type {any[]} */ ([]);
  const [facets] = perl([{ module: "Views", fn: "_facets", args: [index.records, PLAYS, 0, {}, {}] }]);
  const js = JSON.parse(JSON.stringify(lv.facets()));
  assert.deepEqual(facets.facets.find((/** @type {any} */ f) => f.id === "type"), js.facets.find((/** @type {any} */ f) => f.id === "type"));
  const QUERIES = [{ type: "compilation" }, { type: ["album", "!compilation"] }, { type: "!live", sort: "year" }];
  assert.deepEqual(perl(QUERIES.map((q) => ({ module: "Views", fn: "_wall", args: [index.records, q, PLAYS, 0, {}, {}] }))),
    QUERIES.map((q) => lv.libraryView(q).map(LV.albumOut)));
  const [view] = perl([{ module: "LivePlaylists", fn: "sanitizeView", args: [{ type: ["ep", "!live"] }] }]);
  assert.deepEqual(view.type, ["ep", "!live"], "the plugin's Live Playlists keep it too");
});
