"use strict";
// THE PLUGIN AND THE SERVER ANSWER ALIKE (bug-list item 70, Step 3): the library core moving into Lyrion is a port of the
// server's own modules into the Mallard plugin's Perl; this runs BOTH over one table and requires the same answers, so a
// change to one copy alone fails here. lms-plugin/test/parity.pl runs the Perl side.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { execFileSync } = require("child_process");
const search = require("./search");

/** The plugin's answers to [calls] ({ module, fn, args }). */
function perl(calls) {
  const out = execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 });
  return JSON.parse(out.toString("utf8"));
}

const STRINGS = ["", "   ", "Mezzanine", "The Beatles", "The", "A Love Supreme", "An Awesome Wave", "the the", "Björk", "Sigur Rós",
  "Motörhead", "Mötley Crüe", "P!nk", "Ke$ha", "A$AP Rocky", "AC/DC", "!!!", "<|°_°|>", "+", "÷", "Ⅳ", "ﬁve", "½ Gentlemen",
  "坂本龍一", "Beyoncé", "Œuvre", "Søren", "Straße", "İstanbul", "Hello 🌍 World", "Simon & Garfunkel", "Jay-Z feat. Beyoncé",
  "Panda Bear & Sonic Boom", "A; B, C / D + E ft. F", "Daft Punk featuring Pharrell Williams", "Guns N' Roses", "R.E.M.",
  "Sunn O)))", "Godspeed You! Black Emperor", "  Leading and trailing  ", "Tab\tand\nnewline", "MF DOOM", "múm", "Ry X",
  "ABBA – Gold", "Crosby, Stills, Nash & Young", "Earth, Wind & Fire", "Tyler, the Creator"];

test("folding: normalize, sortKey and artistKey give the same for every string", () => {
  for (const fn of ["normalize", "sortKey", "artistKey"]) {
    const got = perl(STRINGS.map((s) => ({ module: "Search", fn, args: [s] })));
    assert.deepEqual(got, STRINGS.map((s) => search[fn](s)), fn);
  }
});

test("artists split the same: every separator, featured guests apart", () => {
  for (const fn of ["splitArtistNames", "mainArtistNames"]) {
    const got = perl(STRINGS.map((s) => ({ module: "Search", fn, args: [s] })));
    assert.deepEqual(got, STRINGS.map((s) => search[fn](s)), fn);
  }
  assert.deepEqual(perl(["qobuz:album:0060253780968", "QOBUZ:ALBUM:12x", "tidal:album:1", ""].map((e) => ({ module: "Search", fn: "qobuzIdFromExtid", args: [e] }))),
    ["0060253780968", "12", null, null]);
});

test("search ranks the same: albums and artists, for every query", () => {
  const rows = STRINGS.filter(Boolean).map((s, i) => ({ id: String(100 + i), offset: i, title: s, subtitle: STRINGS[(i * 7) % STRINGS.length] || "Various", year: 1990 + i, coverId: "c" + i }));
  rows.push({ id: "900", offset: 900, title: "In Rainbows", subtitle: "Radiohead" }, { id: "901", offset: 901, title: "In Rainbows (Deluxe Edition)", subtitle: "Radiohead" },
    { id: "902", offset: 902, title: "Kid A", subtitle: "Radiohead" }, { id: "903", offset: 903, title: "Amnesiac", subtitle: "Radiohead", extid: "qobuz:album:42" });
  const QUERIES = ["", "r", "ra", "radio", "radiohead", "in rain", "rainbows in", "kid", "kida", "rdhd", "the", "beatles", "bjork", "Björk",
    "pink", "p!nk", "kesha", "acdc", "ac dc", "°", "love", "sigur", "earth wind", "creator", "doom", "4", "iv", "ross", "jay z", "z"];
  const index = search.makeIndex(); search.loadRecords(index, rows);
  const drop = (/** @type {any[]} */ a) => a;   // same shape both sides
  const albums = perl(QUERIES.map((q) => ({ module: "Search", fn: "_searchRows", args: [rows, q, 40] })));
  assert.deepEqual(albums, QUERIES.map((q) => drop(search.searchAlbums(index, q, 40))), "albums");
  const artists = perl(QUERIES.map((q) => ({ module: "Search", fn: "_searchArtistRows", args: [rows, q, 8] })));
  assert.deepEqual(artists, QUERIES.map((q) => search.searchArtists(index, q, 8)), "artists");
});

const { splitVersion } = require("./album-version");
const { bareTitle } = require("./qobuzlibrary");
const { baseOf } = require("./discography");
const { kindsOf } = require("./albumkinds");
const NQ = require("./nowquality");
/** JavaScript's true/false as the Perl side's 1/0, deep. @param {any} v @returns {any} */
const bits = (v) => (v === true ? 1 : v === false ? 0 : Array.isArray(v) ? v.map(bits) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, bits(x)])) : v);

const TITLES = ["In Rainbows", "In Rainbows (Deluxe Edition)", "In Rainbows [2011 Remaster]", "OK Computer - Remastered 2019",
  "OK Computer – Remastered", "Disintegration (Super Deluxe) [Live]", "Music for the Masses (Instrumental)", "(What's the Story) Morning Glory?",
  "Peter Gabriel (1977)", "Peter Gabriel [1980]", "10,000 Days (Hi-Res)", "* Kid A [E]", "Album [AI] (Hi-Res) (Deluxe)", "Édition Spéciale",
  "Überdeluxe", "Album (Überdeluxe)", "Album (deluxe-édition)", "Album (24-bit/96kHz)", "Album (24 bit)", "Album (Mono)", "Album (MQA)",
  "(Deluxe Edition)", "Abbey Road (Super Deluxe Edition) [2019 Mix]", "Live — Expanded Edition", "Thriller 25 (Anniversary Edition)",
  "Album (Collector's Edition)", "Album (Collectors Edition)", "Album (Box Set)", "Album (Box  Set)", "Hello (Remix)", "", "   ",
  "Album (2001) (Remastered)", "1999 (2019)", "Mezzanine (Remastered) [1998]", "Rumours (Super Deluxe) (Live) (Remaster) (Vinyl) (Mono)",
  "Album (Àdeluxe)", "Album (deluxeé)", "Album (Grandéedition)", "Album – éRemastered",
  "Album\u00a0(Deluxe Edition)", "Album (Box\u00a0Set)", "Album\u00a0(2001)", "Album\u3000[1999]\u00a0"];   // JavaScript's \s is Unicode's: a no-break space is a space   // an accented letter against an edition word: a boundary to JavaScript's \b, a letter to Perl's unless /a

test("titles read the same: an edition at the end, the Qobuz marks, the version groups", () => {
  assert.deepEqual(perl(TITLES.map((t) => ({ module: "Albums", fn: "splitVersion", args: [t] }))), TITLES.map((t) => splitVersion(t)));
  assert.deepEqual(perl(TITLES.map((t) => ({ module: "Albums", fn: "bareTitle", args: [t] }))), TITLES.map((t) => bareTitle(t)));
  assert.deepEqual(perl(TITLES.map((t) => ({ module: "Albums", fn: "baseOf", args: [t] }))), TITLES.map((t) => baseOf(t, bareTitle)));
});

test("kinds, quality badges and Now playing's line read the same", () => {
  const KINDS = [["ALBUM", 0], ["album", 1], ["EP", 0], ["ep mini", 0], ["Single", "1"], ["best of", 0], ["Best-Of", 0], ["LIVE", 1], ["BOXSET", 0],
    ["DJ-mix", 0], [null, 1], [null, 0], ["", null], [undefined, true], ["soundtrack", false]];
  assert.deepEqual(perl(KINDS.map((k) => ({ module: "Albums", fn: "kindsOf", args: k }))), KINDS.map(([t, c]) => kindsOf(t, c)));
  const FMTS = [null, { type: "flc", rate: 44100, bits: 16 }, { type: "FLAC", rate: 96000, bits: 24 }, { type: "flc", rate: 88200, bits: 24 },
    { type: "alc", rate: 352800, bits: 32 }, { type: "mp3", rate: 44100, bits: 16, bitrate: "320kbps CBR" }, { type: "mp3", bitrate: 320000 },
    { type: "aac", bitrate: "256kbps VBR" }, { type: "ops", bitrate: "1.5k" }, { type: "dsf", rate: 2822400 }, { type: "dff" }, { type: "wav", rate: 48000 },
    { type: "xyz", rate: 44100 }, { type: "", rate: 22050, bits: 8 }, { rate: 44056 }, { type: "flc" }, { type: "ogg", bitrate: "" }];
  for (const fn of ["albumQualityLabel", "albumIsHiRes", "formatOf"]) {
    assert.deepEqual(perl(FMTS.map((f) => ({ module: "Albums", fn, args: [f] }))), FMTS.map((f) => bits(/** @type {any} */ (NQ)[fn](f))), fn);
  }
  assert.deepEqual(perl([0, 8000, 22050, 44100, 176400, 2822400].map((r) => ({ module: "Albums", fn: "rateShort", args: [r] }))), [0, 8000, 22050, 44100, 176400, 2822400].map((r) => NQ.rateShort(r)));
  const LINES = [{ fmt: FMTS[1] }, { fmt: { ...FMTS[2], gain: "-6.53", albumGain: -4.2 }, mode: 1 }, { fmt: { ...FMTS[2], gain: -6.53, albumGain: "-4.25" }, mode: 2 },
    { fmt: { type: "mp3", bitrate: "320kbps", gain: 0.04 }, mode: 1 }, { phone: { form: "opus", gainDb: -3.21 } }, { phone: { form: "orig", gainDb: null }, fmt: FMTS[1] },
    { fmt: null, mode: 3 }, { fmt: { gain: 2.05 }, mode: 1 }, { fmt: { gain: "abc" }, mode: 1 }];
  assert.deepEqual(perl(LINES.map((o) => ({ module: "Albums", fn: "qualityLine", args: [o] }))), LINES.map((o) => NQ.qualityLine(o)));
});

test("an owner's edit lays over a Lyrion row the same", () => {
  const fs = require("fs"), os = require("os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "parity-")), edits = require("./albumedits")({ dataDir: dir });
  edits.set("Mezzanine", "Massive Attack", { title: "Mezzanine (Remastered)", year: 2019 });
  edits.set("<|°_°|>", "Caravan Palace", { artist: "Caravan Palace & Friends", art: "art-abc" });
  edits.set("Kid A", "Radiohead", { title: "Kid A Mnesia" });
  const entries = Object.fromEntries([["Mezzanine", "Massive Attack"], ["<|°_°|>", "Caravan Palace"], ["Kid A", "Radiohead"]].map(([t, a]) => [edits._editKey(t, a), edits.get(t, a)]));
  const ROWS = [{ title: "Mezzanine", subtitle: "Massive Attack", year: 1998, coverId: "c1" }, { title: "<|°_°|>", subtitle: "Caravan Palace", year: 2015, coverId: null },
    { title: "KID A", subtitle: "radiohead", year: 2000 }, { title: "Amnesiac", subtitle: "Radiohead", year: 2001, coverId: "c4" }];
  assert.deepEqual(perl(ROWS.map((r) => ({ module: "Albums", fn: "applyEdit", args: [{ ...r }, entries] }))), ROWS.map((r) => bits(edits.applyToRow({ ...r }))));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("merges collapse the same, and a rescan repairs the same parts — never a different title, never a guess", () => {
  const fs = require("fs"), os = require("os");
  const mk = require("./albummerges");
  const row = (/** @type {any} */ id, /** @type {string} */ title, /** @type {string} */ subtitle, extra = {}) => ({ id: String(id), offset: Number(id), title, subtitle, year: 1999, coverId: "c" + id, ...extra });
  const LIB = [row(1, "The Wall (Disc 1)", "Pink Floyd"), row(2, "The Wall (Disc 2)", "Pink Floyd"), row(3, "Mezzanine", "Massive Attack"),
    row(4, "Fixed Name", "Radiohead", { origTitle: "Kid A [CD 1]", origArtist: "Radiohead" }), row(5, "Kid A [CD 2]", "Radiohead"),
    row(6, "Greatest Hits", "Queen"), row(7, "Greatest Hits", "ABBA"), row(8, "Sandinista! Vol. 1", "Various Artists"), row(9, "Sandinista! Vol. 2", "The Clash"),
    row(10, "Disc 3", "Some Band"), row(11, "Moved Album", "Someone Else"), row(12, "Box (Disc 3)", "Pink Floyd"), row(13, "Box (Disc 1)", "Pink Floyd"),
    row(14, "Unique One", "New Artist")];
  const P = (/** @type {string} */ t, /** @type {string} */ a, /** @type {any} */ id) => ({ key: mk.partKey(t, a), title: t, artist: a, origTitle: t, origArtist: a, id: id == null ? null : String(id) });
  const MERGES = [
    { id: "m1", title: "The Wall", artist: "Pink Floyd", at: 1, parts: [P("The Wall (Disc 1)", "Pink Floyd", 1), P("The Wall (Disc 2)", "Pink Floyd", 2)] },
    { id: "m2", title: "Kid A", artist: "Radiohead", at: 2, parts: [P("Kid A [CD 1]", "Radiohead", 4), P("Kid A [CD 2]", "Radiohead", 5)] },   // a renamed part
    { id: "m3", title: "Sandinista!", artist: "The Clash", at: 3, parts: [P("Sandinista! Vol. 1", "The Clash", 99), P("Sandinista! Vol. 2", "The Clash", 9)] },   // disc 1 flipped to VA, its id renumbered
    { id: "m4", title: "Hits", artist: "Queen", at: 4, parts: [P("Greatest Hits", "Queen Old", 77), P("Nope", "Queen", 78)] },   // two albums carry that title: no guess
    { id: "m5", title: "Mine", artist: "X", at: 5, parts: [P("Other Title", "Someone Else", 11), P("Gone", "X", 98)] },   // an id now on another title: never
    { id: "m6", title: "Box", artist: "Pink Floyd", at: 6, parts: [P("Box (Disc 3)", "Pink Floyd", 12), P("Box (Disc 1)", "Pink Floyd", 13)] },   // the owner's order
    // nothing matches exactly, one title is the only one in the library but its ARTIST moved, the other disc is gone:
    // no corroboration, so it is NOT absorbed (an unrelated album may share the title)
    { id: "m7", title: "Pair", artist: "Old Artist", at: 7, parts: [P("Unique One", "Old Artist", 200), P("Missing Two", "Old Artist", 201)] }];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "parity-m-"));
  fs.writeFileSync(path.join(dir, "album-merges.json"), JSON.stringify({ entries: MERGES }));
  const m = mk({ dataDir: dir });
  const out = m.apply(LIB.map((r) => ({ ...r })));
  const healed = m._load();
  const got = perl([{ module: "Layers", fn: "_mergeAndHeal", args: [LIB.map((r) => ({ ...r })), { entries: JSON.parse(JSON.stringify(MERGES)) }] }])[0];
  assert.deepEqual(got.out, out, "the collapsed library");
  assert.deepEqual(got.merges.entries, healed, "the merges after their repair");
  assert.deepEqual(perl(["The Wall (Disc 1)", "Foo, Vol. 2", "Foo - CD 3", "Disc 3", "Disintegration", "Fear of a Blank Planet", "Foo [Disk.2]", "Foo {vol 12}"].map((t) => ({ module: "Layers", fn: "stripDiscSuffix", args: [t] }))),
    ["The Wall (Disc 1)", "Foo, Vol. 2", "Foo - CD 3", "Disc 3", "Disintegration", "Fear of a Blank Planet", "Foo [Disk.2]", "Foo {vol 12}"].map((t) => mk.stripDiscSuffix(t)));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("versions group the same, and the same copy is the main one", () => {
  const fs = require("fs"), os = require("os");
  const { makeAlbumVersions } = require("./albumversions");
  let n = 0;
  const rec = (/** @type {string} */ title, /** @type {string} */ artist, /** @type {number} */ year, extra = {}) => ({ offset: n++, title, subtitle: artist, year, ...extra });
  const RECS = [
    rec("In Rainbows", "Radiohead", 2007, { fmtType: "flc", fmtRate: 44100, fmtBits: 16 }),
    rec("In Rainbows", "Radiohead", 2007, { source: "qobuz", extid: "qobuz:album:0060253", fmtType: "flc", fmtRate: 96000, fmtBits: 24 }),
    rec("In Rainbows (Deluxe Edition)", "Radiohead", 2008),
    rec("Peter Gabriel", "Peter Gabriel", 1977), rec("Peter Gabriel", "Peter Gabriel", 1978), rec("Peter Gabriel", "Peter Gabriel", 1980),
    rec("Peter Gabriel (Remastered)", "Peter Gabriel", 2010),
    rec("Greatest Hits", "Queen", 1981, { kinds: ["album", "compilation"] }), rec("Greatest Hits", "Queen", 1981, { kinds: ["album", "compilation"] }),
    rec("Kid A", "Radiohead", 2000, { fmtType: "mp3", fmtRate: 44100 }), rec("Kid A", "Radiohead", 2000, { source: "tidal", extid: "tidal:album:1", fmtType: "flc", fmtRate: 44100, fmtBits: 16 }),
    rec("Amnesiac", "Radiohead", 2001, { source: "qobuz", extid: "qobuz:album:9", fmtType: "flc", fmtRate: 44100, fmtBits: 16 }), rec("Amnesiac", "Radiohead", 2001, { fmtType: "flc", fmtRate: 44100, fmtBits: 16 }),
    rec("OK Computer", "Radiohead", 1997, { quality: "320 kbps" }), rec("OK Computer", "Radiohead", 1998, { source: "qobuz", quality: "16/44.1" }),
    rec("Untitled", "", 2000), rec("Untitled", "  ", 2000), rec("Björk Album", "Björk", 1995), rec("Bjork Album", "Bjork", 1995, { addedAt: 5 })];
  for (const mains of [{}, { [`radiohead|in rainbows`]: "local|in rainbows||radiohead|2007" }]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "parity-v-"));
    fs.writeFileSync(path.join(dir, "album-versions.json"), JSON.stringify({ mains }));
    const av = makeAlbumVersions({ dataDir: dir, artistKey: search.artistKey, normalize: search.normalize, baseOf: (t) => baseOf(t, bareTitle), log: { warn() {} } });
    const records = RECS.map((r) => ({ ...r }));
    const index = { records, byOffset: new Map(records.map((r) => [r.offset, r])) };
    av.apply(index);
    const js = { shown: index.shown.map((r) => r.offset), marks: records.map((r) => [r.offset, r.versionOf === undefined ? null : r.versionOf, r.versionCount === undefined ? null : r.versionCount]),
      copies: records.map((r) => av.copies(index, r).map((x) => x.offset)) };
    assert.deepEqual(perl([{ module: "Layers", fn: "_versionsOf", args: [RECS.map((r) => ({ ...r })), { mains }] }])[0], js, JSON.stringify(mains));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the Library wall and its facets read the same: every sort, filter, exclude, prefix, played window and page", () => {
  const fs = require("fs"), os = require("os");
  const LV = require("./libraryview");
  const { makeAlbumVersions } = require("./albumversions");
  const NOW = Date.UTC(2026, 10, 30, 12);
  let n = 0;
  const row = (/** @type {string} */ title, /** @type {string} */ artist, /** @type {any} */ year, extra = {}) => ({ id: String(500 + n), offset: n++, title, subtitle: artist, year, coverId: "c" + n, ...extra });
  const DAY = 86400;
  const ROWS = [row("The Bends", "Radiohead", 1995, { genre: "Rock", fmtType: "flc", fmtRate: 44100, fmtBits: 16, quality: "16/44.1", addedAt: NOW / 1000 - 3 * DAY }),
    row("Kid A", "Radiohead", 2000, { genre: "Rock", fmtType: "flc", fmtRate: 96000, fmtBits: 24, quality: "24/96", hires: true, addedAt: NOW / 1000 - 40 * DAY }),
    row("Kid A", "Radiohead", 2000, { source: "qobuz", extid: "qobuz:album:77", genre: "rock", fmtType: "mp3", quality: "MP3", addedAt: NOW / 1000 - 400 * DAY }),
    row("Homogenic", "Björk", 1997, { genre: "Électronique", fmtType: "flc", fmtRate: 96000, fmtBits: 24, quality: "24/96", addedAt: NOW / 1000 - 10 * DAY }),
    row("<|°_°|>", "Caravan Palace", 2015, { genre: "electro swing", fmtType: "flc", fmtRate: 44100, fmtBits: 16 }),
    row("Mezzanine", "Massive Attack", null, { genre: "Trip-Hop", source: "tidal", extid: "tidal:album:9" }),
    row("A Love Supreme", "John Coltrane", 1965, { genre: "Jazz", fmtType: "dsf", fmtRate: 2822400, addedAt: NOW / 1000 - 100 * DAY }),
    row("1999", "Prince", 1982, { genre: "R&B", fmtType: "aac" }), row("Ænima", "Tool", 1996, { genre: "Metal", fmtType: "flc", fmtRate: 48000, fmtBits: 24 }),
    row("Greatest Hits", "Queen", 1981, { genre: "Rock", kinds: ["compilation"] }), row("Greatest Hits", "ABBA", 1992, { genre: "Pop" }),
    row("Zebra", "Beach House", 2010, { genre: "dream pop", addedAt: NOW / 1000 - 1 * DAY }), row("zebra", "Another", 2011, { genre: "Dream Pop" }),
    row("Abbey Road", "The Beatles", 1969, { genre: "Rock", mergeId: "m1", partIds: ["1", "2"], partCount: 2 })];
  const search = require("./search");
  const index = search.makeIndex(); search.loadRecords(index, ROWS);
  for (const r of index.records) { const src = ROWS[r.offset]; for (const k of ["fmtType", "fmtRate", "fmtBits", "quality", "hires", "addedAt", "genre"]) if (/** @type {any} */ (src)[k] !== undefined) /** @type {any} */ (r)[k] = /** @type {any} */ (src)[k]; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "parity-w-"));
  makeAlbumVersions({ dataDir: dir, artistKey: search.artistKey, normalize: search.normalize, baseOf: (t) => baseOf(t, bareTitle), log: { warn() {} } }).apply(index);
  const PLAYS = [{ ts: NOW - 5 * 864e5, album: "Kid A" }, { ts: NOW - 5 * 864e5, album: "Kid A" }, { ts: NOW - 300 * 864e5, album: "The Bends" }, { ts: NOW - 2 * 864e5, album: " homogenic " }, { ts: NOW, album: "" }];
  fs.writeFileSync(path.join(dir, "plays.json"), JSON.stringify(PLAYS));
  const plays = require("./plays").makePlaysLog(path.join(dir, "plays.json"));
  const LABELS = { 0: "XL", 1: "XL", 3: "One Little Indian" };
  const lv = LV.makeLibraryView({ index: () => index, plays: () => plays, labelName: (r) => /** @type {any} */ (LABELS)[r.offset] || null, now: () => NOW });
  const QUERIES = [{}, { sort: "album", dir: "desc" }, { sort: "artist" }, { sort: "year" }, { sort: "year", dir: "desc" }, { sort: "added" }, { sort: "added", dir: "desc" },
    { sort: "genre" }, { sort: "genre", dir: "desc" }, { sort: "random", seed: "7" }, { sort: "random", seed: "-3" }, { sort: "random" }, { sort: "plays" }, { sort: "lastplayed", dir: "desc" },
    { sort: "nonsense" }, { genre: "Rock" }, { genre: ["Rock", "Jazz"] }, { genre: "!Rock" }, { genre: ["!Rock", "!Pop"] }, { decade: "1990" }, { decade: ["!1990", "2000"] },
    { source: "local" }, { source: "!local" }, { format: "flc", rate: "96000" }, { bits: "24" }, { letter: "#" }, { letter: "Z" }, { added: "7" }, { added: "90" },
    { label: "XL" }, { prefix: "the" }, { prefix: " Be " }, { prefix: "zeb" }, { played: "never" }, { played: "6" }, { played: "12" }, { played: "abc" },
    { genre: "Rock", decade: "1990", sort: "year" }];
  const want = QUERIES.map((q) => lv.libraryView(q).map(LV.albumOut));
  assert.deepEqual(perl(QUERIES.map((q) => ({ module: "Views", fn: "_wall", args: [index.records, q, PLAYS, NOW, LABELS] }))), want, "the wall");
  assert.deepEqual(perl([{ module: "Views", fn: "_facets", args: [index.records, PLAYS, NOW, LABELS] }])[0], JSON.parse(JSON.stringify(lv.facets())), "the facets");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("Lyrion's album rows become the same records, with the same cover keys", () => {
  const { albumRecord } = require("./lms")._internal;
  const ROWS = [
    { id: 1, album: "Mezzanine", artist: "Massive Attack", year: 1998, artwork_track_id: "a3f9c210", release_type: "ALBUM", compilation: 0, favorites_url: "db:album.title=Mezzanine&contributor.name=Massive%20Attack", artist_id: 7, musicbrainz_id: "mb-1" },
    { id: 2, album: "Live", albumartist: "Band", year: "2001", coverid: "-12345", artwork_url: "/imageproxy/https%3A%2F%2Fstatic.qobuz.com%2Fx%2F%C3%A9.jpg/image.jpg", extid: "qobuz:album:0060253780968", release_type: "LIVE" },
    { id: 3, album: "T", artist: "A", artwork_url: "https://resources.tidal.com/images/1.jpg", extid: "tidal:album:9", compilation: 1 },
    { id: 4, album: "W", artist: "A", extid: "wimp:album:2", artwork_url: "/html/images/radio.png" },
    { id: 5, album: "Bad", artist: "A", artwork_url: "/imageproxy/%E0%A4%A/image.jpg" },
    { id: 6, album: "", artist: "", year: "", genre: "Rock; Pop", url: "spotify:album:1" }, { id: 7, album: "G", genres: "Jazz, Blues", artist_id: 0 },
    { id: 8, album: "Proxy-not-http", artist: "A", artwork_url: "/imageproxy/ftp%3A%2F%2Fx/image.jpg" }];
  assert.deepEqual(perl(ROWS.map((r, i) => ({ module: "Rows", fn: "albumRecord", args: [r, i] }))), ROWS.map((r, i) => albumRecord(r, i)));
});

test("facts stamp the same: added time, genre only where there is none, the format and its badge — a 16-bit album is never Hi-Res", () => {
  const { albumQualityLabel, albumIsHiRes } = require("./nowquality");
  const RECS = [{ id: "1", offset: 0, genre: null }, { id: "2", offset: 1, genre: "Jazz" }, { id: "3", offset: 2 }, { id: "4", offset: 3 }, { id: "9", offset: 4 }];
  const FACTS = { 1: { added: 1700000000, type: "flc", samplerate: 44100, samplesize: 16, genre: "Rock", bitrate: "1411kbps" },
    2: { added: 1700000001, type: "FLC", samplerate: 96000, samplesize: 24, genre: "Pop" }, 3: { added: null, type: "mp3", samplerate: 44100, bitrate: "320kbps" },
    4: { added: 5, genre: "Blues" } };
  // index.js stampAddedTimes + stampAlbumFormats over lib/helperfacts.js's maps, written out (they live in index.js)
  const js = RECS.map((r) => ({ ...r }));
  for (const rec of js) {
    const f = /** @type {any} */ (FACTS)[rec.id]; if (!f) continue;
    if (f.added != null) /** @type {any} */ (rec).addedAt = f.added;
    if (!(f.type || f.samplerate || f.genre)) continue;
    const fmt = { type: f.type || null, bitrate: f.bitrate || null, rate: f.samplerate == null ? null : Number(f.samplerate), bits: f.samplesize == null ? null : Number(f.samplesize) };
    if (f.genre && !rec.genre) rec.genre = f.genre;
    const q = albumQualityLabel(fmt); if (!q) continue;
    Object.assign(rec, { quality: q, hires: albumIsHiRes(fmt), fmtType: fmt.type ? String(fmt.type).toLowerCase() : null, fmtRate: fmt.rate || null, fmtBits: fmt.bits || null });
  }
  assert.deepEqual(perl([{ module: "Rows", fn: "stampFacts", args: [RECS.map((r) => ({ ...r })), FACTS] }])[0], bits(js));
});

test("an album's page is the same: its tracks as Lyrion's rows make them, in order, with what is known of each", () => {
  const { trackRecord } = require("./lms")._internal;
  const { albumDetail } = require("./libraryview");
  const ROWS = [
    { id: 11, title: "Angel", artist: "Massive Attack", tracknum: "1", disc: "1", duration: "379.8", url: "file:///m/01.flac", type: "flc", samplerate: "44100", samplesize: "16", coverid: "a3f9c210" },
    { id: 12, title: "", trackartist: "Guest", tracknum: "", duration: "0", artwork_url: "/imageproxy/https%3A%2F%2Fx%2Fy.jpg/image.jpg", musicbrainz_id: "mb" },
    { id: 13, title: "Björk ♥", albumartist: "Björk", disc: "2", duration: "-1", coverid: "-5" }, { id: 14 },
    { id: 15, title: "Both", artist: "Main", trackartist: "Guest", albumartist: "Album" }];
  assert.deepEqual(perl(ROWS.map((r) => ({ module: "Album", fn: "trackRecord", args: [r] }))), ROWS.map(trackRecord), "the rows");
  const tracks = ROWS.map(trackRecord);
  const RECS = [{ offset: 3, title: "Mezzanine", subtitle: "Massive Attack", image_key: "a3f9c210", year: 1998, quality: "16/44.1", edited: 1 },
    { offset: 4, title: "Two In One", subtitle: "", image_key: null, year: null, mergeId: "m_1", partCount: 2, versionOf: 2, hires: 1, source: "qobuz" },
    { offset: 0, title: "", subtitle: "A", image_key: null, year: 2001, quality: null }];
  for (const [i, rec] of RECS.entries()) {
    const want = JSON.parse(JSON.stringify(albumDetail(rec, i ? tracks.slice(i) : tracks, 3 - i)));
    assert.deepEqual(perl([{ module: "Album", fn: "albumDetail", args: [rec, i ? tracks.slice(i) : tracks, 3 - i] }])[0], want, "the page " + i);
  }
});

test("browsing decides the same: an artist's albums and spellings, the decades, what wasn't played lately", () => {
  const browse = require("./browse");
  const { albumOut } = require("./libraryview");
  const ROWS = [["Funhouse", "P!nk", 2008], ["Missundaztood", "Pink", 2001], ["Duets", "Elton John & P!nk", 2010], ["Guest Spot", "Someone feat. Pink", 1999],
    ["About Pink", "Pinkerton Band", 2019], ["Zed", "P!nk", 2008], ["zed", "Pink", 0], ["Copy of Funhouse", "P!nk", 2008], ["Ältere", "Björk", 1993], ["Old", "X", 999],
    ["0", "0", 1970], ["Not Hers", "Other", 2000], ["Lone", "Other", 2001], ["Medley", "PINK & pink & P!NK & PiNK & P!nK", 2005]];
  const recs = ROWS.map(([title, subtitle, year], i) => /** @type {any} */ ({ ...search.indexRecord({ id: String(100 + i), offset: i, title, subtitle, year: year || null }) }));
  recs[7].versionOf = 0;   // a copy: its main is Funhouse
  const idx = (/** @type {any[]} */ rs) => ({ records: rs, shown: rs.filter((r) => r.versionOf === undefined), byId: new Map(rs.map((r) => [String(r.id), r])), byOffset: new Map(rs.map((r) => [r.offset, r])) });
  const strip = (/** @type {any[]} */ rs) => JSON.parse(JSON.stringify(rs));
  const CASES = [["Pink", ["107", "111", "112", "999"]], ["P!nk", ["111"]], ["pink", []], ["Elton John", ["100"]], ["Björk", []], ["bjork", ["108"]], ["0", []], ["Other", ["102", "111"]]];
  for (const [artist, ids] of CASES) {
    assert.deepEqual(perl([{ module: "Browse", fn: "_artistAlbums", args: [strip(recs), artist, ids] }])[0], JSON.parse(JSON.stringify(browse.artistAlbums(idx(recs), /** @type {string} */ (artist), /** @type {string[]} */ (ids), albumOut))), "albums of " + artist);
    assert.deepEqual(perl([{ module: "Browse", fn: "_artistSpellings", args: [strip(recs), artist] }])[0], browse.artistSpellings(idx(recs), /** @type {string} */ (artist)), "spellings of " + artist);
  }
  assert.deepEqual(perl([{ module: "Browse", fn: "_decades", args: [strip(recs)] }])[0], browse.decades(idx(recs)), "decades");
  for (const heard of [[], ["funhouse", "zed"], ["0", "lone", "nothing"]]) {
    assert.deepEqual(perl([{ module: "Browse", fn: "_unplayed", args: [strip(recs), heard] }])[0], browse.unplayedPool(idx(recs), new Set(heard)).map((/** @type {any} */ r) => r.offset), "unplayed " + heard);
  }
});

test("albums found by name, recently played and the day's hash are the same", () => {
  const browse = require("./browse");
  const ROWS = [["Funhouse", "P!nk"], ["Zed", "P!nk"], ["zed", "Pink"], ["Copy", "X"], ["Mezzanine", "Massive Attack"], ["!!!", "Band"], ["Björk Album", "Björk"]];
  const recs = ROWS.map(([title, subtitle], i) => /** @type {any} */ ({ ...search.indexRecord({ id: String(200 + i), offset: i, title, subtitle }) }));
  recs[3].versionOf = 4;   // a copy of Mezzanine
  const idx = (/** @type {any[]} */ rs) => ({ records: rs, shown: rs.filter((r) => r.versionOf === undefined), byId: new Map(rs.map((r) => [String(r.id), r])), byOffset: new Map(rs.map((r) => [r.offset, r])) });
  const strip = (/** @type {any[]} */ rs) => JSON.parse(JSON.stringify(rs));
  const NAMES = [["Funhouse", ""], ["zed", ""], ["Zed", "pink"], ["ZED", "Nobody"], ["", "P!nk"], ["!!!", "Band"], ["björk album", null], ["Missing", "X"], [null, null], ["  Funhouse ", "p!nk"]];
  assert.deepEqual(perl(NAMES.map(([t, a]) => ({ module: "Browse", fn: "_byName", args: [strip(recs), t, a] }))),
    NAMES.map(([t, a]) => { const r = browse.findRecordByName(idx(recs), t, a); return r ? r.offset : null; }), "found by name");
  const NOW = 1764547200000, DAY = 864e5;
  const PLAYS = [{ ts: NOW - DAY, album: "Funhouse", artist: "P!nk" }, { ts: NOW - 2 * DAY, album: "funhouse ", artist: "p!nk" }, { ts: NOW - 3 * DAY, album: "Copy", artist: "X" },
    { ts: NOW - 40 * DAY, album: "Zed", artist: "P!nk" }, { ts: NOW - 5 * DAY, album: "Gone Album", artist: "Y" }, { ts: NOW - 4 * DAY, album: "Mezzanine", artist: "Massive Attack" },
    { album: "No Time", artist: "Z" }, { ts: NOW - DAY / 2, album: "", artist: "E" }, null, { ts: NOW - 6 * DAY, album: "zed" }, { ts: NOW - 7 * DAY, album: "Björk Album", artist: "Björk" }];
  for (const [limit, since] of [[30, 30 * DAY], [2, 30 * DAY], [10, 0], [0, -1], [5, 3.5 * DAY], [5, 3 * DAY]]) {   // 3 days: a play exactly on the cutoff counts
    assert.deepEqual(perl([{ module: "Browse", fn: "recentAlbums", args: [PLAYS, limit, since, NOW] }])[0], browse.recentAlbums(PLAYS, limit, since, NOW), `recent ${limit} ${since}`);
  }
  for (const count of [24, 2, 1]) {
    assert.deepEqual(perl([{ module: "Browse", fn: "_history", args: [strip(recs), PLAYS, count, NOW] }])[0], browse.history(idx(recs), PLAYS, count, NOW).map((/** @type {any} */ r) => r.offset), "history " + count);
  }
  const DATES = ["2026-12-1", "2026-1-31", "1999-12-31", "", "Ünïcødé 🌍"];
  assert.deepEqual(perl(DATES.map((d) => ({ module: "Browse", fn: "fnv1aHash", args: [d] }))), DATES.map(browse.fnv1aHash), "the day's hash");
});

test("More by and the merges screen are the same", () => {
  const browse = require("./browse");
  const ROWS = [["Funhouse", "P!nk", 2008], ["Missundaztood", "Pink", 2001], ["Duets", "P!nk & Elton John", 2010], ["Guest", "Someone feat. Pink", 2012],
    ["Beautiful Trauma", "P!nk", 2017], ["Same Year A", "Pink", 2008], ["Undated", "Pink", null], ["Merged", "Band", 1999], ["Other", "X", 2000]];
  const recs = ROWS.map(([title, subtitle, year], i) => /** @type {any} */ ({ ...search.indexRecord({ id: String(300 + i), offset: i, title, subtitle, year, coverId: i % 2 ? "c" + i : null }) }));
  recs[7].mergeId = "m_1"; recs[7].partCount = 2;
  const strip = (/** @type {any[]} */ rs) => JSON.parse(JSON.stringify(rs));
  for (const [t, a] of [["Funhouse", "P!nk"], ["Funhouse", "Pink"], ["Duets", "P!nk & Elton John"], ["X", ""], ["Other", "X"], ["New", "Elton John / P!nk"]]) {
    assert.deepEqual(perl([{ module: "Browse", fn: "albumMore", args: [strip(recs), t, a] }])[0], JSON.parse(JSON.stringify(browse.albumMore(recs, t, a))), `more by ${a}`);
  }
  const P2 = [{ title: "A", artist: "B", key: "a|b" }, { title: "C", artist: "B" }];
  const DOCS = [{ entries: [{ id: "m_1", title: "Merged", artist: "Band", at: 5, parts: P2 }, { id: "m_2", title: "Gone", artist: "Z", at: 9, parts: P2 },
    { id: "m_3", at: 7, parts: [P2[0]] }, { title: "no id", parts: P2 }, null, { id: "m_4", title: "Old", artist: "Q", parts: P2 }] }, [{ id: "m_1", at: 1, parts: P2 }], null, {}];
  for (const doc of DOCS) for (const r of [strip(recs), null]) {
    assert.deepEqual(perl([{ module: "Browse", fn: "mergesList", args: [doc, r] }])[0], JSON.parse(JSON.stringify(browse.mergesList(doc, r))), "merges");
  }
});

test("favourite keys and the Favourites screen are the same (keyFor's FOURTH copy)", () => {
  const fav = require("./favourites");
  const PAIRS = [["Kind of Blue", "Miles Davis"], ["<|°_°|>", "Caravan Palace"], ["!!!", "!!!"], ["+", "Ed Sheeran"], ["÷", "Ed Sheeran"],
    ["Björk", "Björk"], ["Vol. 1", "The Band"], ["  spaced  out  ", "  A  B  "], ["", "Nobody"], ["   ", "Nobody"], ["★", ""], ["The Bends", ""],
    ["0", "0"], [null, null], ["İstanbul", "Straße"], ["ﬁve", "Ⅳ"], ["A B", "C\tD"], ...STRINGS.map((s) => [s, s])];
  assert.deepEqual(perl(PAIRS.map(([t, a]) => ({ module: "Favourites", fn: "keyFor", args: [t, a] }))), PAIRS.map(([t, a]) => fav.keyFor(t, a)), "keyFor");
  const recs = [["Kind of Blue", "Miles Davis", "k1"], ["<|°_°|>", "Caravan Palace", null], ["Kind of Blue", "Miles Davis", "dup"], ["Mezzanine", "Massive Attack", null]]
    .map(([title, subtitle, image_key], i) => ({ offset: i, title, subtitle, image_key, source: i === 3 ? "qobuz" : null }));
  const DOC = { entries: [{ key: fav.keyFor("Kind of Blue", "Miles Davis"), title: "Kind of Blue", artist: "Miles Davis", at: 5, image_key: "old" },
    { key: fav.keyFor("<|°_°|>", "Caravan Palace"), title: "<|°_°|>", artist: "Caravan Palace", at: 9, qobuz_id: "q1", image_key: "mine" },
    { key: fav.keyFor("Mezzanine", "Massive Attack"), title: "Mezzanine", at: 7, source: "tidal" }, { key: "gone|x", title: "Gone", artist: "X" }, { title: "no key" }, null] };
  for (const doc of [DOC, DOC.entries, {}, null]) for (const r of [recs, null]) {
    const rows = fav.rowsOf(doc);
    assert.deepEqual(perl([{ module: "Favourites", fn: "listOut", args: [perl([{ module: "Favourites", fn: "rowsOf", args: [doc] }])[0], r] }])[0], JSON.parse(JSON.stringify(fav.listOut(rows, r))), "the list");
  }
});

test("stored playlists are the same: their rows, the tile's mosaic, the track rows", () => {
  const pv = require("./playlistsview");
  const { coverKey, trackRecord } = require("./lms")._internal;
  const browse = require("./browse");
  const ROWS = [{ id: 7, playlist: "Mine", url: "file:///p/Mine.m3u", remote: 0 }, { id: "8", title: "Qobuz: Jazz", extid: "qobuz:playlist:1", remote: 1, url: "qobuz://x" }, { id: 9 }];
  assert.deepEqual(perl(ROWS.map((r) => ({ module: "Playlists", fn: "playlistRow", args: [r] }))), ROWS.map(pv.playlistRow), "rows");
  const A = (album, artist, cover, extra = {}) => ({ album, artist, coverid: cover, ...extra });
  const LOOPS = [
    [A("Mezzanine", "Massive Attack", "c1"), A("Mezzanine", "Massive Attack", "c1"), A("mezzanine", "MASSIVE ATTACK", "c9"), A("Mezzanine", "Other", null), A("", "X", "c2"),
      A("Kid A", "Radiohead", "-5"), A("Homogenic", "", null, { albumartist: "Björk" }), A(" In Rainbows ", "Radiohead", null, { artwork_url: "https://x/y.jpg" })],
    Array.from({ length: 20 }, (_, i) => A("Album " + i, "A", i % 3 ? "c" + i : null)), [], [A("Only", "One", null)]];
  const recs = [["Mezzanine", "Other", "lib-1"], ["Kid A", "Radiohead", "lib-2"], ["Homogenic", "Björk", null], ["Only", "One", "lib-3"]]
    .map(([title, subtitle, image_key], i) => /** @type {any} */ ({ ...search.indexRecord({ id: String(i), offset: i, title, subtitle }), image_key }));
  const idx = { records: recs };
  for (const loop of LOOPS) for (const want of [4, 2]) {
    const probe = pv.artProbe(loop, coverKey, want);
    assert.deepEqual(perl([{ module: "Playlists", fn: "artProbe", args: [loop, want] }])[0], JSON.parse(JSON.stringify(probe)), "probe");
    assert.deepEqual(perl([{ module: "Playlists", fn: "_mosaic", args: [probe, JSON.parse(JSON.stringify(recs))] }])[0], pv.mosaic(probe, (t, a) => browse.findRecordByName(idx, t, a)), "mosaic");
  }
  const TRACKS = [{ id: 1, title: "Angel", artist: "Massive Attack", album: "Mezzanine", duration: "379.5", coverid: "c1" }, { id: 2, title: "", duration: "" }, { id: 3, title: "X", trackartist: "T", album: "", coverid: "-3" }];
  assert.deepEqual(perl([{ module: "Playlists", fn: "trackRows", args: [perl(TRACKS.map((t) => ({ module: "Album", fn: "trackRecord", args: [t] })))] }])[0],
    JSON.parse(JSON.stringify(pv.trackRows(TRACKS.map(trackRecord)))), "track rows");
});

test("the library's own changes are the same: an edit set and removed, a merge made, renamed, grown from picks", () => {
  const edits = require("./albumedits"), merges = require("./albummerges");
  const E0 = [[edits.editKey("Kid A", "Radiohead"), { origTitle: "Kid A", origArtist: "Radiohead", title: "Kid A!", at: 1 }], [edits.editKey("X", "Y"), { origTitle: "X", origArtist: "Y", year: 1990, at: 2 }]];
  const SETS = [["Kid A", "Radiohead", { year: 2001 }], ["Kid A", "Radiohead", { title: null }], ["Kid A", "Radiohead", { title: "" }], ["X", "Y", { year: null }],
    ["New", "Band", { title: "Renamed", artist: "Other", year: 0 }], ["New", "Band", {}], ["Björk", "Homogenic", { art: "art-1", mbid: "m" }], ["New", "Band", { mbid: "only" }]];
  for (const [t, a, f] of SETS) {
    assert.deepEqual(perl([{ module: "Writes", fn: "setEdit", args: [E0, t, a, f, 99] }])[0], JSON.parse(JSON.stringify(edits.setEdit(E0, t, a, f, 99))), `set ${t} ${JSON.stringify(f)}`);
  }
  assert.deepEqual(perl([{ module: "Writes", fn: "removeEdit", args: [E0, "kid a", "RADIOHEAD"] }])[0], edits.removeEdit(E0, "kid a", "RADIOHEAD"), "remove");
  const P = (t, a, extra = {}) => ({ key: merges.partKey(t, a), title: t, artist: a, origTitle: t, origArtist: a, id: null, ...extra });
  const R0 = [{ id: "m_a", title: "Wall", artist: "PF", at: 1, parts: [P("Wall (Disc 1)", "PF"), P("Wall (Disc 2)", "PF")] },
    { id: "m_b", title: "Trio", artist: "Z", at: 2, parts: [P("T1", "Z"), P("T2", "Z"), P("T3", "Z")] }];
  const ITEMS = [[{ title: "Wall (Disc 2)", artist: "PF" }, { title: "Other, Vol. 1", subtitle: "Q", id: 7 }], [{ title: "A (CD 1)", artist: "B" }, { title: "a (cd 1)", artist: "b" }],
    [{ title: "T1", artist: "Z" }, { title: "New", artist: "N", origTitle: "Old", origArtist: "N" }], [{ title: "  Disc 3 ", artist: " Me " }, { title: "Two", artist: "Me", id: "9" }], [{ title: "Only" }], null,
    [null, { title: "", artist: "x" }, { title: "Real", artist: "y" }, { title: "Real 2", artist: "y" }]];
  for (const items of ITEMS) for (const opts of [{}, { title: "  Named ", artist: "Owner" }, { title: "  " }]) {
    const copy = JSON.parse(JSON.stringify(R0));
    assert.deepEqual(perl([{ module: "Writes", fn: "mergeRows", args: [copy, items, opts, 5, "m_new"] }])[0], JSON.parse(JSON.stringify(merges.mergeRows(JSON.parse(JSON.stringify(R0)), items, opts, 5, "m_new"))), "merge " + JSON.stringify(items));
  }
  for (const [id, t, a] of [["m_a", "Better", null], ["m_a", null, null], ["m_b", " ", "New Artist"], ["nope", "x", "y"]]) {
    const js = JSON.parse(JSON.stringify(R0)); const r = merges.renameRow(js, id, t, a);
    assert.deepEqual(perl([{ module: "Writes", fn: "_rename", args: [JSON.parse(JSON.stringify(R0)), id, t, a] }])[0], JSON.parse(JSON.stringify({ result: r, rows: js })), "rename " + id);
  }
  const recs = [{ offset: 0, title: "Wall", subtitle: "PF", mergeId: "m_a", partIds: ["11", "12"], id: "11" }, { offset: 1, title: "Kid A!", subtitle: "Radiohead", origTitle: "Kid A", origArtist: "Radiohead", id: "20" },
    { offset: 2, title: "Plain", subtitle: "P", id: "30" }, { offset: 3, title: "Stale merge", subtitle: "S", mergeId: "m_gone", id: "40" },
    { offset: 4, title: "Trio", subtitle: "Z", mergeId: "m_b", partIds: ["51", "52", "53"], id: "51" }];
  const idx = { byOffset: new Map(recs.map((r) => [r.offset, r])) };
  for (const items of [[{ offset: 2 }, { offset: 0 }], [{ offset: 1 }, { offset: "2" }, { title: "Sent", subtitle: "S" }], [{ offset: 99, title: "Gone", artist: "G" }, { offset: 3 }], [], [null, { offset: 0 }, { offset: 0 }], [{ offset: 4 }, { offset: 0 }]]) {   // two merges picked: the first one's name
    assert.deepEqual(perl([{ module: "Writes", fn: "_resolve", args: [recs, R0, items] }])[0], JSON.parse(JSON.stringify(merges.resolveItems(idx, R0, items))), "resolve " + JSON.stringify(items));
  }
});

test("the players are the same: their rows, a status read, the zone list, a zone's state, the queue, Now playing's album", () => {
  const { playerRecord, statusState, trackRecord } = require("./lms")._internal;
  const zv = require("./zonesview");
  const PLAYERS = [{ playerid: "aa:01", name: "Kitchen", modelname: "squeezelite", connected: 1, power: "1", isplayer: 1 }, { playerid: "aa:02", name: "", model: "baby", connected: "0", power: 0 },
    { playerid: "aa:03", name: "Ärzte room", isplayer: 0 }, { playerid: "aa:04", name: "bedroom" }];
  assert.deepEqual(perl(PLAYERS.map((p) => ({ module: "Zones", fn: "playerRecord", args: [p] }))), JSON.parse(JSON.stringify(PLAYERS.map(playerRecord))), "players");
  const T = (i, extra = {}) => ({ "playlist index": String(i), id: 100 + i, title: "T" + i, artist: "A", album: "Mezzanine", duration: "200.5", coverid: "c" + i, url: "file:///x" + i, type: "flc", samplerate: "96000", samplesize: "24", replay_gain: "-6.2", ...extra });
  const STATUSES = [
    { mode: "play", time: "12.5", duration: "200.5", "mixer volume": "35", "mixer muting": 0, playlist_cur_index: "1", playlist_tracks: 3, "playlist shuffle": "1", "playlist repeat": 2, playlist_loop: [T(1)] },
    { mode: "pause", "mixer volume": -20, "mixer muting": "1", playlist_cur_index: "5", playlist_loop: [T(0), T(1, { artist: "", trackartist: "TA", album_replay_gain: "-3", url: "qobuz://track/1" })] },
    { remoteMeta: { title: "Radio", artist: "Station", artwork_url: "https://x/a.png", bitrate: "320", type: "mp3" }, duration: "0" },
    {}, { mode: "stop", playlist_loop: [] }, { mode: "play", playlist_cur_index: 1, playlist_loop: [T(0), T(1, { title: "Second" })] }];   // the current row is not the first
  const states = STATUSES.map(statusState);
  assert.deepEqual(perl(STATUSES.map((s) => ({ module: "Zones", fn: "statusState", args: [s] }))), JSON.parse(JSON.stringify(states)), "status read");
  const recs = PLAYERS.map(playerRecord);
  const byId = { "aa:01": states[0], "aa:02": states[1], "aa:04": null };
  assert.deepEqual(perl([{ module: "Zones", fn: "_zones", args: [recs, byId] }])[0], JSON.parse(JSON.stringify(zv.zonesOut(recs, (id) => byId[id] || null))), "zones");
  for (const [i, st] of [...states.entries(), [9, null]]) for (const [fixed, radio] of [[false, false], [true, true]]) {
    assert.deepEqual(perl([{ module: "Zones", fn: "zoneStateOut", args: [recs[0], st, fixed, radio] }])[0], JSON.parse(JSON.stringify(zv.zoneStateOut(recs[0], st, fixed, radio))), `zone state ${i} ${fixed}`);
  }
  const tracks = [T(0), T(1), T(2, { duration: "", type: null }), T(3)].map((row) => ({ ...trackRecord(row), index: Number(row["playlist index"]) }));
  for (const cur of [2, 0, null, 9]) assert.deepEqual(perl([{ module: "Zones", fn: "queueOut", args: [tracks, cur] }])[0], JSON.parse(JSON.stringify(zv.queueOut(tracks, cur))), "queue " + cur);
  const albums = [["Mezzanine", "Massive Attack"], ["Greatest Hits", "Queen"], ["Greatest Hits", "ABBA"], ["Homogenic", "Björk & Friends"]].map(([title, subtitle], i) => ({ offset: i, title, subtitle }));
  for (const t of [{ album: "Mezzanine", artist: "Massive Attack" }, { album: "greatest hits", artist: "abba" }, { album: "Greatest Hits", artist: "" }, { album: "Homogenic", artist: "Bjork" }, { album: "", artist: "X" }, { album: "Nope", artist: "Queen", url: "qobuz://x", coverId: "c" }]) {
    const r = zv.nowPlayingRecord(albums, t);
    assert.deepEqual(perl([{ module: "Zones", fn: "_np", args: [albums, t] }])[0], r ? r.offset : null, "now playing " + t.album);
    assert.deepEqual(perl([{ module: "Zones", fn: "nowPlayingFallback", args: [t] }])[0], JSON.parse(JSON.stringify(zv.nowPlayingFallback(t))), "fallback " + t.album);
  }
});

test("favourite changes are the same: added, removed, toggled, and the address Lyrion files one under", () => {
  const fav = require("./favourites");
  const { favouriteUrl } = require("./lms");
  const browse = require("./browse");
  const K = (t, a, at, extra = {}) => ({ key: fav.keyFor(t, a), title: t, artist: a, at, ...extra });
  const ROWS = [K("Mezzanine", "Massive Attack", 5, { lms_url: "db:x" }), K("<|°_°|>", "Caravan Palace", 9), K("Old", "Z", 1)];
  const ALBUMS = [{ title: " Mezzanine ", subtitle: "Massive Attack", source: "qobuz", qobuz_id: "q1" }, { title: "New One", artist: "Band", image_key: "c1", extid: "tidal:album:2", lms_url: "tidal://album:2" },
    { title: "", artist: "X" }, { title: "!!!", artist: "!!!" }, { title: "Old", artist: "Z", offset: 3 }, null];
  for (const a of ALBUMS) {
    assert.deepEqual(perl([{ module: "Favourites", fn: "addRow", args: [ROWS, a, 77] }])[0], JSON.parse(JSON.stringify(fav.addRow(ROWS, a, 77))), "add " + JSON.stringify(a));
    for (const want of [undefined, true, false]) {
      if (!a) continue;
      assert.deepEqual(perl([{ module: "Favourites", fn: "toggleRows", args: [ROWS, a, want === undefined ? null : want, 77] }])[0], JSON.parse(JSON.stringify(fav.toggleRows(ROWS, a, want, 77))), `toggle ${want} ` + JSON.stringify(a));
    }
  }
  for (const [t, a] of [["mezzanine", "MASSIVE ATTACK"], ["Nope", "X"], ["", ""]]) {
    assert.deepEqual(perl([{ module: "Favourites", fn: "removeRow", args: [ROWS, t, a] }])[0], JSON.parse(JSON.stringify(fav.removeRow(ROWS, t, a))), "remove " + t);
  }
  const recs = [{ offset: 0, title: "First", subtitle: "A" }, { offset: 1, title: "Kid A (edited)", subtitle: "Radiohead", origTitle: "Kid A", origArtist: "Radiohead" },
    { offset: 2, title: "Fav", subtitle: "F", favUrl: "db:album.title=Fav&contributor.name=F" }, { offset: 3, title: "Stream", subtitle: "S", extid: "qobuz:album:9" },
    { offset: 4, title: "Björk Song & Co. (it's 'live')!", subtitle: "Björk ~ * friends" }].map((r) => ({ ...search.indexRecord(r), ...r }));
  const idx = { records: recs, byOffset: new Map(recs.map((r) => [r.offset, r])) };
  for (const a of [{ offset: 1 }, { offset: "2" }, { offset: 3 }, { offset: 4 }, { offset: 99, title: "First", artist: "A" }, { offset: null, title: "Catalogue", qobuz_id: "77" },
    { offset: "", extid: "tidal:album:5" }, { title: "kid a (edited)", artist: "radiohead" }, { title: "Unknown" }, { offset: true, title: "x" }]) {
    assert.deepEqual(perl([{ module: "Favourites", fn: "_lmsUrl", args: [JSON.parse(JSON.stringify(recs)), a] }])[0], fav.lmsUrlFor(idx, a, (t, ar) => browse.findRecordByName(idx, t, ar), favouriteUrl), "url " + JSON.stringify(a));
  }
  const { decodeUrlLoose } = require("./lms")._internal;
  const URLS = ["db:album.title=Bj%C3%B6rk&x=1", "100%", "%E0%A4%A", "%ZZ", "plain", "a%20b%2Fc", "%C3%28"];
  assert.deepEqual(perl(URLS.map((u) => ({ module: "Favourites", fn: "decodeUrlLoose", args: [u] }))), URLS.map(decodeUrlLoose), "decode");
});

test("the Player pane is the same: sync groups, Don't Stop The Music, a pref read, the settings answer", () => {
  const zv = require("./zonesview");
  const { playerRecord } = require("./lms")._internal;
  const G = [{ syncgroups_loop: [{ sync_members: "a,b", sync_member_names: "A,B" }, { sync_members: "c,,d", sync_member_names: "" }] }, {}, { syncgroups_loop: [] }];
  assert.deepEqual(perl(G.map((r) => ({ module: "Zones", fn: "syncGroupsOf", args: [r] }))), G.map(zv.syncGroupsOf), "groups");
  const do_ = (k) => ({ actions: { do: { cmd: ["playerpref", "plugin.dontstopthemusic:provider", k] } } });
  const D = [{ item_loop: [{ text: "Off", ...do_(0), radio: 0 }, { text: "Similar", ...do_("SIM"), radio: "1" }, { ...do_("X") }, { text: "Bad", actions: { do: { cmd: ["a", "b"] } } }, null] }, {}];
  assert.deepEqual(perl(D.map((r) => ({ module: "Zones", fn: "dstmOf", args: [r] }))), D.map(zv.dstmOf), "dstm");
  const P = [[{ _p2: "1" }, "x"], [{ _p3: 0 }, "x"], [{ x: "v" }, "x"], [{}, "x"], [{ _p2: null, _p3: "y" }, "x"]];
  assert.deepEqual(perl(P.map(([r, n]) => ({ module: "Zones", fn: "prefOf", args: [r, n] }))), P.map(([r, n]) => zv.prefOf(r, n)), "pref");
  const players = [{ playerid: "a", name: "Kitchen", modelname: "squeezelite" }, { playerid: "b", name: "Den" }, { playerid: "c", name: "Bath" }].map(playerRecord);
  const got = (over) => ({ name: null, power: true, modes: { shuffle: 1, repeat: null }, groups: zv.syncGroupsOf(G[0]), dstm: zv.dstmOf(D[0]), prefs: { a: "1", b: "", c: null, d: 0 }, ...over });
  for (const [id, over] of [["a", {}], ["b", { name: "Renamed" }], ["c", { groups: [] }], ["zz", { power: null }]]) {
    assert.deepEqual(perl([{ module: "Zones", fn: "playerSettingsOut", args: [id, got(over), players] }])[0], JSON.parse(JSON.stringify(zv.playerSettingsOut(id, got(over), players))), "settings " + id);
  }
});

test("the settings' rules are the same: the Home rows repaired, the features' flags", () => {
  const f = require("./features");
  const STORED = [undefined, null, [], [{ id: "random", on: false }, { id: "random", on: true }, { id: "nope" }, { id: 5 }, null, "x", { id: "history" }, { id: "lotw", on: 0 }, { id: "genres", on: "false" }],
    f.HOME_ROW_IDS.map((id, i) => ({ id, on: i % 2 === 0 })).reverse(), "garbage"];
  assert.deepEqual(perl(STORED.map((s) => ({ module: "Settings", fn: "repairHomeRows", args: [s === undefined ? null : s] }))), STORED.map((s) => f.repairHomeRows(s, f.HOME_ROW_IDS)), "home rows");
  const flags = (s) => Object.fromEntries(f.FEATURE_IDS.map((id) => [id, (s || {})[id] === true]));   // lib/features.js readFlags + all()
  for (const s of [{}, { labels: true, smartPicks: "true", shelf: 1, diagnostics: false }, null, { shelf: true, homeRows: [] }]) {
    assert.deepEqual(perl([{ module: "Settings", fn: "features", args: [s] }])[0], flags(s), "features " + JSON.stringify(s));
    // as a Perl test reads it: 1/0, never the JSON false (a reference, which Perl reads as true)
    assert.deepEqual(perl(f.FEATURE_IDS.map((id) => ({ module: "Settings", fn: "enabled", args: [s, id] }))), f.FEATURE_IDS.map((id) => (flags(s)[id] ? 1 : 0)), "enabled " + JSON.stringify(s));
  }
  assert.deepEqual(perl([{ module: "Settings", fn: "_ids", args: [] }])[0], { features: f.FEATURE_IDS, rows: f.HOME_ROW_IDS }, "the same ids");
});

test("Dynamic Playlists are the same: rules sanitised on read, saved over by id or name, the cap, the order, the row", () => {
  const LP = require("./liveplaylists");
  const { LIB_SORTS, seededRank } = require("./libraryview");
  const rules = LP.makeRules([...LIB_SORTS], ["any", "never", "6", "12"]);
  const ids = () => { let n = 0; return () => "new" + ++n; };
  const DOCS = [{ playlists: [{ id: "a", name: "  Rock  ", view: { sort: "year", dir: "desc", seed: "7", played: "6", genre: ["Rock", "!Pop", "Rock", "", 5], decade: ["1990", "!2000", "1995", "!abc", "990"], letter: ["!A"] }, limit: "50", order: "random", at: 3 },
    { name: "", view: {} }, { id: "", name: "x".repeat(130), limit: 0, order: "bogus", at: "5" }, { name: "Big", limit: 9999, view: { sort: "nope", seed: -2, played: "7" } }, null, "str"] }, [{ name: "bare list" }], {}, null];
  for (const d of DOCS) assert.deepEqual(perl([{ module: "LivePlaylists", fn: "_rows", args: [d, 42] }])[0], rules.rowsOf(d, ids(), 42), "rows " + JSON.stringify(d).slice(0, 40));
  const rows = rules.rowsOf(DOCS[0], ids(), 42);
  const full = Array.from({ length: 50 }, (_, i) => ({ ...rows[0], id: "f" + i, name: "P" + i }));
  for (const [rs, input] of [[rows, { name: "New one", view: { genre: ["Jazz"] } }], [rows, { id: "a", name: "Renamed", limit: 25 }], [rows, { name: "big", order: "random" }],
    [rows, { name: "  " }], [full, { name: "One more" }], [full, { id: "f3", name: "Edited when full" }], [full, { name: "p7" }], [rows, { id: "missing", name: "Rock" }]]) {
    assert.deepEqual(perl([{ module: "LivePlaylists", fn: "_put", args: [rs, input, 99] }])[0], JSON.parse(JSON.stringify(rules.putRows(rs, input, ids(), 99))), "put " + JSON.stringify(input));
  }
  const albums = ["Mezzanine", "Kid A", "Homogenic", "Zed", "In Rainbows", "Extra"].map((t, i) => ({ ...search.indexRecord({ id: String(i), offset: i, title: t, subtitle: "A" + i }), image_key: i === 2 ? null : i === 5 ? "c0" : "c" + i }));   // four distinct covers, one twice
  for (const rec of [{ order: "album", view: { seed: 1 }, limit: 3 }, { order: "random", view: { seed: 7 }, limit: 100 }, { order: "random", view: {}, limit: 2 }, { limit: 9 }]) {
    const js = LP.ordered(albums, rec, seededRank);
    assert.deepEqual(perl([{ module: "LivePlaylists", fn: "_ordered", args: [albums, rec] }])[0], js.map((a) => a.offset), "order " + JSON.stringify(rec));
    assert.deepEqual(perl([{ module: "LivePlaylists", fn: "summaryOf", args: [{ id: "x", name: "N", ...rec }, js] }])[0], JSON.parse(JSON.stringify(LP.summaryOf({ id: "x", name: "N", ...rec }, js))), "summary");
  }
});

test("Random Album Radio decides the same, and reads Don't Stop The Music the same", () => {
  const { radioDecision, dstmIsOn } = require("./radio");
  const st = (mode, index, total) => ({ mode, index, total });
  const CASES = [];
  for (const mode of ["play", "pause", "stop", "x"]) for (const [i, t] of [[0, 1], [1, 3], [2, 3], [null, null], [0, 0], [5, 3], [null, 2], [1, null], [null, 0]]) {   // [null, 0]: an empty queue, no track
    for (const [en, dstm] of [[true, false], [false, false], [true, true]]) CASES.push([st(mode, i, t), en, dstm]);
  }
  CASES.push([null, true, false], [{ mode: "stop" }, true, false]);
  assert.deepEqual(perl(CASES.map((a) => ({ module: "Radio", fn: "radioDecision", args: a }))), CASES.map((a) => radioDecision(...a)), "decision");
  const V = ["LMS_MIX", "0", 0, "", null, " 0 ", "1", " x "];
  assert.deepEqual(perl(V.map((v) => ({ module: "Radio", fn: "dstmIsOn", args: [v] }))).map(Boolean), V.map(dstmIsOn), "dstm");
});

test("the Shelf is the same: buckets, kinds, versions, genres commonest first, the Formats tiles and their order", () => {
  const { shelfAnswer } = require("./shelf-routes");
  const { shelfBucket } = require("./shelf");
  const favourites = require("./favourites");
  const ALBUMS = [
    { offset: 0, title: "In Rainbows (Deluxe Edition)", subtitle: "Radiohead", sortArtist: "radiohead", image_key: "k0", genre: "Rock", year: 2007, quality: "FLAC 24/96", fmtType: "flc", fmtRate: 96000, fmtBits: 24, kinds: ["album"] },
    { offset: 1, title: "Kid A", subtitle: "Radiohead", sortArtist: "radiohead", genre: "Rock", year: 2000, fmtType: "flc", fmtRate: 44100, fmtBits: 16 },
    { offset: 2, title: "Mezzanine", subtitle: "Massive Attack", sortArtist: "massive attack", genre: "Trip-Hop", year: 0, fmtType: "mp3", fmtRate: 44100, fmtBits: 16, kinds: ["album", "live"] },
    { offset: 3, title: "Bitches Brew", subtitle: "Miles Davis", sortArtist: "miles davis", genre: "jazz", year: null, fmtType: "dsf", fmtRate: 2822400, fmtBits: 1 },
    { offset: 4, title: "Kind of Blue", subtitle: "Miles Davis", sortArtist: "miles davis", genre: "Jazz", year: 1959, fmtType: "flc", fmtRate: 5644800, fmtBits: 1 },
    { offset: 5, title: "Hi-Res 48", subtitle: "!!!", sortArtist: "!!!", fmtType: "dff", fmtRate: 3072000 },
    { offset: 6, title: "Streamed", subtitle: "Björk", sortArtist: "bjork", source: "qobuz", genre: "Pop", year: 1995 },
    { offset: 7, title: "Tidal one", subtitle: "Ólafur Arnalds", sortArtist: "Ólafur arnalds", source: "tidal", fmtType: "flc", fmtRate: 88200, fmtBits: 24 },
    { offset: 8, title: "Rate only", subtitle: "2Pac", sortArtist: "2pac", fmtType: "wav", fmtRate: 192000 },
    { offset: 9, title: "Bits only", subtitle: "0 Artist", sortArtist: "0 artist", fmtType: "alc", fmtBits: 24, genre: "Rock" },
    { offset: 10, title: "Unknown", subtitle: "Straße", sortArtist: "ßtraße", fmtType: "xyz", genre: "Pop" },
    { offset: 11, title: "AAC", subtitle: "Ké", sortArtist: "", fmtType: "m4a", fmtRate: 44100, fmtBits: 16, kinds: [] },
    { offset: 12, title: "Opus", subtitle: "Ry X", sortArtist: "ry x", fmtType: "ops", fmtRate: 48000, fmtBits: 24, origTitle: "Opus Old", origArtist: "Ry X" },
    { offset: 13, title: "!!!", subtitle: "!!!", sortArtist: "!!!", fmtType: "aiff", fmtRate: 44100, fmtBits: 16, genre: "Pop", year: 2004 },
  ];
  const KEYS = [favourites.keyFor("Kid A", "Radiohead"), favourites.keyFor("Opus Old", "Ry X"), favourites.keyFor("!!!", "!!!")];
  const keys = new Set(KEYS);
  const js = shelfAnswer(ALBUMS, { favOf: (al) => keys.has(favourites.keyFor(al.title, al.subtitle)) || keys.has(favourites.keyFor(al.origTitle || al.title, al.origArtist || al.subtitle)),
    labelOf: () => null, formatOf: (al) => al.quality || null });
  assert.deepEqual(perl([{ module: "Shelf", fn: "_answer", args: [ALBUMS, KEYS] }])[0], JSON.parse(JSON.stringify(js)));
  const B = ["", "the", "Ölafur", "ßtrasse", "1", "0", "9x", "#", "a", "Z", "坂本"];
  assert.deepEqual(perl(B.map((b) => ({ module: "Shelf", fn: "shelfBucket", args: [b] }))), B.map(shelfBucket));
  // the tiles straight from format facts, channels too (Lyrion gives none, Mandarin's tiles name them)
  const shelfFormat = require("../public/shelf-format.js");
  const FX = [null, [1, 44100, 16, 2], [1, 96000, 24, 6], [13, 2822400, 1, 2], [13, 2822400, 1, 6], [13, null, null, null], [null, 11289600, 1, null],
    [4, 44100, 16, 2], [4, null, null, 6], [12, null, null, null], [99, null, null, null], [5, 352800, null, 2], [3, null, 32, 8], [1, 44100, 16, null]];
  assert.deepEqual(perl(FX.map((fx) => ({ module: "Shelf", fn: "keyOf", args: [fx] }))), FX.map(shelfFormat.keyOf));
  assert.deepEqual(perl([{ module: "Shelf", fn: "ordered", args: [FX] }])[0], shelfFormat.ordered(FX));
  assert.deepEqual(perl([{ module: "Shelf", fn: "_kindsList", args: [] }])[0], require("./albumkinds").KINDS);
});

test("playlist shares are the same: the text rules, the document, blobs read across, the import and the save", () => {
  const share = require("./share");
  const SI = require("./shareimport");
  const zlib = require("zlib");
  const TEXTS = ["Hello", "  a   b　c﻿ ", "x\u0085y", 5, null, true, ["a"], "😀".repeat(260), "é", ""];   // (not an emoji cut in half at the limit: JavaScript keeps half, a broken character; the plugin leaves it out)
  assert.deepEqual(perl(TEXTS.map((t) => ({ module: "Share", fn: "shareText", args: [t, 500] }))), TEXTS.map((t) => share.shareText(t, 500)), "shareText");
  assert.deepEqual(perl(TEXTS.map((t) => ({ module: "Share", fn: "shareText", args: [t, 4] }))), TEXTS.map((t) => share.shareText(t, 4)), "shareText short");
  const INTS = [5, "7", " 8x", "x8", 3.9, -2, "1e3", 1e21, null, true, [12], [12, 3], [], " 12", "１２", 1000, 2999, 3000, "0x10"];
  assert.deepEqual(perl(INTS.map((v) => ({ module: "Share", fn: "shareInt", args: [v, 1, 2999] }))), INTS.map((v) => share.shareInt(v, 1, 2999)), "shareInt");
  const URIS = [["spotify:track:1", " https://x.y/z ", "spotify:track:1", "no scheme", "1abc:x", "ſpotify:x", "a:", 5, null, "b:" + "x".repeat(600), "c:1", "d:2", "e:3"], "x", null];
  assert.deepEqual(perl(URIS.map((v) => ({ module: "Share", fn: "shareUriList", args: [v] }))), URIS.map(share.shareUriList), "shareUriList");
  const PRUNE = [{ a: "", b: null, c: [], d: {}, e: 0, f: "x", g: [1], h: { i: 1 }, j: false }];
  assert.deepEqual(perl(PRUNE.map((o) => ({ module: "Share", fn: "_prune", args: [o] }))), PRUNE.map(share.sharePrune), "sharePrune");

  const ENTRIES = [{ title: " Airbag ", artist: "Radiohead", album: "OK Computer", track_no: 1, duration_ms: 284000.4, year: "1997", disc: 1, isrc: "GBAYE9700378",
    identifier: ["https://musicbrainz.org/recording/x"], location: ["file:///nope"], offset: 4, image_key: "local" }, { title: "" }, null, "text", { title: "Untitled", track_no: 0, year: 99999, extra: 1 },
  { title: "Café", qobuz_album_id: "0060253780968", tidal_album_id: 123, upc: "  " }];
  const doc = (b) => { b.doc.playlist.date = "D"; b.doc.playlist.extension["https://musicbrainz.org/doc/jspf#playlist"].additional_metadata.generator_version = "1.0"; return b; };
  for (const meta of [{ name: " My  mix ", annotation: "for you" }, {}, { name: "", annotation: 5 }]) {
    assert.deepEqual(perl([{ module: "Share", fn: "_build", args: [meta, ENTRIES] }])[0], doc(share.buildShareDoc(meta, ENTRIES, "1.0")), "build " + JSON.stringify(meta));
  }
  const many = Array.from({ length: 2003 }, (_, i) => ({ title: "T" + i }));
  const big = perl([{ module: "Share", fn: "_build", args: [{}, many] }])[0];
  assert.deepEqual([big.track_count, big.truncated, big.skipped], [2000, true, 0], "the cap");

  // a blob each side made, read by the other, and the ways a pasted one arrives
  const d = doc(share.buildShareDoc({ name: "Across" }, ENTRIES, "1.0")).doc;
  const fromJs = share.encodeSharePayload(d);
  const raw = zlib.gzipSync(Buffer.from(JSON.stringify(d)), { level: 9 }).toString("base64url");
  const fromPerl = perl([{ module: "Share", fn: "encodeSharePayload", args: [d] }])[0];
  assert.deepEqual(share.decodeSharePayload(fromPerl), d, "the plugin's blob reads on the server");
  const BLOBS = [fromJs, fromJs + " Enjoy!", "Look: mdrp1:" + raw.replace(/(.{20})/g, "$1\n> ") + "\nCheers", fromJs.slice(0, -3), "nothing here", "MDRP1:", "MDRP1: !!!",
    "MDRP1:" + zlib.gzipSync(Buffer.from("not json")).toString("base64url"), "MDRP1:" + zlib.gzipSync(Buffer.from('{"playlist":{}}')).toString("base64url"),
    "MDRP1:" + zlib.gzipSync(Buffer.from("5")).toString("base64url"), "MDRP1:" + raw + "x", "MDRP1:" + raw + "xy", "MDRP1:" + raw + "AB"];
  // a share in two gzip members (Node reads on into a second), and one whose last base64 group trailing words corrupt
  const text = JSON.stringify(d), half = Math.floor(text.length / 2);
  BLOBS.push("MDRP1:" + Buffer.concat([zlib.gzipSync(Buffer.from(text.slice(0, half))), zlib.gzipSync(Buffer.from(text.slice(half)))]).toString("base64url"));
  for (let k = 0; ; k++) {
    const r = zlib.gzipSync(Buffer.from(JSON.stringify({ playlist: { title: "x".repeat(k), track: [] } })), { level: 9 }).toString("base64url");
    if (r.length % 4 === 0) { BLOBS.push("MDRP1:" + r + " H4sI then words", "MDRP1:" + r + "A", "MDRP1:" + r + "H4"); break; }   // a tail that looks like another member: shaved
  }
  { // a gzip header with a file name, one with an extra field, a wrong checksum, a trailer cut short
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify(d)));
    const named = Buffer.concat([gz.subarray(0, 3), Buffer.from([8]), gz.subarray(4, 10), Buffer.from("x.json\0"), gz.subarray(10)]);
    const extra = Buffer.concat([gz.subarray(0, 3), Buffer.from([4]), gz.subarray(4, 10), Buffer.from([3, 0, 1, 2, 3]), gz.subarray(10)]);
    const crc = Buffer.from(gz); crc[crc.length - 6] ^= 1;
    for (const b of [named, extra, crc, gz.subarray(0, gz.length - 3)]) BLOBS.push("MDRP1:" + b.toString("base64url"));
  }
  const jsDecode = (b) => { try { return { doc: share.decodeSharePayload(b) }; } catch (e) { return { error: /** @type {Error} */ (e).message }; } };
  assert.deepEqual(perl(BLOBS.map((b) => ({ module: "Share", fn: "_decode", args: [b] }))), BLOBS.map(jsDecode), "decode");

  // the import against a library, and what a save picks
  const rows = [{ id: "1", offset: 0, title: "OK Computer", subtitle: "Radiohead", image_key: "k1" }, { id: "2", offset: 1, title: "Gold", subtitle: "ABBA" },
    { id: "3", offset: 2, title: "Gold", subtitle: "Spandau Ballet" }, { id: "4", offset: 3, title: "Watch the Throne", subtitle: "Jay-Z & Kanye West" },
    { id: "5", offset: 4, title: "Greatest Hits", subtitle: "Queen" }, { id: "6", offset: 5, title: "Duets", subtitle: "Ann & Bob" },
    { id: "7", offset: 6, title: "Duets", subtitle: "Ann & Cy" }, { id: "8", offset: 7, title: "!!!", subtitle: "!!!" },
    { id: "9", offset: 8, title: "Watch the Throne", subtitle: "A Tribute Band" }];
  const index = search.makeIndex(); search.loadRecords(index, rows);
  const tracks = [{ title: "Airbag", creator: "Radiohead", album: "OK Computer", trackNum: "1" }, { title: "Waterloo", creator: "", album: "Gold" },
    { title: "Waterloo", creator: "ABBA", album: "Gold" }, { title: "Otis", creator: "Kanye West", album: "Watch the Throne", trackNum: 4 }, { title: "x", album: "" },
    { title: "", album: "Gold" }, "junk", null, { title: "Bohemian Rhapsody", creator: "Queen", album: "greatest hits" }, { title: "Nope", creator: "Nobody", album: "Nothing" },
    { title: "Duet", creator: "Ann", album: "Duets" }, { title: "Heart", creator: "!!!", album: "" }, { title: "Heart", creator: "!!!", album: "!!!" }];
  const share1 = { playlist: { title: "  Road  trip ", track: tracks } };
  assert.deepEqual(perl([{ module: "Share", fn: "_import", args: [index.records, share1] }])[0], SI.importAnswer(index, share1), "import");
  assert.deepEqual(perl([{ module: "Share", fn: "_import", args: [index.records, { playlist: { track: many } }] }])[0], SI.importAnswer(index, { playlist: { track: many } }), "import past the cap");
  const ALBUM_TRACKS = { 0: [{ title: "Airbag", url: "file:///a.flac" }, { title: "Paranoid Android", url: null }], 1: [{ title: "Waterloo", url: "file:///w.flac" }], 4: [] };
  const items = [{ offset: 0, title: "airbag" }, { offset: 0, title: "Paranoid Android" }, { offset: "1", title: "Waterloo" }, { offset: 1, title: "Waterloo" }, { offset: 9 }, null,
    { offset: 4, title: "Bohemian Rhapsody" }, { offset: 1, title: 5 }];
  const recOf = (/** @type {any} */ o) => index.byOffset.get(o);
  const js = { albums: SI.saveAlbums(items, recOf).map((r) => r.offset), ...SI.pickTracks(items, recOf, (r) => /** @type {any} */ (ALBUM_TRACKS)[r.offset] || []) };
  assert.deepEqual(perl([{ module: "Share", fn: "_pick", args: [index.records, items, ALBUM_TRACKS] }])[0], js, "save");
  const PT = [{ title: "A", artist: "B", album: "C", trackNum: 3, duration: 201.2006 }, { title: "D", trackNum: 0, duration: null }, { title: "E", duration: 0.0005 }];
  assert.deepEqual(perl([{ module: "Share", fn: "playlistEntries", args: [PT] }])[0], SI.playlistEntries(PT), "a stored playlist's entries");
});

test("the streaming services are the same: the root menu read, a failed probe keeping what was known, the online library's words", () => {
  const SV = require("./services");
  const OL = require("./onlinelib");
  const ROOTS = [null, {}, { item_loop: [] }, { item_loop: [{}] }, { item_loop: [{ text: "Search" }] }, { item_loop: [], window: { textarea: "Please sign in" } },
    { item_loop: [{}], window: { textarea: 0 } }, { item_loop: [], window: { textarea: "0" } }, { item_loop: [null, {}], window: {} }];
  assert.deepEqual(perl(ROOTS.map((r) => ({ module: "Services", fn: "rootStatus", args: ["qobuz", r] }))), ROOTS.map((r) => SV.rootStatus("qobuz", r)), "root");
  const APPS = [[], [{ tag: "qobuz", name: "Qobuz" }, { tag: "bandcamp", name: "Bandcamp" }, { tag: "bandcamp", name: "Again" }]];
  assert.deepEqual(perl(APPS.map((a) => ({ module: "Services", fn: "tagsOf", args: [a] }))), APPS.map(SV.tagsOf), "tags");
  const tags = ["qobuz", "tidal", "deezer", "spotty", "bandcamp", "radio"];
  const names = { bandcamp: "Bandcamp" };
  const results = [{ installed: true, usable: true, notice: null }, { failed: true, installed: true }, { installed: true, usable: false, notice: "Not signed in", empty: true },
    { installed: false, usable: false }, { installed: true, usable: true, notice: "" }, null];
  const before = [{ tag: "tidal", name: "TIDAL", installed: true, usable: true, notice: null }, { tag: "deezer", name: "Deezer", installed: true, usable: false, notice: "x" }];
  for (const settling of [false, true]) {
    for (const was of [before, []]) {
      assert.deepEqual(perl([{ module: "Services", fn: "decide", args: [tags, results, was, names, settling] }])[0],
        SV.decide(tags, results, was, (t) => SV.SERVICE_LABEL[t] || /** @type {any} */ (names)[t] || t, settling), "decide " + settling + " " + was.length);
    }
  }
  const SAY = [["Qobuz", 1, true, true], ["Qobuz", 12, false, false], ["TIDAL", 0, false, true], ["TIDAL", 0, null, false], ["Qobuz", 0, true, null], ["Qobuz", 0, null, null]];
  assert.deepEqual(perl(SAY.map((a) => ({ module: "Services", fn: "sayFor", args: a }))), SAY.map((a) => OL.sayFor(.../** @type {[string, number, any, any]} */ (a))), "words");
  const recs = [{ source: "qobuz" }, { source: "qobuz" }, { source: "tidal" }, {}, { source: "local" }, { source: "deezer" }];
  const label = (/** @type {string} */ t) => SV.SERVICE_LABEL[t] || t;
  const PREFS = [{ olState: "enabled", qobuz: "1", tidal: "0", purchases: "1" }, { olState: "disabled", qobuz: null, tidal: null, purchases: "0" }, { olState: null, qobuz: "0", tidal: "1", purchases: null }];
  const LISTS = [[], [{ tag: "qobuz", installed: true }, { tag: "tidal", installed: false }], [{ tag: "tidal", installed: true }]];
  for (const p of PREFS) for (const l of LISTS) for (const rs of [recs, [{}]]) {
    assert.deepEqual(perl([{ module: "Services", fn: "onlineAnswer", args: [rs, p, l, 5] }])[0], OL.answer(rs, p, l, label, 5), "online " + JSON.stringify([p, l, rs.length]));
  }
});

test("every plugin's menus read the same: the action merge, the commands allowed, the rows and the menu the apps draw", () => {
  const A = require("./apps")._internal;
  const AA = require("./appalbums");
  const browse = require("./browse");
  const base = { actions: { go: { cmd: ["qobuz", "items"], params: { menu: "qobuz" }, itemsParams: "params" }, play: { cmd: ["qobuz", "playlist", "play"], itemsParams: "params", nextWindow: "nowPlaying" },
    add: { cmd: ["qobuz", "playlist", "add"], itemsParams: "params" }, "add-hold": { cmd: ["qobuz", "playlist", "insert"], itemsParams: "params" },
    more: { cmd: ["qobuz", "items"], params: { menu: "qobuz", isContextMenu: 1 }, itemsParams: "params" } }, parentParams: { item_id: "0.1", touchToPlay: 1 } };
  const items = [
    { text: "In Rainbows\nRadiohead (2007)", type: "playlist", icon: "/imageproxy/https%3A%2F%2Fstatic.qobuz.com%2Fa.jpg/image.jpg", params: { item_id: "0.1.0", touchToPlay: 1 },
      presetParams: { favorites_url: "qobuz://album:abc" } },
    { text: "Kid A\nRadiohead (2000)", type: "playlist", icon: "https://x.y/k.jpg", params: { item_id: "0.1.1", empty: "" }, commonParams: { item_id: "zzz", extra: 0 } },
    { text: "Search", type: "search", input: { title: "Search Qobuz" }, actions: { go: { cmd: ["qobuz", "items"], params: { search: "__TAGGEDINPUT__", item_id: "0.0" } } } },
    { text: "Shuffle", radio: "1", actions: { do: { cmd: ["qobuz", "items"], params: { sort: "shuffle" } } } },
    { text: "Hi-res only", checkbox: 0, actions: { do: { cmd: ["qobuz", "items"], params: { hires: 1 } } } }, { text: "Lossless", checkbox: "1", actions: { do: { cmd: ["qobuz", "items"], params: { l: 1 } } } },
    { text: "Move to Wish List", actions: { do: { cmd: ["listenlater", "move"], params: { to: "wish" }, nextWindow: "parent" } } },
    { text: "Sorted by date (tap to change)", actions: { go: { cmd: ["lh", "items"], params: { sort: 1 }, nextWindow: "refresh" } } },
    { text: "Website", weblink: "https://example.org" }, { text: "Just words", style: "itemNoAction" }, { text: "A line\nof review text", type: "text" },
    { text: "Genres", icon: "plugins/Qobuz/html/images/genres.png", actions: { go: { cmd: ["qobuz", "items"], params: { item_id: "0.5" } } } },
    { text: "A track", type: "audio", icon: "-12", params: { item_id: "0.9" }, goAction: "play" }, { text: "Cover", icon: "1a2b3c4d", params: { item_id: "0.8" } },
    { text: "Null go", actions: { go: null }, params: { item_id: "0.7" } }, { name: "Named only", "icon-id": "7", actions: { more: { cmd: ["trackinfo", "items"], params: { track_id: 3 } } } },
    {}, { text: "Folder", icon: "plugins/LL/i.png", mpp_title: "Listen Later", mpp_subtitle: "", mpp_icon: "later", actions: { go: { cmd: ["listenlater", "items"], params: { f: 1 } } } },
    { text: "Two\nlines\nhere", nextWindow: "home", actions: { go: { cmd: ["x", "items"] } }, textkey: "T" },
  ];
  const recs = [{ id: "1", offset: 0, title: "In Rainbows (2007 Deluxe)", subtitle: "Radiohead", extid: "qobuz:album:abc", image_key: "c1" }, { id: "2", offset: 1, title: "Kid A", subtitle: "Radiohead" }];
  const index = search.makeIndex(); search.loadRecords(index, recs);
  const finder = AA.serviceAlbumFinder({ records: () => index.records, findRecordByName: (t, a) => browse.findRecordByName(index, t, a) });
  const ANSWERS = [{ count: "18", offset: 0, base, item_loop: items, window: { text: "Qobuz" } }, { count: 2, base, item_loop: items.slice(0, 2).concat(items.slice(10, 13)), title: "Albums" },
    { item_loop: [], window: { textarea: "Sign in" } }, { networkerror: "Down" }, { item_loop: items, base, mpp_layout: "albums" }, { item_loop: items.slice(0, 6), base, window: { windowStyle: "text_list" } }, null,
    { item_loop: [1, 2, 3, 4, 5].map((n) => ({ text: "Track " + n, type: "audio", icon: "https://c/" + n + ".jpg", params: { item_id: "1." + n } })), base }];
  for (const r of ANSWERS) for (const quiet of [false, true]) for (const withRecs of [null, index.records]) {
    const acts = [];
    const mint = (/** @type {any} */ a) => { acts.push(a); return "t" + acts.length; };
    const menu = A.shapeMenu(r, mint, quiet, withRecs ? (/** @type {any} */ it) => finder("qobuz", it) : null);
    assert.deepEqual(perl([{ module: "Apps", fn: "_shape", args: [r, quiet ? 1 : 0, withRecs] }])[0], JSON.parse(JSON.stringify({ menu, acts })), "menu " + JSON.stringify(r).slice(0, 40) + quiet + !!withRecs);
    for (const tag of ["qobuz", "tidal", "bandcamp"]) {
      const m = JSON.parse(JSON.stringify(menu));
      assert.deepEqual(perl([{ module: "AppAlbums", fn: "withService", args: [m, tag] }])[0], AA.withService(JSON.parse(JSON.stringify(menu)), tag), "service " + tag);
    }
  }
  const ACTS = [A.buildAction(base, items[0], "go"), A.buildAction(base, items[2], "go"), { cmd: ["x", "playlist", "play"], params: { a: 1 }, nextWindow: null }, { cmd: ["x", "items"], params: { menu: "x" }, nextWindow: null }];
  const tail = (/** @type {any} */ act, /** @type {any[]} */ w) => { const n = act.cmd.length + (A.isBrowse(act) ? 2 : 0); return [...w.slice(0, n), ...w.slice(n).sort()]; };
  for (const act of ACTS) for (const [s, c] of [[0, 100], [-5, 0], [3.7, 9000], ["12", "x"], [null, undefined]]) {
    assert.deepEqual(perl([{ module: "Apps", fn: "_words", args: [act, s, c] }])[0], tail(act, A.commandWords(act, s, c)), "words");
  }
  assert.deepEqual(perl([{ module: "Apps", fn: "withTerm", args: [ACTS[1], "Björk & co"] }])[0], A.withTerm(ACTS[1], "Björk & co"), "term");
  const CMDS = [["qobuz", "items"], ["qobuz_x", "items"], ["tidal_browse", "playlist"], ["trackinfo", "items"], ["trackinfo", "rm"], ["favorites", "delete"], ["rescan"], "x", ["qobuzz", "items"]];
  assert.deepEqual(perl(CMDS.map((c) => ({ module: "Apps", fn: "_allowed", args: [c, ["qobuz", "tidal"]] }))), CMDS.map((c) => (A.allowedCommand(c, new Set(["qobuz", "tidal"])) ? 1 : 0)), "allowed");
  const NAMES = ["In Rainbows\nRadiohead (2007)", "Kid A [E]\nRadiohead", "One line", "A\n", "X (1999) (2000)\nY  (2001) ", "A\nB (99)"];
  assert.deepEqual(perl(NAMES.map((t) => ({ module: "AppAlbums", fn: "serviceNames", args: [t] }))), NAMES.map(AA.serviceNames), "names");
  const IMGS = [{ icon: "/imageproxy/bad%zz/image.jpg" }, { icon: "/imageproxy/%E2%82%AC/image.jpg" }, { icon: " /plugins/X/i.png " }, { image: "0" }, { icon: "", image: "abcdef12" }];
  assert.deepEqual(perl(IMGS.map((i) => ({ module: "Apps", fn: "rowImage", args: [i] }))), IMGS.map(A.rowImage), "images");
});

test("the MPP's per-plugin hooks are the same: Listen Later's folders, Listening History's layouts, Pitchfork's reviews, ListenBrainz's releases", () => {
  const { mppHooks } = require("./mpphooks");
  const MBID = "0f4a2b6c-1d2e-4f30-8a1b-2c3d4e5f6071";
  const recs = [{ id: "1", offset: 0, title: "Mezzanine", subtitle: "Massive Attack" }, { id: "2", offset: 1, title: "Both Sides of the Sky", subtitle: "Jimi Hendrix" },
    { id: "3", offset: 2, title: "Live (1971)", subtitle: "X" }, { id: "4", offset: 3, title: "In Rainbows", subtitle: "Radiohead", extid: "qobuz:album:0060253" },
    { id: "5", offset: 4, title: "Promises", subtitle: "Floating Points", mbid: MBID }, { id: "6", offset: 5, title: "Raising Hell", subtitle: "Run - DMC", extid: "wimp:album:9" },
    { id: "7", offset: 6, title: "Debut EP", subtitle: "Someone New" }, { id: "8", offset: 7, title: "Orphan", subtitle: "Lone" },
    { id: "9", offset: 8, title: "Mezzanine (Deluxe)", subtitle: "Massive Attack" }, { id: "10", offset: 9, title: "Mezzanine (Deluxe)", subtitle: "Someone Else" }];
  const index = search.makeIndex(); search.loadRecords(index, recs);
  const hooks = mppHooks({ records: () => index.records, findRecordByName: (t, a) => require("./browse").findRecordByName(index, t, a) });
  const LL = "plugins/ListenLater/html/images/", LH = "plugins/ListeningHistory/html/images/", PF = "plugins/PitchforkReviews/html/images/", LB = "plugins/ListenBrainzFreshReleases/html/images/";
  const go = (tag, id, extra) => ({ go: Object.assign({ cmd: [tag, "items"], params: { item_id: id } }, extra || {}) });
  const LLTOP = { count: 7, item_loop: [{ text: "Plugin Settings", type: "link", weblink: "/plugins/ListenLater/settings.html", image: LL + "cog.png" },
    { text: "Listen Later (2)", type: "text" }, { text: "Jimi Hendrix – Both Sides of the Sky (2018)", type: "playlist", params: { item_id: "1.1" }, image: LL + "later.png" },
    { text: "Somebody – Only On Qobuz (2024)", type: "playlist", params: { item_id: "1.2" }, extid: "qobuz:album:0060253" },
    { text: "Not a header (3)", type: "text", actions: { go: { cmd: ["listenlater", "items"], params: { item_id: "9" } } } }, { text: "Wish List (1)", type: "header" },
    { text: " \u2013 Orphan (2000)", type: "playlist" }, { text: "X – Live (1971)", type: "playlist", params: { item_id: "2.1" } }, { text: "Played (0)", type: "text" }], window: { text: "Listen Later" } };
  const LHREL = { item_loop: [{ type: "link", text: "Mezzanine\nMassive Attack", image: "/music/12/cover" }, { type: "link", text: "Untitled\nSomeone", image: LH + "x.png" },
    { type: "link", text: "Raising Hell (Remaster)\nRun - DMC", extid: "tidal:album:9" }, { type: "link", text: "Fourth\nOne", image: LH + "y.png" }, { type: "text", text: "a divider" }] };
  const LHENT = { item_loop: [{ type: "link", text: "Sorted by date (tap to change)", image: LH + "sort.png" }, { type: "playlist", text: "Mezzanine\nMassive Attack", image: LH + "ListeningHistoryIcon.png" },
    { type: "audio", text: "Teardrop\nMassive Attack", image: LH + "ListeningHistoryIcon_svg.png" }] };
  const LHREL80 = { item_loop: [1, 2, 3, 4].map((n) => ({ type: "link", text: "Album " + n + "\nArtist" })).concat([{ type: "link", text: "A folder" }]) };
  const LHAUDIO = { item_loop: [{ type: "audio", text: "Teardrop\nMassive Attack", image: LH + "ListeningHistoryIcon.png" }, { type: "link", text: "Two\nLines" }] };
  const LHFOLD = { item_loop: [{ type: "link", text: "Albums (12)" }, { type: "link", text: "EPs (3)" }] };
  const SECRET = "SECRETPROSE";
  const PFFEED = { count: 7, item_loop: [{ text: "Options", type: "text" }, { text: "Refresh", type: "link", image: PF + "r.png", actions: go("pitchforkreviews", "0.1", { nextWindow: "refresh" }) },
    { text: "Electronic", type: "text", image: PF + "PitchforkReviewsIcon_svg.png" }, { text: "Just words", style: "itemNoAction" },
    { text: "Massive Attack - Mezzanine\nScore 9.0/10 · 20 Apr 1998 · Electronic - " + SECRET + " 9.9/10", type: "playlist", extid: "qobuz:album:111",
      presetParams: { favorites_url: "qobuz://album:111?cover=x&a=Massive+Attack&al=Mezzanine%20(Deluxe)&y=1998" }, name: "x", line1: "y" },
    { text: "Floating Points - Promises\nScore 8.6/10 · 26 Mar 2021 - " + SECRET, type: "link" },
    { text: "Run - DMC - Raising Hell\nScore 10.0/10 - " + SECRET, type: "playlist", presetParams: { favorites_url: "tidal://album:9?a=Run+-+DMC&al=Raising%20Hell" } },
    { text: "12. Somebody - Ranked\nPunteggio 7.5/10", type: "link" }, { text: "Somebody - Cyrillic\n\u041e\u0446\u0435\u043d\u043a\u0430 6.1/10", type: "link" }, { text: "Folder", type: "link" }, { text: "Bad - Escape\nScore 5.0/10", type: "link", favorites_url: "x?a=%E0%A4&al=%zz" }] };
  const LBTOP = { count: 11, item_loop: [{ text: "Created for You", type: "text", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" },
    { text: "1 – 14 December 2026\n12 releases", type: "link", image: LB + "menu-new-releases.png", actions: go("listenbrainzfreshreleases", "1") },
    { text: "24 November", type: "link", image: LB + "menu-playlists.png", actions: go("listenbrainzfreshreleases", "2") },
    { text: "All Releases", type: "text", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" }, { text: "W/C 7 December", type: "link", image: LB + "menu-all-releases.png", actions: go("listenbrainzfreshreleases", "4") },
    { text: "A playlist tile", type: "playlist", image: LB + "menu-playlists.png" },
    { text: "Settings", type: "header", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" }, { text: "Plugin Settings", type: "link", weblink: "/x", image: LB + "cog.png" }] };
  const LBFORYOU = { count: 8, item_loop: [{ text: "Options", type: "text" }, { text: "Sorted (tap to change)", type: "link", image: LB + "sort.png" },
    { text: "W/C 1 December 2026", type: "text", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" },
    { text: "Floating Points – Promises (2021)\nAlbum · Electronic (ambient, jazz)  ★★★", type: "link", image: "https://coverartarchive.org/release/" + MBID + "/front-250.jpg" },
    { text: "Massive Attack – Mezzanine (1998)\nAlbum / Remaster · Electronic", type: "link", image: "https://coverartarchive.org/release/0000/front-250.jpg" },
    { text: "Someone New – Debut EP\nEP · Rock", type: "link", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" },
    { text: "Someone \u2013 Starred EP\nEP  \u2605\u2605", type: "link" }, { text: "Floating Points \u2013 Promises (Deluxe) (2021)\nAlbum", type: "link", image: "https://coverartarchive.org/release/" + MBID.toUpperCase() + "/front.jpg" }, { text: "Show more (14)", type: "link", image: LB + "more.png" }] };
  const LBDETAIL = { count: 3, item_loop: [{ text: "Album: Debut EP", type: "text" }, { text: "Date", type: "text" }, { text: "Debut EP\nSomeone New", type: "playlist" }] };
  const top = (tag) => ({ cmd: [tag, "items"], params: { menu: tag }, nextWindow: null });
  const inner = (tag, id) => ({ cmd: [tag, "items"], params: { item_id: id }, nextWindow: null });
  const folder = (tag, n) => ({ cmd: [tag, "items"], params: { menu: tag, mpp_section: n }, nextWindow: null });
  const CASES = [["listenlater", top("listenlater"), LLTOP], ["listenlater", folder("listenlater", 0), LLTOP], ["listenlater", folder("listenlater", 1), LLTOP],
    ["listenlater", folder("listenlater", "9"), LLTOP], ["listenlater", inner("listenlater", "1.1"), LLTOP], ["listenlater", top("listenlater"), { item_loop: [{ text: "Nothing", type: "link" }] }],
    ["listeninghistory", top("listeninghistory"), LHREL], ["listeninghistory", inner("listeninghistory", "1"), LHREL], ["listeninghistory", inner("listeninghistory", "2"), LHENT],
    ["listeninghistory", inner("listeninghistory", "3"), LHFOLD], ["listeninghistory", inner("listeninghistory", "4"), LHREL80], ["listeninghistory", inner("listeninghistory", "5"), LHAUDIO], ["pitchforkreviews", inner("pitchforkreviews", "0"), PFFEED], ["pitchforkreviews", top("pitchforkreviews"), { item_loop: PFFEED.item_loop.slice(0, 5) }],
    ["listenbrainzfreshreleases", top("listenbrainzfreshreleases"), LBTOP], ["listenbrainzfreshreleases", folder("listenbrainzfreshreleases", 0), LBTOP],
    ["listenbrainzfreshreleases", folder("listenbrainzfreshreleases", 2), LBTOP], ["listenbrainzfreshreleases", folder("listenbrainzfreshreleases", 1), LBTOP], ["listenbrainzfreshreleases", inner("listenbrainzfreshreleases", "1"), LBFORYOU],
    ["listenbrainzfreshreleases", inner("listenbrainzfreshreleases", "1.6"), LBDETAIL], ["listenbrainzfreshreleases", { cmd: ["listenbrainzfreshreleases", "items"], params: { lbf_x: 1 } }, LBDETAIL],
    ["qobuz", top("qobuz"), LLTOP], ["listenlater", { ...top("listenlater"), menu: true }, LLTOP]];
  for (const [tag, act, r] of CASES) for (const [start, count] of [[0, 100], [1, 2]]) {
    const h = hooks.reshape(tag, act, start, count);
    const js = h ? JSON.parse(JSON.stringify({ send: h.send, start: h.start, count: h.count, after: h.after(JSON.parse(JSON.stringify(r))) })) : null;
    assert.deepEqual(perl([{ module: "MppHooks", fn: "_reshape", args: [tag, act, start, count, r] }])[0], js, "reshape " + tag + " " + JSON.stringify(act.params) + start);
  }
  for (const [tag, items] of [["listenlater", LLTOP.item_loop], ["listeninghistory", LHREL.item_loop.concat(LHENT.item_loop)], ["pitchforkreviews", PFFEED.item_loop],
    ["listenbrainzfreshreleases", LBFORYOU.item_loop.concat(LBDETAIL.item_loop)], ["qobuz", [{ type: "playlist", text: "Debut EP\nSomeone New" }, { type: "playlist", presetParams: { favorites_url: "qobuz://album:0060253" } }]]]) {
    assert.deepEqual(perl([{ module: "MppHooks", fn: "_albumFor", args: [index.records, tag, items] }])[0], items.map((it) => { const r = hooks.albumFor(tag, it); return r ? r.offset : null; }), "album " + tag);
  }
});

test("Listen Later's add words are the same: a library album by its id, a streaming album by its id or its names", () => {
  const LL = require("./listenlater");
  const RECS = [{ id: 12, title: "Kid A", subtitle: "Radiohead", artist: "Radiohead", year: 2000 }, { id: "7", partIds: ["9", "10"], origTitle: " Mezzanine ", origArtist: "Massive Attack", title: "Two In One" },
    { id: "x1", title: "Bad id" }, { id: null, partIds: [] }, { id: "3", title: "", artist: "", year: 0 }, { id: 0, title: "Zero", year: "1999" }];
  for (const list of ["later", "wishlist"]) assert.deepEqual(perl(RECS.map((r) => ({ module: "MppLater", fn: "addWords", args: [r, list] }))), RECS.map((r) => LL.addWords(r, list)), "library " + list);
  const SVC = [{ source: "qobuz", albumid: "0060253", artist: "Radiohead", album: "In Rainbows", year: 2007 }, { source: "tidal", albumid: "a b", artist: " X ", album: "Y" },
    { source: "Spotify", artist: "A", album: "B" }, { source: "deezer", artist: "", album: "B" }, { source: "spotify", albumid: 77, artist: "A", album: "B", year: "" }];
  for (const list of ["later", "wishlist", "other", null]) assert.deepEqual(perl(SVC.map((o) => ({ module: "MppLater", fn: "serviceWords", args: [o, list] }))), SVC.map((o) => LL.serviceWords(o, /** @type {any} */ (list))), "service " + list);
});
