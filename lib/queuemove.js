// @ts-check
"use strict";
/*
 * queuemove.js — moving tracks in a player's queue by their grab pads (owner, 4 Dec, item 193: "Hold to grab and move up
 * or down the queue … letting go drops it where it was placed … Multi-select activated and multiple tracks selected, grab
 * to hold would work on any grab pad and move them together. If selected tracks have tracks in between not selected, they
 * remain where they are and the group moves as one"). Pure; the plugin's copy is QueueMove.pm (lib/plugin-parity.test.js).
 *
 * Lyrion moves ONE track at a time (`playlist move <from> <to>`: Slim::Player::Playlist::moveSong takes the track out at
 * <from> and puts it back at <to> of what is left), so a group's move is a short list of those, planned here.
 */

/**
 * The queue's order after [picked] (queue indices) move together, in their own order, to [to]: the place among the
 * tracks NOT moved that the group goes before (0: the top; the count of the others: the end). The tracks between the
 * picked ones stay where they are, closed up. Indices out of the queue, or repeated, are dropped.
 * @param {number} n the queue's length @param {number[]} picked @param {number} to
 * @returns {number[]} the old index at each new place
 */
function orderAfter(n, picked, to) {
  const all = [];
  for (let i = 0; i < n; i++) all.push(i);
  const set = new Set(picked.filter((i) => Number.isInteger(i) && i >= 0 && i < n));
  const group = all.filter((i) => set.has(i));
  const rest = all.filter((i) => !set.has(i));
  const at = Math.max(0, Math.min(rest.length, Number.isFinite(to) ? Math.floor(to) : rest.length));
  return rest.slice(0, at).concat(group, rest.slice(at));
}

/**
 * The `playlist move` steps that make [want] (orderAfter's) of the queue as it is: each [from, to] in turn, as Lyrion
 * applies it. Planned from the top down and from the bottom up, and the shorter taken (a track dragged down a long way is
 * one step from below, many from above). [] when nothing moves.
 * @param {number[]} want @returns {Array<[number, number]>}
 */
function movesFor(want) {
  /** @param {boolean} down */
  const plan = (down) => {
    const cur = want.map((_, i) => i), moves = /** @type {Array<[number, number]>} */ ([]);
    const n = want.length;
    for (let k = 0; k < n; k++) {
      const p = down ? n - 1 - k : k;
      if (cur[p] === want[p]) continue;
      const q = cur.indexOf(want[p]);
      cur.splice(p, 0, cur.splice(q, 1)[0]);
      moves.push([q, p]);
    }
    return moves;
  };
  const a = plan(false), b = plan(true);
  return b.length < a.length ? b : a;
}

/**
 * The steps for a drag: [picked] to [to] in a queue of [n] (see orderAfter).
 * @param {number} n @param {number[]} picked @param {number} to @returns {Array<[number, number]>}
 */
function planMoves(n, picked, to) {
  return movesFor(orderAfter(n, picked, to));
}

module.exports = { orderAfter, movesFor, planMoves };
