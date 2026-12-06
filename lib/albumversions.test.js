"use strict";
// One tile per album (lib/albumversions.js, bug-list item 64): Mandarin's grouping of the library's copies, the main
// version (the best copy, or the owner's choice, kept across rescans), and the lists showing only the main.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { makeAlbumVersions, mountAlbumVersions } = require("./albumversions");
const { baseOf } = require("./discography");
const { bareTitle } = require("./qobuzlibrary");
const { artistKey, normalize } = require("./search");

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "versions-"));
const make = (dataDir) => makeAlbumVersions({ dataDir, artistKey, normalize, baseOf: (t) => baseOf(t, bareTitle), log: { warn() {} } });
let n = 0;
const rec = (title, artist, year, extra) => ({ offset: n++, title, subtitle: artist, year, ...(extra || {}) });

function library() {
  n = 0;
  const records = [
    rec("In Rainbows", "Radiohead", 2007, { fmtType: "flc", fmtRate: 44100, fmtBits: 16 }),
    rec("In Rainbows", "Radiohead", 2007, { source: "qobuz", extid: "qobuz:album:0060253", fmtType: "flc", fmtRate: 96000, fmtBits: 24 }),
    rec("In Rainbows (Deluxe Edition)", "Radiohead", 2008),
    rec("Peter Gabriel", "Peter Gabriel", 1977), rec("Peter Gabriel", "Peter Gabriel", 1978), rec("Peter Gabriel", "Peter Gabriel", 1980),
    rec("Peter Gabriel (Remastered)", "Peter Gabriel", 2010),
    rec("Greatest Hits", "Queen", 1981, { kinds: ["album", "compilation"] }), rec("Greatest Hits", "Queen", 1981, { kinds: ["album", "compilation"] }),
    rec("Kid A", "Radiohead", 2000, { fmtType: "mp3", fmtRate: 44100 }), rec("Kid A", "Radiohead", 2000, { source: "tidal", extid: "tidal:album:1", fmtType: "flc", fmtRate: 44100, fmtBits: 16 }),
  ];
  return { records, byOffset: new Map(records.map((r) => [r.offset, r])) };
}

test("Mandarin's grouping: copies and editions of one album are one, the same title in another year is another album, a compilation never", () => {
  const index = library(); make(dir()).apply(index);
  const shown = index.shown.map((r) => `${r.title} ${r.year}${r.source ? " " + r.source : ""}`);
  assert.deepEqual(shown, ["In Rainbows 2007 qobuz", "Peter Gabriel 1977", "Peter Gabriel 1978", "Peter Gabriel 1980", "Peter Gabriel (Remastered) 2010",
    "Greatest Hits 1981", "Greatest Hits 1981", "Kid A 2000 tidal"]);
  assert.equal(index.records[1].versionCount, 3, "your files' copy, Qobuz's and the Deluxe: one album");
  assert.equal(index.records[0].versionOf, 1, "your 16/44.1 copy is a version of Qobuz's 24/96");
  assert.equal(index.records[6].versionOf, undefined, "a remaster of one of four albums of that name can't say which: its own tile");
});

test("the main is the best copy: lossless over lossy, then the highest rate and depth; then your own files", () => {
  const index = library(); make(dir()).apply(index);
  assert.equal(index.records[10].versionCount, 2, "Kid A: TIDAL's lossless over your MP3");
  n = 0;
  const same = { records: [rec("Amnesiac", "Radiohead", 2001, { source: "qobuz", extid: "qobuz:album:9", fmtType: "flc", fmtRate: 44100, fmtBits: 16 }), rec("Amnesiac", "Radiohead", 2001, { fmtType: "flc", fmtRate: 44100, fmtBits: 16 })] };
  same.byOffset = new Map(same.records.map((r) => [r.offset, r]));
  make(dir()).apply(same);
  assert.equal(same.shown[0].offset, 1, "as good as each other: your own files");
  for (const [source, extid] of [["spotify", "spotify:album:4a"], ["yousee", "music247e:yousee:album:1"], ["telmore", "music247e:telmore:album:2"]]) {
    n = 0;
    const svc = { records: [rec("Amnesiac", "Radiohead", 2001, { source, extid }), rec("Amnesiac", "Radiohead", 2001, {})] };
    svc.byOffset = new Map(svc.records.map((r) => [r.offset, r]));
    make(dir()).apply(svc);
    assert.equal(svc.shown[0].offset, 1, source + "'s copy and your own files, as good as each other: your own files");
  }
});

test("Make this the main version: kept across a rescan (a new index, the copies' offsets moved), and the route answers it", () => {
  const d = dir();
  const index = library(); const av = make(d); av.apply(index);
  const routes = {}; let changed = 0;
  mountAlbumVersions({ post: (p, f) => { routes[p] = f; } }, av, { connected: () => true, index: () => index, changed: () => { changed++; } });
  let out = null, code = 200; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } };
  routes["/api/album/main"]({ body: { offset: 0 } }, res);
  assert.deepEqual(out, { ok: true, main: 0 }); assert.equal(changed, 1);
  assert.equal(index.shown[0].offset, 0, "your files' copy is shown now");
  assert.deepEqual(av.copies(index, index.records[2]).map((r) => r.offset), [0, 1, 2], "the copies, the main first");
  routes["/api/album/main"]({ body: { offset: 5 } }, res); assert.equal(code, 409, "an album with no versions");
  // a rescan: the same albums in another order, read by a new server
  const again = library(); again.records.reverse(); again.records.forEach((r, i) => { r.offset = i; }); again.byOffset = new Map(again.records.map((r) => [r.offset, r]));
  make(d).apply(again);
  const main = again.records.find((r) => r.versionCount === 3);
  assert.ok(main && !main.source && main.title === "In Rainbows", "still your own files' copy after the rescan");
});

test("the owner's box sets (2 Dec): the same title in another year is the same album unless it's self-titled or generic", () => {
  n = 0;
  const records = [rec("Tyr", "Black Sabbath", 1990), rec("TYR", "Black Sabbath", 2024), rec("Tyr (Remastered 2024)", "Black Sabbath", 2024, { source: "qobuz", extid: "qobuz:album:7" }),
    rec("Vol 4 Super Deluxe", "Black Sabbath", 2021), rec("Vol 4 (2021 Super Deluxe)", "Black Sabbath", 2021),
    rec("Live", "Free", 1971), rec("Live", "Free", 1996), rec("Wrote For Luck", "Mella Dee", 2023), rec("Wrote For Luck (Mella Dee Remix)", "Mella Dee", 2023),
    rec("Union Chapel (London, England)", "Manchester Orchestra", 2026), rec("Union Chapel (London, England) (Union Chapel, London, England)", "Manchester Orchestra", 2026, { source: "qobuz" })];
  const index = { records, byOffset: new Map(records.map((r) => [r.offset, r])) };
  make(dir()).apply(index);
  const shown = index.shown.map((r) => `${r.title} ${r.year}`);
  assert.equal(shown.filter((s) => /^Tyr/i.test(s)).length, 1, "Tyr, TYR and the 2024 remaster: one tile (" + shown.join(" | ") + ")");
  assert.equal(shown.filter((s) => /^Vol 4/.test(s)).length, 1, "Vol 4 Super Deluxe and Vol 4 (2021 Super Deluxe): one");
  assert.equal(shown.filter((s) => /^Live /.test(s)).length, 2, "two albums called Live: two");
  assert.equal(shown.filter((s) => /^Wrote For Luck/.test(s)).length, 1, "a remix: a version");
  assert.equal(shown.filter((s) => /^Union Chapel/.test(s)).length, 1, "a bracket repeating the title: a version");
});

test("a user's library (item 109): a format or an instrumental in brackets is a version of the album, not a tile of its own", () => {
  n = 0;
  const records = [
    rec("Tarot", "Magenta", 2023), rec("Tarot (AC3 24/48)", "Magenta", 2023), rec("Tarot (DTS 24/48)", "Magenta", 2023),
    rec("Reaching for the Moon", "Magenta", 2004), rec("Reaching for the Moon (AC3 6CH 24/48)", "Magenta", 2004),
    rec("Dare!", "The Human League", 1981), rec("Dare!", "The Human League", 2012), rec("Dare! (Instrumental Mix)", "The Human League", 2012),
  ];
  const index = { records, byOffset: new Map(records.map((r) => [r.offset, r])) };
  make(dir()).apply(index);
  assert.deepEqual(index.shown.map((r) => r.title), ["Tarot", "Reaching for the Moon", "Dare!"]);
  assert.equal(index.shown[2].versionCount, 3);
});

test("the owner's library (item 112): no-letter titles, a compilation's copies, pressings, a title said again group; generic compilations don't", () => {
  n = 0;
  const records = [
    rec("\u61d0\u304b\u3057\u3044\u540d\u66f2", "Modern Jazz Quartet", 1990, { kinds: ["compilation"] }), rec("\u61d0\u304b\u3057\u3044\u540d\u66f2", "Modern Jazz Quartet", 1990, { kinds: ["compilation"], source: "qobuz", extid: "qobuz:album:3" }),
    rec("( )", "Sigur R\u00f3s", 2002), rec("( ) (2022 Remaster)", "Sigur R\u00f3s", 2022, { source: "qobuz", extid: "qobuz:album:4" }),
    rec("12\" Masters - The Essential Mixes", "Avril Lavigne", 2010, { kinds: ["compilation"] }), rec("12\" Masters - The Essential Mixes", "Avril Lavigne", 2010, { kinds: ["compilation"], source: "qobuz" }),
    rec("13", "Black Sabbath", 2013), rec("13 (Bonus Disc) (Japan SHM-CD UICN-1034)", "Black Sabbath", 2013), rec("13 (Japan SHM-CD UICN-1034)", "Black Sabbath", 2013),
    rec("1984 [HDCD RM 2000]", "Van Halen", 2000), rec("1984 (Remastered)", "Van Halen", 2015),
    rec("The 119 Show", "Lacuna Coil", 2018), rec("The 119 Show (The 119 Show - Live in London)", "Lacuna Coil", 2018, { source: "qobuz" }),
    rec("Greatest Hits", "Queen", 1981, { kinds: ["compilation"] }), rec("Greatest Hits", "Queen", 1981, { kinds: ["compilation"] }),
    rec("Hits Again", "X", 1990, { kinds: ["compilation"] }), rec("Hits Again", "X", 1995, { kinds: ["compilation"] }),
  ];
  const index = { records, byOffset: new Map(records.map((r) => [r.offset, r])) };
  make(dir()).apply(index);
  assert.deepEqual(index.shown.map((r) => `${r.title} ${r.year}`), ["\u61d0\u304b\u3057\u3044\u540d\u66f2 1990", "( ) 2002", "12\" Masters - The Essential Mixes 2010", "13 2013", "1984 (Remastered) 2015",
    "The 119 Show 2018", "Greatest Hits 1981", "Greatest Hits 1981", "Hits Again 1990", "Hits Again 1995"]);
});

test("the owner's rule (item 121): one artist's album with anything in brackets is a version of it, unless the bracket names a disc", () => {
  n = 0;
  const records = [
    rec("10 More", "MC5", 2023), rec("10 More (Live)", "MC5", 2023, { source: "qobuz", extid: "qobuz:album:5" }),
    rec("Kick Out the Jams [Live] {Bootleg}", "MC5", 1969), rec("Kick Out the Jams", "MC5", 1969),
    rec("Box (Disc 1) (Live)", "Q", 1990), rec("Box (Disc 2) (Live)", "Q", 1990),
  ];
  const index = { records, byOffset: new Map(records.map((r) => [r.offset, r])) };
  make(dir()).apply(index);
  assert.deepEqual(index.shown.map((r) => `${r.title} ${r.versionCount || 1}`), ["10 More 2", "Kick Out the Jams [Live] {Bootleg} 2", "Box (Disc 1) (Live) 1", "Box (Disc 2) (Live) 1"]);
});

test("Mandarin's release group first (item 121): one MusicBrainz release group is one album, two are two, whatever the titles say", () => {
  n = 0;
  const PG1 = "pg-1977", PG3 = "pg-1980", A = "alive-studio", B = "alive-live";
  const records = [
    rec("Peter Gabriel", "Peter Gabriel", 1977, { mbGroup: PG1 }), rec("Peter Gabriel", "Peter Gabriel", 1978), rec("Peter Gabriel", "Peter Gabriel", 1980, { mbGroup: PG3 }),
    rec("Peter Gabriel (Remastered)", "Peter Gabriel", 2010, { mbGroup: PG1 }),
    rec("Alive", "X", 2000, { mbGroup: A }), rec("Alive (Live)", "X", 2000, { mbGroup: B }), rec("Alive", "X", 2000, { source: "qobuz", extid: "qobuz:album:8" }),
    rec("Same", "Y", 2000, { mbGroup: A }), rec("Same", "Y", 2000, { mbGroup: B }),
  ];
  const index = { records, byOffset: new Map(records.map((r) => [r.offset, r])) };
  make(dir()).apply(index);
  assert.deepEqual(index.shown.map((r) => `${r.title} ${r.year} ${r.versionCount || 1}`).sort(),
    ["Peter Gabriel 1978 1", "Peter Gabriel 1980 1", "Alive 2000 2", "Alive (Live) 2000 1", "Same 2000 1", "Same 2000 1", "Peter Gabriel (Remastered) 2010 2"].sort());
  assert.equal(records[0].versionOf, 3, "the remaster its release group names, one album with the 1977 one");
});
