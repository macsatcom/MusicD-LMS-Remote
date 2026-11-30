"use strict";
// Which streaming services Lyrion has (lib/services.js). The owner's report: Qobuz and TIDAL vanished from the side
// menu for many minutes after a Lyrion restart — a failed probe had been taken for "not installed" and kept for five.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeServices, TTL_MS, RETRY_MS } = require("./services");

function setup() {
  let t = 1000, player = "aa:bb";
  const answers = { qobuz: { installed: true, usable: true }, tidal: { installed: true, usable: true } };
  let probes = 0;
  const lms = { listApps: async () => [{ tag: "qobuz", name: "Qobuz" }, { tag: "tidal", name: "TIDAL" }],
    serviceStatus: async (tag) => { probes++; return { tag, ...(answers[tag] || { installed: false, usable: false }) }; } };
  const s = makeServices({ connected: () => true, lms: () => lms, player: () => player, log: { debug() {} }, now: () => t });
  return { s, answers, tick: (ms) => { t += ms; }, noPlayer: () => { player = null; }, probes: () => probes };
}
const names = (list) => list.filter((x) => x.usable).map((x) => x.tag).sort().join(",");

test("a probe that fails keeps what was known, and is tried again within a minute", async () => {
  const { s, answers, tick } = setup();
  assert.equal(names(await s.services()), "qobuz,tidal");
  answers.qobuz = { installed: false, usable: false, failed: true };   // Lyrion restarting: no answer
  answers.tidal = { installed: false, usable: false, failed: true };
  tick(TTL_MS + 1);
  assert.equal(names(await s.services()), "qobuz,tidal", "still shown: a failed probe is not an answer");
  answers.qobuz = { installed: true, usable: true }; answers.tidal = { installed: true, usable: true };
  tick(RETRY_MS + 1);
  assert.equal(names(await s.services()), "qobuz,tidal");
});

test("a definite answer changes it at once: signed out, or no plugin", async () => {
  const { s, answers, tick } = setup();
  await s.services();
  answers.qobuz = { installed: true, usable: false, notice: "Not signed in" };
  answers.tidal = { installed: false, usable: false };
  tick(TTL_MS + 1);
  const list = await s.services();
  assert.equal(names(list), "");
  assert.deepEqual(list.map((x) => x.tag), ["qobuz"], "TIDAL gone, Qobuz there but signed out");
  assert.equal(await s.usable("qobuz"), false);
});

test("kept five minutes when every probe answered; no player: what was known, unstamped", async () => {
  const { s, tick, noPlayer, probes } = setup();
  await s.services(); const n = probes();
  tick(TTL_MS - 1); await s.services();
  assert.equal(probes(), n, "inside five minutes: not asked again");
  noPlayer(); tick(2);
  assert.equal(names(await s.services()), "qobuz,tidal");
});
