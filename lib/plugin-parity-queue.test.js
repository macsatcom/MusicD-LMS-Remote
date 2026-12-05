"use strict";
// MOVING TRACKS IN THE QUEUE IS THE SAME IN THE PLUGIN AND THE SERVER (bug-list item 193): lib/queuemove.js +
// lib/queue-routes.js movePlan and the plugin's QueueMove.pm run over one table (lms-plugin/test/parity.pl runs the Perl).
// Change one, change both. Also the playing track's service (item 201: lib/zonesview.js trackSource = Zones.pm).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { execFileSync } = require("child_process");
const Q = require("./queuemove");
const { movePlan } = require("./queue-routes");

/** The plugin's answers to [calls] ({ module, fn, args }). */
function perl(calls) {
  const out = execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 });
  return JSON.parse(out.toString("utf8"));
}

test("a drag's order and its steps are the same", () => {
  const cases = [[6, [1, 3], 0], [6, [1, 3], 2], [6, [1, 3], 99], [4, [3, 3, 9, -1, 1.5], 0], [3, [], 1], [5, [1], 4], [5, [4], 1], [8, [2, 5, 6], 1], [1, [0], 0], [0, [], 0], [7, [6, 0], -3]];
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 60; k++) {
    const n = 1 + Math.floor(rnd() * 9), picked = [];
    for (let i = 0; i < n; i++) if (rnd() < 0.4) picked.push(i);
    cases.push([n, picked, Math.floor(rnd() * (n + 1))]);
  }
  assert.deepEqual(perl(cases.map((a) => ({ module: "QueueMove", fn: "orderAfter", args: a }))), cases.map(([n, p, t]) => Q.orderAfter(n, p, t)), "order");
  assert.deepEqual(perl(cases.map((a) => ({ module: "QueueMove", fn: "planMoves", args: a }))), cases.map(([n, p, t]) => Q.planMoves(n, p, t)), "steps");
});

test("a move's plan is the same: where tracks may go, Play next, Move to end, a queue that changed", () => {
  const Q8 = { n: 8, cur: 2 };
  const cases = [{ ids: [6, 4], before: 3 }, { ids: [6, 7], place: "next" }, { ids: [3], place: "end" }, { ids: [5], before: null }, { ids: ["5", 7], before: "3" },
    { ids: [3, 4], place: "next", n: 5 }, { ids: [2] }, { ids: [1] }, { ids: [8] }, { ids: [] }, { ids: ["x"] }, { ids: "5" }, { ids: [5], before: 2 }, { ids: [5], before: 5 },
    { ids: [5], before: 99 }, { ids: [5], before: "x" }, { ids: [5], before: 3, count: 7 }, { ids: [5], before: 3, count: "8" }, { ids: [5], count: null }, { ids: [7], place: "next", cur: 6 },
    { ids: [0, 1], cur: -1, before: 4 }, { ids: [3, 5], place: "elsewhere", before: 4 }].map((c) => ({ ...Q8, ...c }));
  assert.deepEqual(perl(cases.map((c) => ({ module: "QueueMove", fn: "movePlan", args: [c] }))), cases.map((c) => JSON.parse(JSON.stringify(movePlan(c)))));
});

test("the playing track's service is the same, by its address (item 201)", () => {
  const zv = require("./zonesview");
  const URLS = ["qobuz://123.flac", "QOBUZ://x", "tidal://9.flc", "wimp://1", "file:///music/qobuz/a.flac", "https://tidal.com/x", "", null];
  assert.deepEqual(perl(URLS.map((u) => ({ module: "Zones", fn: "trackSource", args: [u] }))), URLS.map(zv.trackSource));
  assert.deepEqual(URLS.map(zv.trackSource), ["qobuz", "qobuz", "tidal", "tidal", null, null, null, null]);
});
