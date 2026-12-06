// @ts-check
"use strict";
// Moving tracks in the queue (item 193): the order a drag makes, the fewest `playlist move` steps that make it, and the
// routes that run them against a stand-in Lyrion queue.
const test = require("node:test");
const assert = require("node:assert/strict");
const { orderAfter, movesFor, planMoves } = require("./queuemove");
const { mountQueue, movePlan } = require("./queue-routes");

/** Lyrion's moveSong: out at from, back in at to of what is left. @param {any[]} list @param {Array<[number, number]>} moves */
function apply(list, moves) { const l = list.slice(); for (const [f, t] of moves) l.splice(t, 0, l.splice(f, 1)[0]); return l; }

test("a group moves as one, the tracks between them staying where they are", () => {
  assert.deepEqual(orderAfter(6, [1, 3], 0), [1, 3, 0, 2, 4, 5], "to the top");
  assert.deepEqual(orderAfter(6, [1, 3], 2), [0, 2, 1, 3, 4, 5], "before the third of the others");
  assert.deepEqual(orderAfter(6, [1, 3], 99), [0, 2, 4, 5, 1, 3], "past the end: the end");
  assert.deepEqual(orderAfter(4, [3, 3, 9, -1, 1.5], 0), [3, 0, 1, 2], "out of the queue or repeated: dropped");
  assert.deepEqual(orderAfter(3, [], 1), [0, 1, 2], "nothing picked: nothing moves");
});

test("the steps make that order, the shorter way round, for every drag", () => {
  assert.deepEqual(planMoves(5, [1], 4), [[1, 4]], "down to the end: one step from below");
  assert.deepEqual(planMoves(5, [4], 1), [[4, 1]], "up: one step");
  assert.deepEqual(planMoves(6, [1, 3], 0), [[1, 0], [3, 1]]);
  assert.deepEqual(movesFor([0, 1, 2]), [], "already so: none");
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 2000; k++) {
    const n = 1 + Math.floor(rnd() * 10), picked = [];
    for (let i = 0; i < n; i++) if (rnd() < 0.35) picked.push(i);
    const to = Math.floor(rnd() * (n - picked.length + 1));
    const moves = planMoves(n, picked, to), want = orderAfter(n, picked, to);
    assert.deepEqual(apply([...Array(n).keys()], moves), want, `n ${n} picked ${picked} to ${to}`);
    assert.ok(moves.length <= picked.length + Math.min(picked.length, n - picked.length), "never more steps than needed: " + moves.length);
  }
});

test("a move's plan: only tracks after the playing one, never above it, and not over a queue that changed", () => {
  const p = movePlan({ n: 8, cur: 2, ids: [6, 4], before: 3 });
  assert.deepEqual(p.want, [0, 1, 2, 4, 6, 3, 5, 7]);
  assert.equal(p.first, 3, "the first moved track's new place (the lowest picked keeps the group's lead)");
  assert.deepEqual(movePlan({ n: 8, cur: 2, ids: [6, 7], place: "next" }).want, [0, 1, 2, 6, 7, 3, 4, 5], "Play next: straight after the playing one");
  assert.deepEqual(movePlan({ n: 8, cur: 2, ids: [3], place: "end" }).want, [0, 1, 2, 4, 5, 6, 7, 3], "Move to end");
  assert.deepEqual(movePlan({ n: 8, cur: 2, ids: [5], before: null }).want, [0, 1, 2, 3, 4, 6, 7, 5], "before nothing: the end");
  assert.deepEqual(movePlan({ n: 5, cur: 2, ids: [3, 4], place: "next" }).moves, [], "already next: no step");
  for (const [q, status] of /** @type {Array<[any, number]>} */ ([[{ ids: [2] }, 400], [{ ids: [1] }, 400], [{ ids: [8] }, 400], [{ ids: [] }, 400], [{ ids: ["x"] }, 400],
    [{ ids: [5], before: 2 }, 400], [{ ids: [5], before: 5 }, 400], [{ ids: [5], before: 99 }, 400], [{ ids: [5], before: 3, count: 7 }, 409]])) {
    assert.equal(movePlan({ n: 8, cur: 2, ...q }).status, status, JSON.stringify(q));
  }
  assert.ok(movePlan({ n: 8, cur: 2, ids: [5], before: 3, count: "8" }).want, "the length as drawn: moved");
});

/** The routes over a stand-in queue of [n] tracks playing [cur]: what they sent, and the queue after. */
function harness(n, cur) {
  let list = [...Array(n).keys()].map((i) => "t" + i), playing = cur;
  const sent = [], routes = {};
  const lms = {
    queue: async () => ({ tracks: list.map((t, i) => ({ title: t, index: i, url: "file:///" + t })), curIndex: playing }),
    request: async (/** @type {string} */ z, /** @type {string[]} */ w) => { sent.push(w.join(" ")); if (w[1] === "move") list = apply(list, [[Number(w[2]), Number(w[3])]]);
      if (w[1] === "insert") list.splice(playing + 1, 0, w[2].slice(8) + "'"); if (w[1] === "add") list.push(w[2].slice(8) + "'"); return {}; },
    playIndex: async (/** @type {string} */ z, /** @type {number} */ i) => { sent.push("index " + i); playing = i; },
    removeFromQueue: async (/** @type {string} */ z, /** @type {number} */ i) => { sent.push("delete " + i); list.splice(i, 1); },
  };
  const app = { post: (/** @type {string} */ p, /** @type {Function} */ h) => { routes[p] = h; } };
  mountQueue(app, { lms: () => lms, connected: () => true, notConnected: (/** @type {any} */ r) => r.status(503).json({}), log: { debug() {} } });
  const call = async (/** @type {string} */ p, /** @type {any} */ body) => {
    let out = { status: 200, body: null };
    const res = { status(/** @type {number} */ s) { out.status = s; return res; }, json(/** @type {any} */ b) { out.body = b; return res; } };
    await routes[p]({ body }, res);
    return out;
  };
  return { call, sent, list: () => list, playing: () => playing };
}

test("the routes: a group moved by Lyrion's own steps, Play now plays its first, Clear leaves the playing track", async () => {
  const h = harness(8, 2);
  const r = await h.call("/api/queue/move", { zone_or_output_id: "p", queue_item_ids: [6, 4], before: 3, count: 8 });
  assert.equal(r.status, 200);
  assert.deepEqual(h.list(), ["t0", "t1", "t2", "t4", "t6", "t3", "t5", "t7"]);
  assert.ok(h.sent.every((w) => /^playlist move \d+ \d+$/.test(w)), h.sent.join("|"));
  const now = await h.call("/api/queue/move", { zone_or_output_id: "p", queue_item_ids: [7], place: "next", play: true });
  assert.equal(now.body.first, 3);
  assert.equal(h.playing(), 3, "Play now: the moved track plays");
  assert.equal(h.list()[3], "t7");
  assert.equal((await h.call("/api/queue/move", { zone_or_output_id: "p", queue_item_ids: [5], before: 4, count: 3 })).status, 409, "a queue that changed: nothing moved");
  assert.equal((await h.call("/api/queue/move", { queue_item_ids: [5] })).status, 400, "no player: refused");
  const c = await h.call("/api/queue/clear", { zone_or_output_id: "p" });
  assert.equal(c.body.removed, 4);
  assert.deepEqual(h.list(), ["t0", "t1", "t2", "t7"], "everything after the playing track gone, it and the played ones kept");
  await h.call("/api/queue/remove", { zone_or_output_id: "p", queue_item_id: 0 });
  assert.equal(h.sent[h.sent.length - 1], "delete 0");
  await h.call("/api/play-from-here", { zone_or_output_id: "p", queue_item_id: "2" });
  assert.equal(h.sent[h.sent.length - 1], "index 2");
  assert.equal((await h.call("/api/play-from-here", { zone_or_output_id: "p" })).status, 400);
});

test("a played track again (item 253): Play next after the playing one in the queue's order, Add to queue at the end, the rows kept", async () => {
  const h = harness(6, 3);
  const r = await h.call("/api/queue/again", { zone_or_output_id: "p", queue_item_ids: [2, 0], place: "next", count: 6 });
  assert.deepEqual([r.status, r.body.added], [200, 2]);
  assert.deepEqual(h.list(), ["t0", "t1", "t2", "t3", "t0'", "t2'", "t4", "t5"], "both after the playing one, in the queue's order; the played rows stay");
  await h.call("/api/queue/again", { zone_or_output_id: "p", queue_item_ids: [1], place: "end" });
  assert.equal(h.list()[h.list().length - 1], "t1'");
  assert.equal(h.sent[h.sent.length - 1], "playlist add file:///t1");
  assert.equal((await h.call("/api/queue/again", { zone_or_output_id: "p", queue_item_ids: [1], place: "end", count: 6 })).status, 409, "a queue that changed: nothing added");
  assert.equal((await h.call("/api/queue/again", { zone_or_output_id: "p", queue_item_ids: [1], place: "now" })).status, 400);
});
