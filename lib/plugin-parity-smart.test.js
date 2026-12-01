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
