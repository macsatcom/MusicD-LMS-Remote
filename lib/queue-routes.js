// @ts-check
"use strict";
/*
 * queue-routes.js — what changes a player's queue (the plugin's ApiZones.pm answers the same):
 *   POST /api/play-from-here  { zone_or_output_id, queue_item_id }           play from that track (its playlist index)
 *   POST /api/queue/remove    { zone_or_output_id, queue_item_id }           take one track out
 *   POST /api/queue/move      { zone_or_output_id, queue_item_ids, before | place, count?, play? }   item 193
 *   POST /api/queue/clear     { zone_or_output_id }                          every track after the playing one out
 *   POST /api/queue/again     { zone_or_output_id, queue_item_ids, place, count? }   item 253: those tracks (a played one's)
 *                             in AGAIN, by their addresses — place "next" (after the playing one) or "end"; the rows stay
 * A queue_item_id IS the track's LMS playlist index (see /api/queue). A move takes the tracks named (one, or a selection —
 * the tracks between them stay where they are) and puts them together, in their order, before the track `before` (null:
 * at the end), or `place` "next" (straight after the playing one) / "end"; only tracks after the playing one move, and
 * nothing lands above it. [count] is the queue's length as the screen drew it: another length means the queue changed
 * under the screen, and nothing is moved (409). [play]: the first moved track then plays. lib/queuemove.js plans the
 * `playlist move` steps (Lyrion moves one track at a time).
 */
const { orderAfter, movesFor } = require("./queuemove");

/** An index, or null. @param {any} v @returns {number|null} */
const idx = (v) => (v === null || v === undefined || v === "" || !Number.isInteger(Number(v)) ? null : Number(v));

/**
 * The plan for a move, or an error: { want, moves, first } / { status, error }. Pure (the plugin's ApiZones.pm _movePlan).
 * @param {{ n: number, cur: number, ids: any, before?: any, place?: any, count?: any }} q
 */
function movePlan(q) {
  const { n, cur } = q;
  if (q.count !== undefined && q.count !== null && idx(q.count) !== n) return { status: 409, error: "The queue changed — have another look" };
  const ids = Array.isArray(q.ids) ? q.ids.map(idx) : [];
  if (!ids.length || ids.some((i) => i === null || i <= cur || i >= n)) return { status: 400, error: "Only tracks after the playing one move" };
  const picked = /** @type {number[]} */ (ids);
  const rest = [];
  for (let i = 0; i < n; i++) if (!picked.includes(i)) rest.push(i);
  let before = q.place === "end" ? null : idx(q.before);
  if (q.place === "next") before = rest.find((i) => i > cur) ?? null;
  else if (q.place !== "end" && q.before !== null && q.before !== undefined && (before === null || before <= cur || before >= n || picked.includes(before))) {
    return { status: 400, error: "Tracks can't go there" };
  }
  const want = orderAfter(n, picked, before === null ? rest.length : rest.indexOf(before));
  return { want, moves: movesFor(want), first: want.indexOf(Math.min(...picked)) };   // the group keeps its order: its first is the lowest
}

/**
 * The `playlist insert|add` commands that put tracks of the queue in again (item 253: a played track's Play next and Add
 * to queue), or an error: { cmds, added } / { status, error }. Pure (the plugin's QueueMove.pm againPlan). [urls] are the
 * queue's addresses by place; each track named once, in the queue's order: Play next inserts them last first, each after
 * the playing one, so they play in that order. A length unlike [count] is a queue that changed under the screen (409).
 * @param {{ n: number, ids: any, place?: any, count?: any, urls: any[] }} q
 */
function againPlan(q) {
  if (q.count !== undefined && q.count !== null && idx(q.count) !== q.n) return { status: 409, error: "The queue changed — have another look" };
  if (q.place !== "next" && q.place !== "end") return { status: 400, error: "place must be next or end" };
  const ids = Array.isArray(q.ids) ? q.ids.map(idx) : [];
  if (!ids.length || ids.some((i) => i === null || i < 0 || i >= q.n)) return { status: 400, error: "Those tracks aren't in the queue" };
  const urls = [...new Set(/** @type {number[]} */ (ids))].sort((a, b) => a - b).map((i) => q.urls[i]).filter((u) => typeof u === "string" && u !== "");
  if (!urls.length) return { status: 400, error: "Those tracks can't be added again" };
  const next = q.place === "next";
  return { cmds: (next ? urls.slice().reverse() : urls).map((u) => ["playlist", next ? "insert" : "add", u]), added: urls.length };
}

/**
 * @param {any} app
 * @param {{ lms: () => any, connected: () => boolean, notConnected: (res: any) => any, log: any }} deps
 */
function mountQueue(app, deps) {
  /** @param {any} req @param {any} res @returns {string|null} the player, or null (answered) */
  const zoneOf = (req, res) => {
    if (!deps.connected()) { deps.notConnected(res); return null; }
    const z = (req.body || {}).zone_or_output_id;
    if (!z) { res.status(400).json({ error: "zone_or_output_id required" }); return null; }
    return String(z);
  };
  /** One indexed command: play from that track, or take it out. @param {"index"|"delete"} cmd */
  const indexed = (cmd) => async (/** @type {any} */ req, /** @type {any} */ res) => {
    const zone = zoneOf(req, res);
    if (!zone) return;
    const i = idx((req.body || {}).queue_item_id);
    if (i === null) return res.status(400).json({ error: "zone_or_output_id and queue_item_id required" });
    try { await (cmd === "index" ? deps.lms().playIndex(zone, i) : deps.lms().removeFromQueue(zone, i)); res.json({ ok: true }); }
    catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  };
  app.post("/api/play-from-here", indexed("index"));
  app.post("/api/queue/remove", indexed("delete"));

  app.post("/api/queue/move", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const zone = zoneOf(req, res);
    if (!zone) return;
    const b = req.body || {};
    try {
      const { tracks, curIndex } = await deps.lms().queue(zone);
      const plan = movePlan({ n: tracks.length, cur: Number.isInteger(curIndex) ? curIndex : -1, ids: b.queue_item_ids, before: b.before, place: b.place, count: b.count });
      if (!plan.want) return res.status(plan.status).json({ error: plan.error });
      for (const [from, to] of plan.moves) await deps.lms().request(zone, ["playlist", "move", String(from), String(to)]);   // in turn: each step's indices are the last one's result
      if (b.play && plan.first >= 0) await deps.lms().playIndex(zone, plan.first);
      res.json({ ok: true, moved: plan.moves.length, first: plan.first });
    } catch (e) {
      deps.log.debug("queue move:", /** @type {Error} */ (e).message);
      res.status(500).json({ error: /** @type {Error} */ (e).message });
    }
  });

  app.post("/api/queue/again", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const zone = zoneOf(req, res);
    if (!zone) return;
    const b = req.body || {};
    try {
      const { tracks } = await deps.lms().queue(zone);
      const urls = /** @type {any[]} */ ([]);
      for (const t of tracks) if (Number.isInteger(t.index)) urls[t.index] = t.url;
      const plan = againPlan({ n: tracks.length, ids: b.queue_item_ids, place: b.place, count: b.count, urls });
      if (!plan.cmds) return res.status(plan.status).json({ error: plan.error });
      for (const c of plan.cmds) await deps.lms().request(zone, c);   // in turn: each insert lands after the playing one
      res.json({ ok: true, added: plan.added });
    } catch (e) {
      deps.log.debug("queue again:", /** @type {Error} */ (e).message);
      res.status(500).json({ error: /** @type {Error} */ (e).message });
    }
  });

  app.post("/api/queue/clear", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const zone = zoneOf(req, res);
    if (!zone) return;
    try {
      const { tracks, curIndex } = await deps.lms().queue(zone);
      const cur = Number.isInteger(curIndex) ? curIndex : -1;
      for (let i = tracks.length - 1; i > cur; i--) await deps.lms().removeFromQueue(zone, i);   // the highest first: none shifts
      res.json({ ok: true, removed: Math.max(0, tracks.length - 1 - cur) });
    } catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });
}

module.exports = { mountQueue, movePlan, againPlan };
