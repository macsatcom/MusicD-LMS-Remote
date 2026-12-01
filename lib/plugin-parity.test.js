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
  "Album (Àdeluxe)", "Album (deluxeé)", "Album (Grandéedition)", "Album – éRemastered"];   // an accented letter against an edition word: a boundary to JavaScript's \b, a letter to Perl's unless /a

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
