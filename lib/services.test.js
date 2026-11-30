"use strict";
// Which streaming services Lyrion has (lib/services.js). The owner's report: Qobuz and TIDAL vanished from the side
// menu for many minutes after a Lyrion restart — a failed probe had been taken for "not installed" and kept for five.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeServices, TTL_MS, RETRY_MS, SETTLE_MS } = require("./services");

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
  assert.equal(names(await s.services(true)), "qobuz,tidal", "still shown: a failed probe is not an answer");
  answers.qobuz = { installed: true, usable: true }; answers.tidal = { installed: true, usable: true };
  tick(RETRY_MS + 1);
  assert.equal(names(await s.services(true)), "qobuz,tidal");
});

test("a definite answer changes it at once: signed out, or no plugin", async () => {
  const { s, answers, tick } = setup();
  await s.services();
  answers.qobuz = { installed: true, usable: false, notice: "Not signed in" };
  answers.tidal = { installed: false, usable: false };
  tick(TTL_MS + 1);
  const list = await s.services(true);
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

const flush = () => new Promise((ok) => setImmediate(ok));

test("item 57: nothing waits — a stale list is answered at once and asked again behind it", async () => {
  const { s, answers, tick, probes } = setup();
  assert.equal(s.known(), false, "before any answer the clients are told it isn't known");
  await s.services();
  assert.equal(s.known(), true);
  answers.tidal = { installed: false, usable: false };
  tick(TTL_MS + 1); const n = probes();
  assert.equal(names(await s.services()), "qobuz,tidal", "what was kept, straight away");
  await flush(); await flush();
  assert.ok(probes() > n, "…while it is asked again");
  assert.equal(names(await s.services()), "qobuz", "and the next ask has the fresh answer");
});

test("item 57: a reconnect is probed by the server's poll at once, and again every 10 s while it settles", async () => {
  const { s, answers, tick, probes } = setup();
  s.kick(); await flush(); await flush();
  const first = probes();
  assert.ok(first > 0 && s.known(), "the first tick with a player probes, before any client asks");
  s.kick(); await flush();
  assert.equal(probes(), first, "known and fresh: the poll leaves it");
  s.invalidate();   // Lyrion came back
  answers.qobuz = { installed: true, usable: false, notice: "Not signed in", empty: true };   // its plugin still starting
  answers.tidal = { installed: false, usable: false, failed: true };
  s.kick(); await flush(); await flush();
  assert.equal(names(await s.services()), "qobuz,tidal", "an empty menu while it settles is no answer: the rows stay");
  const n = probes();
  tick(5 * 1000); s.kick(); await flush();
  assert.equal(probes(), n, "not before 10 s");
  answers.qobuz = { installed: true, usable: true }; answers.tidal = { installed: true, usable: true };
  tick(5 * 1000 + 1); s.kick(); await flush(); await flush();
  assert.ok(probes() > n, "asked again by the poll within 10 s");
  tick(SETTLE_MS); answers.qobuz = { installed: true, usable: false, notice: "Not signed in", empty: true };
  assert.equal(names(await s.services(true)), "tidal", "settled: an empty menu is an answer again");
});
