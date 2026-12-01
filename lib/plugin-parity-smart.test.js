"use strict";
// SMART PICKS IN THE PLUGIN AND THE SERVER CHOOSE ALIKE (bug-list item 70, Step 5): the port of Smart Picks into the
// Mallard plugin's Perl (SmartAlgo.pm, SmartStore.pm, …), run over one table with the server's JavaScript
// (lms-plugin/test/parity.pl runs the Perl). Change one, change both.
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

test("Smart Picks choose the same: candidates folded, ranked (every Adventure), dealt by seed, excluded, the stretch field, the reasons", () => {
  const A = require("./smartpickalgo");
  const row = (mbid, name, seed, score) => ({ mbid, name, seed, score, comment: mbid === "m1" ? "UK band" : undefined });
  const ROWS = [row("m1", "Mogwai", "s1", 0.9), row("m2", "Talk Talk", "s1", 0.8), row("m1", "Mogwai", "s2", 0.95), row("m3", "Slint", "s2", 0.7), row("m1", "Mogwai", "s1", 0.1),
    row("m4", "Tortoise", "s3", 0.7), row("m5", "Labradford", "s3", 0.6), row("m6", "The Mogwai", "s4", 0.5), row("m7", "Low", "s1", 0.85), row("m8", "Codeine", null, 0.99),
    { mbid: "m9", name: "" }, null, { name: "No Id" }, row("m10", "!!!", "s2", 0.3), row("m11", "P!nk", "s5", 0.2), row("m12", "Bark Psychosis", "s9", 0.7), row("m13", "Slowdive", "s2", 0.7),
    { mbid: "m14", name: "No Score", seed: "s4" }];
  const NAMES = { s1: "Stars of the Lid", s2: "Bark Psychosis", s3: "Gastr del Sol", s5: "" };
  const js = A.collectSmartCandidates(ROWS, new Map(Object.entries(NAMES)), search.artistKey);
  const [pl] = perl([{ module: "SmartAlgo", fn: "collectSmartCandidates", args: [ROWS, NAMES] }]);
  assert.deepEqual(pl, JSON.parse(JSON.stringify(js)), "collected");
  for (const adv of [0, 1, 2, 3, 4, undefined]) {
    const r = A.rankSmartCandidates(js, adv);
    assert.deepEqual(perl([{ module: "SmartAlgo", fn: "rankSmartCandidates", args: [js, adv] }])[0], JSON.parse(JSON.stringify(r)), "ranked " + adv);
    assert.deepEqual(perl([{ module: "SmartAlgo", fn: "diversifySmartCandidates", args: [r] }])[0], JSON.parse(JSON.stringify(A.diversifySmartCandidates(r))), "dealt " + adv);
  }
  const NEAR = ["mogwai", search.artistKey("Tortoise")];
  const st = A.collectStretchCandidates(ROWS, new Map(Object.entries(NAMES)), new Set(NEAR), search.artistKey);
  assert.deepEqual(perl([{ module: "SmartAlgo", fn: "collectStretchCandidates", args: [ROWS, NAMES, Object.fromEntries(NEAR.map((k) => [k, 1]))] }])[0], JSON.parse(JSON.stringify(st)), "stretch field");
  assert.deepEqual(perl([{ module: "SmartAlgo", fn: "rankStretchCandidates", args: [st] }])[0], JSON.parse(JSON.stringify(A.rankStretchCandidates(st))), "stretch ranked");
  const SETS = { library: ["owned"], hubs: ["famous"], blocked: ["nope"], seen: ["lastweek"] };
  const toSets = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new Set(v)]));
  const toHash = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Object.fromEntries(v.map((x) => [x, 1]))]));
  const CANONS = ["owned", "famous", "nope", "lastweek", "fresh", "", null];
  assert.deepEqual(perl(CANONS.map((c) => ({ module: "SmartAlgo", fn: "smartPickExcluded", args: [c, toHash(SETS)] }))), CANONS.map((c) => (A.smartPickExcluded(c, toSets(SETS)) ? 1 : 0)), "excluded");
  const RECS = [{ kind: "adjacent", seedNames: [] }, { kind: "adjacent", seedNames: ["A"] }, { kind: "adjacent", seedNames: ["", "A", "B", "C"] }, { kind: "stretch", genre: "jazz", viaNames: ["X"] },
    { kind: "stretch", viaNames: ["", "Y"] }, { kind: "stretch" }, {}];
  assert.deepEqual(perl(RECS.map((r) => ({ module: "SmartAlgo", fn: "smartPickReason", args: [r] }))), RECS.map((r) => A.smartPickReason(r)), "reasons");
});

test("the Smart Picks store keeps the same: picks cleaned, written whole, seen, blocked, pruned, attempts; the badge", () => {
  const fs = require("fs"), os = require("os"), path = require("path");
  const { makeSmartPicks, pickSource } = require("./smartpicks");
  const DAY = 86400000, T0 = Date.UTC(2026, 11, 1);
  const pick = (artist, kind, extra) => ({ kind, artist, canon: search.artistKey(artist), album: artist + " LP", mbid: "mb-" + artist, ...extra });
  const START = { picks: { "2026-11-20": [pick("Old", "adjacent")], "2026-11-30": [pick("Yesterday", "adjacent"), null, { kind: "bogus", artist: "x", canon: "x" }] },
    seen: { ancient: T0 - 200 * DAY, recent: T0 - 5 * DAY, text: "123" }, blocks: { blocked: { name: "Blocked", ts: 5 } }, attempts: { "2026-11-29": { at: 1 } } };
  const OPS = [["at", T0], ["readDay", "2026-11-30"], ["seenSet"],
    ["writeDay", "2026-12-01", [pick("Mogwai", "adjacent", { rank: "9", ts: 77, seeds: ["A", "", "B", 5, "C", "D"], service: "tidal", url: "tidal://album:1", image_key: "url-x" }),
      pick("  Slint  ", "adjacent", { service: "Not OK", reason: 5 }), null, pick("Low", "stretch", { genre: "slowcore", image: "", album: null }), { kind: "adjacent", artist: " ", canon: "x" }, pick("Tortoise", "adjacent", { rank: "x" })]],
    ["readDay", "2026-12-01"], ["seenSet"], ["at", T0 + DAY], ["markAttempt", "2026-12-02", { picks: 0, reason: "no service", at: 5 }], ["attempted", "2026-12-02"], ["attempted", "2026-12-03"],
    ["block", " slint ", "  Slint  "], ["block", "  ", "x"], ["block", "noname", ""], ["blockedSet"], ["unblock", "slint"], ["unblock", "never"], ["deleteByCanon", "mogwai"], ["readDay", "2026-12-01"],
    ["deleteDay", "2026-12-02"], ["at", T0 + 3 * DAY], ["markAttempt", "2026-12-04", {}], ["markAttempt", "2026-12-05", { picks: 3 }],
    ...["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"].map((d) => ["writeDay", d, [pick("A" + d.slice(-2), "adjacent")]]), ["seenSet"]];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "smartstore-parity-"));
  fs.writeFileSync(path.join(dir, "smart-picks.json"), JSON.stringify(START));
  const realNow = Date.now;
  let now = 0;
  Date.now = () => now;
  const js = [];
  try {
    const S = makeSmartPicks({ dataDir: dir });
    const keep = (o) => ({ picks: o.picks, seen: o.seen, blocks: o.blocks, attempts: o.attempts });
    for (const [fn, ...a] of OPS) {
      const r = fn === "at" ? ((now = a[0]), undefined) : fn === "seenSet" || fn === "blockedSet" ? [...S[fn]()].sort() : S[fn](...a);
      js.push([r === undefined ? null : r, keep(S._internal.load())]);
    }
  } finally { Date.now = realNow; fs.rmSync(dir, { recursive: true, force: true }); }
  const [pl] = perl([{ module: "SmartStore", fn: "_run", args: [START, OPS] }]);
  // the first answers are read before any write: the server's file is still as it was, the plugin's already loaded
  assert.deepEqual(pl.map(([r]) => r), JSON.parse(JSON.stringify(js.map(([r]) => r))), "answers");
  const writes = new Set(["writeDay", "deleteDay", "deleteByCanon", "block", "unblock", "markAttempt"]);
  OPS.forEach(([fn], i) => { if (writes.has(fn)) assert.deepEqual(pl[i][1], JSON.parse(JSON.stringify(js[i][1])), "the document after " + i + " " + fn); });
  const RECS = [[{ service: "tidal" }, null], [{}, null], [null, null], [{ service: "x" }, { source: "qobuz" }], [{}, { source: "tidal" }], [{}, { source: "local" }], [{}, {}]];
  assert.deepEqual(perl(RECS.map(([p, r]) => ({ module: "SmartStore", fn: "pickSource", args: [p, r] }))), RECS.map(([p, r]) => pickSource(p, r)), "badge");
});

test("Smart Picks' seeds are the same: the log read as album plays, every artist scored, the slots, the seeds under each Tune, Why", () => {
  const { createSeedInput, whyOfBuild } = require("./smartlisten");
  const { parseTune } = require("./smarttune");
  const DAY = 86400000, H = 3600000, NOW = Date.UTC(2026, 11, 1, 12);
  const R = (title, subtitle, genre, year) => ({ title, subtitle, genre, year });
  const RECORDS = [R("Kid A", "Radiohead", "Rock", 2000), R("Amnesiac", "Radiohead", "Rock", 2001), R("Hex", "Bark Psychosis", "Post-Rock", 1994), R("Spiderland", "Slint", "Post-Rock", 1991),
    R("Greatest Hits", "Queen", "Rock", 1981), R("Greatest Hits", "Bob Marley & The Wailers", "Reggae", 1984), R("A Love Supreme", "John Coltrane", "Jazz", 1965), R("Blue Train", "John Coltrane", "Jazz", 1957),
    R("Kind of Blue", "Miles Davis", "Jazz", 1959), R("Collab", "Miles Davis & John Coltrane", "Jazz", 1958), R("Untagged", "Nobody Known", null, null), R("Hits", "Famous Band", "Pop", 2010),
    R("Mezzanine", "Massive Attack", "Trip-Hop", 1998), R("Debut", "Björk", "", "1993"), null, { subtitle: "No Title" }, R("Pop Album", "Famous Band; Guest", "Pop", 2012),
    R("Saxophone Colossus", "Sonny Rollins", "Jazz", 1956), R("Moanin'", "Art Blakey", "Jazz", 1958), R("Sunday at the Village Vanguard", "Bill Evans", "Jazz", 1961), R("Brilliant Corners", "Thelonious Monk", "Jazz", 1957),
    R("Out to Lunch!", "Eric Dolphy", "Jazz", 1964), R("Speak No Evil", "Wayne Shorter", "Jazz", 1966)];
  const rows = [];
  const sit = (album, artist, start, n, gap) => { for (let i = 0; i < n; i++) rows.push({ ts: start + i * (gap || 4 * 60000), album, artist, track: "Track " + (i % 6) }); };
  sit("Kid A", "Radiohead", NOW - 2 * DAY, 6); sit("Kid A", "Radiohead", NOW - 200 * DAY, 5); sit("Hex", "Bark Psychosis", NOW - 10 * DAY, 4); sit("Hex", "Bark Psychosis", NOW - 3 * DAY, 2);
  sit("Spiderland", "Slint", NOW - 40 * DAY, 3, 2 * H); sit("Greatest Hits", "Queen", NOW - 5 * DAY, 5); sit("Greatest Hits", "Somebody Else", NOW - 6 * DAY, 5);
  sit("A Love Supreme", "John Coltrane", NOW - DAY, 4); sit("Kind of Blue", "Miles Davis", NOW - 400 * DAY, 8); sit("Collab", "Miles Davis & John Coltrane", NOW - 20 * DAY, 4);
  sit("Hits", "Famous Band", NOW - DAY, 10); sit("Not In Library", "John Coltrane", NOW - 7 * DAY, 3, 5 * H); sit("Not In Library", "Stranger", NOW - 7 * DAY, 2);
  sit("Mezzanine", "Massive Attack", NOW - 30 * DAY, 4, 70 * 60000); sit("Amnesiac", "Radiohead", NOW - 60 * DAY, 3);
  [["Saxophone Colossus", "Sonny Rollins", 3], ["Moanin'", "Art Blakey", 8], ["Sunday at the Village Vanguard", "Bill Evans", 12], ["Brilliant Corners", "Thelonious Monk", 15], ["Out to Lunch!", "Eric Dolphy", 22], ["Speak No Evil", "Wayne Shorter", 25]]
    .forEach(([al, ar, d]) => sit(al, ar, NOW - d * DAY, 5)); sit("Debut", "Björk", NOW - 9 * DAY, 4); sit("Kid A", "Radiohead", NOW - 2 * DAY + 3 * H, 1);
  rows.push({ ts: "x", album: "Kid A" }, { ts: NOW, album: "" }, null, { ts: NOW - 50 * DAY, album: "Amnesiac", artist: "Radiohead", track: "" }, { ts: NOW - 50 * DAY + 60000, album: "Amnesiac", artist: "Radiohead" });
  const HUBS = ["radiohead", search.artistKey("Famous Band")];
  const input = createSeedInput({ records: () => RECORDS, rows: () => rows, split: search.splitArtistNames, canon: search.artistKey, now: () => NOW });
  // Maps as [key, value] pairs, numbers to 12 significant digits (V8's pow and libm's may part in the last place)
  const plain = (v) => v instanceof Map ? [...v].map(([k, x]) => [k, plain(x)]) : v instanceof Set ? [...v] : Array.isArray(v) ? v.map(plain)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : typeof v === "number" && !Number.isInteger(v) ? Number(v.toPrecision(12)) : v;
  assert.deepEqual(plain(perl([{ module: "SmartListen", fn: "_input", args: [RECORDS, rows] }])[0]), plain(input.input()), "the log read");
  const { scoreArtists } = require("./smartseeds");
  for (const half of [undefined, 14, 365]) {
    const i = input.input();
    const js = [...scoreArtists({ ...i, hubs: new Set(HUBS), now: NOW, halfLifeDays: half })];
    assert.deepEqual(plain(perl([{ module: "SmartListen", fn: "_scored", args: [RECORDS, rows, HUBS, NOW, half] }])[0]), plain(js), "scored, half-life " + half);
  }
  const TUNES = [{}, { window: 0 }, { window: 4, adventure: 1 }, { genres: { Jazz: "never", Rock: "more" } }, { decades: { "1990s": "less", "2000s": "never" } }, { genres: { "Post-Rock": "less" }, decades: { unknown: "more" } },
    { more: ["Slint", "Massive Attack", "Nobody In Library"], never: ["John Coltrane"] }, { never: ["Radiohead", "Bark Psychosis", "Queen"] },
    { decades: { "1950s": "more", "1960s": "less" } }, { decades: { "1960s": "more" }, genres: { Rock: "never" } }];
  // a Tune parseTune would refuse (an artist both More and Never) still never seeds that artist
  const BOTH = { window: 2, adventure: 4, genres: {}, decades: {}, more: [{ canon: "slint", name: "Slint" }, { canon: "queen", name: "Queen" }], never: [{ canon: "slint", name: "Slint" }] };
  for (const raw of [...TUNES, BOTH]) for (const cap of [24, 3, 6]) {
    const t = raw === BOTH ? BOTH : parseTune(raw, search.artistKey);
    const chosen = input.seeds(new Set(HUBS), t, cap);
    const realNow = Date.now; Date.now = () => 5;
    let why; try { why = whyOfBuild("2026-12-01", chosen, ["Nobody"], t, [{ artist: "X", seeds: ["a", "b", "c", "d", "e"] }]); } finally { Date.now = realNow; }
    const pl = perl([{ module: "SmartListen", fn: "_seeds", args: [RECORDS, rows, HUBS, NOW, raw, cap] }])[0];
    assert.deepEqual(plain(pl), plain({ seeds: chosen.seeds, left: chosen.left, slots: chosen.slots, why }), "seeds under " + JSON.stringify(raw) + " cap " + cap);
  }
  assert.deepEqual(plain(perl([{ module: "SmartListen", fn: "_listened", args: [RECORDS, rows, HUBS, NOW] }])[0]), plain(input.listened(new Set(HUBS))), "the Tune sheet's genres and decades");
});

test("Tune is read the same: what a saved Tune may hold and the words when it may not, an artist moved, how it reads", () => {
  const T = require("./smarttune");
  const TUNES = [null, {}, { window: 0, adventure: "3" }, { window: 4.5 }, { window: "x" }, { window: null, adventure: true }, { adventure: [2] }, { adventure: 5 }, "tune", [1],
    { genres: { Rock: "more", Jazz: "as", Pop: "never", "": "less" } }, { genres: { zeta: "bogus", alpha: "never" } }, { genres: { Rock: "more", Ambient: "less" }, decades: { "1990s": "never", unknown: "more", "2020s": "as" } },
    { decades: { "199s": "less" } }, { decades: [] }, { genres: "Rock" }, { genres: Object.fromEntries(Array.from({ length: 61 }, (_, i) => ["g" + i, "less"])) },
    { more: ["Slint", { name: "  Bark Psychosis  " }, "slint", "The Slint"], never: [{ name: "Low" }] }, { more: ["Slint"], never: ["SLINT"] }, { more: "Slint" }, { more: [5] }, { more: ["!!!", ""] },
    { never: Array.from({ length: 101 }, (_, i) => "A" + i) }, { window: 1, adventure: 0, genres: { Jazz: "less" }, more: ["Miles Davis"], never: ["Kenny G"] }];
  const js = (raw) => { try { return T.parseTune(raw, search.artistKey); } catch (e) { return { error: /** @type {Error} */ (e).message }; } };
  assert.deepEqual(perl(TUNES.map((raw) => ({ module: "SmartTune", fn: "_try", args: ["parse", raw] }))), TUNES.map(js), "parsed");
  const base = T.parseTune({ more: ["Slint"], never: ["Low"], genres: { Jazz: "less" } }, search.artistKey);
  const MOVES = [["Low", "more"], ["Slint", "never"], ["Slint", "none"], ["New One", "more"], ["", "more"], ["!!!", "never"], ["Mogwai", "sideways"], [null, "none"]];
  const jm = ([n, as]) => { try { return T.withArtist(base, n, as, search.artistKey); } catch (e) { return { error: /** @type {Error} */ (e).message }; } };
  assert.deepEqual(perl(MOVES.map(([n, as]) => ({ module: "SmartTune", fn: "_try", args: ["withArtist", base, n, as] }))), MOVES.map(jm), "moved");
  const OK = TUNES.map(js).filter((t) => !t.error);
  assert.deepEqual(perl(OK.map((t) => ({ module: "SmartTune", fn: "describe", args: [t] }))), OK.map((t) => T.describeTune(t)), "described");
});

test("what Smart Picks reads from the web is read the same: ListenBrainz's similar artists and chart, the MusicBrainz artist that IS a name", () => {
  const D = require("./discovery"), { artistHit } = D;
  const SIM = [[{ artist_mbid: "m1", name: "Mogwai", comment: "Scottish", type: "Group", score: 0.91, reference_mbid: "s1" }, { artist_mbid: "m2", name: "Slint", score: "0.5", reference_mbid: 7 },
    { artist_mbid: "", name: "No Id" }, { artist_mbid: "m3", name: "" }, null, { artist_mbid: 42, name: 5, score: "x", comment: 0 }, { artist_mbid: "m4", name: "Low", score: null, type: "" }, { artist_mbid: "m5", name: "Hex Score", score: "0x10" }, { artist_mbid: "m6", name: "True Score", score: true }], {}, null, "rows"];
  assert.deepEqual(perl(SIM.map((j) => ({ module: "SmartFetch", fn: "similarRowsOf", args: [j] }))), SIM.map((j) => D.similarRowsOf(j)), "similar");
  const TOP = [{ payload: { artists: [{ artist_name: "Radiohead", artist_mbid: "a1", listen_count: 123456 }, { artist_name: "", listen_count: 1 }, { artist_name: "Björk", listen_count: "77" }, null, { artist_name: "X", listen_count: -1 }] } },
    { payload: {} }, {}, null, { payload: { artists: "no" } }];
  assert.deepEqual(perl(TOP.map((j) => ({ module: "SmartFetch", fn: "topRowsOf", args: [j] }))), TOP.map((j) => D.topRowsOf(j)), "chart");
  const ROWS = [{ id: "p1", name: "Pink Floyd" }, { id: "pk", name: "P!nk" }, { id: "the", name: "The The" }, { id: "jp", name: "  坂本龍一 " }, { id: "x", name: "Mogwai (band)" }, null];
  const NAMES = ["Pink", "pink floyd", "The The", "坂本龍一", "Mogwai", "Nobody", "", "  P!NK  "];
  assert.deepEqual(perl(NAMES.map((n) => ({ module: "SmartFetch", fn: "artistHit", args: [ROWS, n] }))), NAMES.map((n) => artistHit(ROWS, n, search.artistKey) || null), "artist hit");
  assert.deepEqual(perl([{ module: "SmartFetch", fn: "artistHit", args: [[{ id: "a", name: "ア" }, { id: "b", name: "イ" }], "ウ"] }]), [artistHit([{ id: "a", name: "ア" }, { id: "b", name: "イ" }], "ウ", search.artistKey)], "a name that folds to nothing");
});

test("Smart Picks' cache keeps the same: lifetimes by namespace, a miss kept, the similar-artists cap (ties by key), pruning", () => {
  const fs = require("fs"), os = require("os"), path = require("path");
  const { makeSmartCache } = require("./smartcache");
  const DAY = 86400000, T0 = Date.UTC(2026, 11, 1);
  const START = {};
  for (let i = 0; i < 398; i++) START["sim:old" + String(i).padStart(3, "0")] = { ts: T0 - (i % 5) * 1000, body: [] };
  START["alb:gone"] = { ts: T0 - 8 * DAY, body: { album: "x" } }; START["weird"] = { ts: "soon", body: 1 }; START["hubs"] = { ts: T0 - 13 * DAY, body: [{ name: "A" }] };
  const OPS = [["at", T0], ["get", "hubs"], ["get", "alb:gone"], ["get", "weird"], ["get", "nothing"], ["set", "alb:miss", null], ["get", "alb:miss"],
    ["set", "sim:new1", [{ mbid: "m" }]], ["set", "sim:new2", []], ["set", "sim:new3", []], ["set", "sim:new4", []], ["get", "sim:old004"],
    ["at", T0 + 2 * DAY], ["get", "hubs"], ["get", "built"], ["set", "built", 1], ["at", T0 + 2 * DAY + 2], ["get", "built"], ["prune"],
    ["at", T0 + 3 * DAY + 5], ["get", "built"], ["set", "why", { day: "x" }], ["at", T0 + 35 * DAY], ["get", "why"], ["get", "sim:new1"], ["prune"]];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "smartcache-parity-")); fs.mkdirSync(path.join(dir, "cache"));
  fs.writeFileSync(path.join(dir, "cache", "smart-cache.json"), JSON.stringify(START));
  const realNow = Date.now; let now = 0; Date.now = () => now;
  const js = [];
  try {
    const C = makeSmartCache({ dataDir: dir });
    C.get("__load");   // read the file in before the first flush (a flush before a read writes an empty cache)
    for (const [fn, ...a] of OPS) {
      let r = null;
      if (fn === "at") now = a[0];
      else if (fn === "get") { const v = C.get(a[0]); r = v === undefined ? { hit: false } : { hit: true, body: v }; }
      else if (fn === "set") r = C.set(a[0], a[1]);
      else if (fn === "prune") r = C.prune();
      C._internal.flush();
      js.push([r, Object.keys(JSON.parse(fs.readFileSync(C._internal.FILE, "utf8"))).sort()]);
    }
  } finally { Date.now = realNow; fs.rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(perl([{ module: "SmartCache", fn: "_run", args: [START, OPS] }])[0], js);
});

test("a Smart Pick is found the same: which row is the pick on Qobuz, on an app, by id; TIDAL's library word; a card read", () => {
  const S = require("./smartsources");
  const { bareTitle } = require("./qobuzlibrary");
  const k = { artistKey: search.artistKey, rowArtist: (s) => String(s || "").replace(/\s*\(\d{4}\)\s*$/, "").trim(), bare: (t) => search.normalize(bareTitle(t)) };
  const Q = [{ title: "Hex", artist: "Bark Psychosis (1994)" }, { title: "", artist: "Mogwai (1997)" }, { title: "Young Team (Remastered)", artist: "Mogwai (1997)" }, null,
    { title: "Young Team", artist: "Mogwai (1997)" }, { title: "* Spiderland [E] (Hi-Res)", artist: "Slint (1991)" }, { title: "Codename: Dustsucker", artist: "Bark Psychosis" }];
  const P = (fn, ...a) => ({ module: "SmartSources", fn: "_match", args: [fn, ...a] });
  const NAMES = ["Mogwai", "bark psychosis", "Slint", "Nobody", "", "MOGWAI"];
  assert.deepEqual(perl(NAMES.map((n) => P("qobuzResolve", Q, n))), NAMES.map((n) => S.match.qobuzResolve(Q, n, k) || null), "Qobuz resolve");
  const FIND = [["Mogwai", "Young Team"], ["Slint", "Spiderland"], ["Bark Psychosis", "Codename Dustsucker"], ["Mogwai", "Young Team (Remastered)"], ["Mogwai", "Come On Die Young"], ["Low", "Hex"]];
  assert.deepEqual(perl(FIND.map(([a, al]) => P("qobuzFind", Q, a, al))), FIND.map(([a, al]) => S.match.qobuzFind(Q, a, al, k) || null), "Qobuz find");
  const A = [{ title: "Hex", subtitle: "Bark Psychosis (1994)", play: "t1" }, { title: "", subtitle: "Mogwai" }, { title: "Mr. Beast", subtitle: "Mogwai  (2006) " }, { subtitle: "Slint" },
    { title: "Tweez", subtitle: "Slint" }, { title: "Spiderland [E]", subtitle: "Slint" }];
  assert.deepEqual(perl(NAMES.map((n) => P("appResolve", A, n))), NAMES.map((n) => S.match.appResolve(A, n, k) || null), "app resolve");
  const AF = [["Mogwai", "Mr. Beast"], ["Slint", "Spiderland"], ["Slint", "Tweez"], ["Bark Psychosis", "hex"], ["Slint", ""], ["Mogwai", "Hex"]];
  assert.deepEqual(perl(AF.map(([a, al]) => P("appFind", A, a, al))), AF.map(([a, al]) => S.match.appFind(A, a, al, k) || null), "app find");
  const F = [{ id: 1, title: "Young Team", artist: "Mogwai" }, { id: "2", title: "Young Team", version: "Deluxe", artist: "Mogwai" }, { id: 3, title: "Hex", artist: null }, { id: 4, title: "Tweez", artist: "Slint", version: "" }];
  const BI = [["Mogwai", "Young Team"], ["Mogwai", "Young Team (Deluxe)"], ["Mogwai", "Young Team (Live)"], ["", "Hex"], ["Slint", "Tweez ()"], ["Slint", "Tweez"]];
  assert.deepEqual(perl(BI.map(([a, al]) => P("byId", F, a, al))), BI.map(([a, al]) => S.match.byId(F, a, al, k) || null), "by id");
  const go = (cmd) => ({ actions: { go: { cmd } } });
  const T = [{ item_loop: [go(["tidal_info", "x"]), go(["tidal_action", "remove"])] }, { item_loop: [go(["tidal_action", "add"])] }, { item_loop: [go(["tidal_action", "other"])] }, { item_loop: [{ actions: {} }, null] }, {}, null];
  assert.deepEqual(perl(T.map((r) => P("tidalIn", r))), T.map((r) => S.match.tidalIn(r)), "TIDAL's word");
  const URLS = ["tidal://album:12345", "deezer://album:abc-9_x", "TIDAL://ALBUM:7", "qobuz://album:x", "spotify:album:1", "tidal://album:", null, "x tidal://album:1"];
  assert.deepEqual(perl(URLS.map((u) => ({ module: "SmartSources", fn: "albumIdOf", args: [u] }))), URLS.map((u) => S.albumIdOf(u)), "album id");
  const SET = [{ smartPicksAddTo: "later" }, { smartPicksAddTo: "bogus", smartPicksAutoAdd: true }, { smartPicksAutoAdd: "yes" }, { smartPicksAutoAdd: true }, {}, null, { smartPicksAddTo: "off", smartPicksAutoAdd: true }];
  assert.deepEqual(perl(SET.map((x) => ({ module: "SmartSources", fn: "addToOf", args: [x] }))), SET.map((x) => S.addToOf(x)), "auto-add");
  const ROWS = [{ title: "A", subtitle: "B (1999)" }, { title: 5, subtitle: "  C  (2001)  " }, {}, { title: "X", subtitle: "Y (99)" }];
  assert.deepEqual(perl(ROWS.map((r) => ({ module: "SmartSources", fn: "rowNames", args: [r] }))), ROWS.map((r) => S.rowNames(r)), "row names");
  const CARDS = [{ artist: " Mogwai ", album: " Hex ", service: "tidal", url: "tidal://album:1" }, { artist: "A", album: "B", service: "napster" }, { artist: "A" }, null, { artist: 5, album: true, service: null, url: "" }];
  assert.deepEqual(perl(CARDS.map((b) => ({ module: "SmartSources", fn: "pickOf", args: [b] }))), CARDS.map((b) => S.pickOf(b)), "a card read");
});

test("a play is counted the same: one per listen, at 30 s and half the track or 4 minutes; the log bounded", () => {
  const { scrobbleStep } = require("./scrobble"), { appendPlay } = require("./plays");
  const T = (title, extra) => ({ title, artist: "Radiohead", album: "Kid A", duration: 240, ...extra });
  const S = (track, time, extra) => ({ playing: true, track, time, duration: track && track.duration, ...extra });
  const READS = [S(T("Everything"), 10), S(T("Everything"), 29), S(T("Everything"), 121), S(T("Everything"), 200), { playing: false, track: T("Everything"), time: 200 },
    S(T("Everything"), 5), S(T("Everything"), 30), S(T("Long", { duration: 900 }), 239), S(T("Long", { duration: 900 }), 241), S(T("Short", { duration: 40 }), 25),
    S(T("Short", { duration: 40 }), 31), S(T("NoLen", { duration: 0 }), 31, { duration: 0 }), S(T("TrackLen", { duration: 100 }), 50, { duration: 0 }),
    S(T(""), 300), null, S(T("Other", { artist: null, album: null }), 100), S(T("Other", { artist: null, album: null }), 100, { time: null }),
    S(T("Strings"), "45", { duration: "80" })];
  const js = []; let prev = null;
  for (const st of READS) { const { next, play } = scrobbleStep(prev, st); js.push([next, play]); prev = next; }
  assert.deepEqual(perl([{ module: "Plays", fn: "_steps", args: [READS] }])[0], JSON.parse(JSON.stringify(js)), "the reads");
  const NOW = Date.UTC(2026, 11, 1), DAY = 864e5;
  const rows = Array.from({ length: 5001 }, (_, i) => ({ ts: NOW - (5001 - i) * 60000, album: "A" + i }));
  const CASES = [[[], { album: "X", artist: "Y", track: "Z", duration: 99 }], [[{ ts: NOW - 400 * DAY, album: "old" }, { ts: NOW - 300 * DAY, album: "kept" }], { album: null, ts: NOW - 5 }],
    [rows, { album: "new", ts: 0 }], [rows, { album: "new" }], [[{ album: "no ts" }, null], {}], [[{ ts: NOW - 390 * DAY }, { ts: NOW - 390 * DAY - 1 }], { track: "t" }]];
  const P = perl(CASES.map(([r, p]) => ({ module: "Plays", fn: "append", args: [r, p, NOW] })));
  CASES.forEach(([r, p], i) => assert.deepEqual(P[i], JSON.parse(JSON.stringify(appendPlay(r, p, NOW))), "append " + i));
});

test("backups are kept the same: the schedule, when one is due, the order listed, which the pruning drops", () => {
  const B = require("./backup"), fs = require("fs"), os = require("os"), path = require("path");
  const SCH = [undefined, {}, { on: true, hour: 22, days: [5, 1, 1, 9, -1, 2.5, "3", 0] }, { on: "yes", hour: 24 }, { hour: "4", days: "all" }, { on: true, hour: 0, days: [] }, null];
  assert.deepEqual(perl(SCH.map((x) => ({ module: "Backup", fn: "scheduleOf", args: [x] }))), SCH.map((x) => B.scheduleOf(x)), "schedule");
  const AT = [new Date(2026, 11, 1, 2, 59), new Date(2026, 11, 1, 3, 0), new Date(2026, 11, 6, 23, 0), new Date(2026, 11, 5, 23, 59)];
  const CASES = [];
  for (const s of [{ on: true }, { on: true, hour: 23, days: [0, 6] }, { on: false }]) for (const d of AT) for (const last of [null, "2026-12-01", "2026-12-06"]) CASES.push([s, d, last]);
  assert.deepEqual(perl(CASES.map(([s, d, l]) => ({ module: "Backup", fn: "_due", args: [s, d.getTime(), l] }))), CASES.map(([s, d, l]) => (B.due(s, d, l) ? 1 : 0)), "due");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "backup-parity-")), A = path.join(tmp, "a", "backups"), C = path.join(tmp, "c");
  fs.mkdirSync(A, { recursive: true }); fs.mkdirSync(C);
  const names = [];
  for (let i = 0; i < 12; i++) names.push("mallard-backup-202611" + String(10 + i) + "-0300" + String(i % 6) + "0-" + ["manual", "scheduled", "uploaded"][i % 3] + ".json");
  for (let i = 0; i < 5; i++) names.push("mallard-backup-20261120-120000" + (i ? "-" + i : "") + "-before.json");
  names.push("mallard-backup-20261120-120000-2-manual.json", "notes.txt", "mallard-backup-bad.json", "mallard-backup-20261121-000000-weird.json");
  names.forEach((n, i) => { fs.writeFileSync(path.join(A, n), "x".repeat(i + 1)); fs.writeFileSync(path.join(C, n), "x".repeat(i + 1)); });
  const b = B.makeBackups({ dataDir: path.join(tmp, "a"), version: "t", log: { info() {}, warn() {} }, now: () => new Date(2026, 11, 1, 9, 30, 0) });
  assert.deepEqual(perl([{ module: "Backup", fn: "_list", args: [C] }])[0], b.list(), "listed");
  // a full tie (same time, same counter) goes by NAME on both sides, never by the order the disk lists files (CI saw both)
  const ids = b.list().map((x) => x.id);
  assert.ok(ids.indexOf("mallard-backup-20261120-120000-2-before") < ids.indexOf("mallard-backup-20261120-120000-2-manual"), "a tie by name");
  const made = b.make("manual");   // one more: the oldest go
  fs.writeFileSync(path.join(C, made.id + ".json"), "{}");
  const [listed] = perl([{ module: "Backup", fn: "_list", args: [C] }]);
  for (const id of perl([{ module: "Backup", fn: "toDrop", args: [listed] }])[0]) fs.rmSync(path.join(C, id + ".json"));
  assert.deepEqual(fs.readdirSync(C).sort(), fs.readdirSync(A).sort(), "what pruning keeps");
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("the wall's clip is picked the same: Dailymotion's video of the track by the artist, else iTunes's preview", () => {
  const V = require("./displayvideo"), k = { artistKey: search.artistKey, normalize: search.normalize };
  const dm = (id, title, extra) => ({ id, title, duration: 240, "owner.screenname": "SomeChannel", ...extra });
  const DM = { list: [dm("a1", "Radiohead - Everything In Its Right Place (Audio)"), dm("a2", "Radiohead Everything In Its Right Place", { allow_embed: false }),
    dm("a3", "Everything In Its Right Place live", { "owner.screenname": "RadioheadVEVO", duration: 20 }), dm("a4", "Everything In Its Right Place live", { "owner.screenname": "radiohead", duration: 9000 }),
    dm("a5", "Everything In Its Right Place - official", { "owner.screenname": "Radiohead" }), dm("a6", "Radiohead - Everything In Its Right Place")] };
  const DM2 = { list: [null, { title: "no id" }, dm("b1", "Björk - Hyperballad (Live)", { duration: "300" }), dm("b2", "Bjork Hyperballad", { duration: null })] };
  const CASES = [[DM, "Radiohead", "Everything In Its Right Place", 250], [DM, "Radiohead", "Everything In Its Right Place", null], [DM, "Radiohead", "Everything In Its Right Place", 30],
    [DM2, "Björk", "Hyperballad", 0], [DM2, "Björk", "Hyperballad", 100], [DM, "Nobody", "Song", 200], [{}, "A", "B", 1], [null, "A", "B", 1], [{ list: [dm("c1", "Go Go Go", { "owner.screenname": "" })] }, "!!!", "Go", 200], [{ list: [dm("d1", "Björk - Hyperballad", { "owner.screenname": "bjork" })] }, "Björk", "Hyperballad Remastered", 200]];
  assert.deepEqual(perl(CASES.map(([j, a, t, s]) => ({ module: "DisplayVideo", fn: "dailymotionPick", args: [j, a, t, s] }))), CASES.map(([j, a, t, s]) => V.dailymotionPick(j, a, t, s, k)), "Dailymotion");
  const IT = { results: [{ trackName: "Everything", artistName: "Radiohead" }, { trackName: "Everything In Its Right Place (Live)", artistName: "Radiohead", previewUrl: "https://p/1.m4v", trackId: 77 },
    { trackName: "Hyperballad", artistName: "Björk & Friends", previewUrl: "https://p/2.m4v" }, { trackName: "Hyper", artistName: "Bjork", previewUrl: "https://p/3.m4v", trackId: "x9" }, null] };
  const IC = [[IT, "Radiohead", "Everything In Its Right Place"], [IT, "Björk", "Hyperballad"], [IT, "Bjork", "Hyperballad remix"], [IT, "Nobody", "Hyperballad"], [{}, "A", "B"], [IT, "", "Hyper"]];
  assert.deepEqual(perl(IC.map(([j, a, t]) => ({ module: "DisplayVideo", fn: "itunesPick", args: [j, a, t] }))), IC.map(([j, a, t]) => V.itunesPick(j, a, t, k)), "iTunes");
  const DUR = [[null, 200], [44, 200], [45, null], [900, 0], [901, null], [500, 200], [501, 200], [1000, 600], [1081, 600], [2000, 800], [2001, 800]];
  assert.deepEqual(perl(DUR.map(([v, t]) => ({ module: "DisplayVideo", fn: "videoDurationOk", args: [v, t] }))), DUR.map(([v, t]) => (V.videoDurationOk(v, t) ? 1 : 0)), "length");
});

test("a log line is scrubbed the same: keys, logins, emails, internet and Tailscale addresses, the user's folder", () => {
  const { scrub } = require("./scrub");
  const LINES = ["GET /x?token=abc123&x=1", "password: hunter2", "api_key=XYZ; next", "Authorization: Bearer eyJhbGciOi.secret", "Basic dXNlcjpwYXNz,", "http://bob:pw@host/x",
    "mail me at Some.One+tag@example.co.uk", "id 0123456789abcdef0123456789abcdef0123 and uuid 123e4567-e89b-12d3-a456-426614174000", "-abcdefghijklmnopqrstuvwxyz0123456789",
    "lms at 192.168.1.20:9000, wan 81.2.69.160, ts 100.101.102.103, cgn 100.63.1.1, 10.0.0.1/24, 999.1.1.1, v1.2.3.4.5", "172.16.0.1 172.32.0.1 169.254.1.1 0.0.0.0 224.0.0.1 192.0.0.8",
    "v6 2a02:c7f:1234::1 fe80::1%eth0 fd7a:115c:a1e0:ab12::1 ::1 fd00::5 2001:db8:0:0:0:0:0:1 3fff::1 4000::1", "host my-box.tail1234.ts.net up", "/home/alice/music and C:\\Users\\Bob\\x and /Users/carol",
    "nothing to hide: Kid A by Radiohead", "token=[…] already", "token=[…]xyz", "étoken=abc", "éabcdefghijklmnopqrstuvwxyz0123456789", "Cookie=abc; sig: zz", "SECRETKEY=1", "a.b.c.ts.net", "café token=é1", "x@y"];
  assert.deepEqual(perl(LINES.map((l) => ({ module: "Scrub", fn: "scrub", args: [l] }))), LINES.map((l) => scrub(l)));
});
