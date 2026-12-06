"use strict";
// The Queue's ⋯ menu (bug-list item 193): public/queue-edit.js QueueMenu and Mallard's core QueueMenu.kt offer the SAME
// rows and headings for the same selection — QueueMenuTest.kt runs this table. Change one, change both.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function menu() {
  const window = /** @type {any} */ ({});
  const document = { addEventListener() {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "queue-edit.js"), "utf8"), { window, document });
  return window.QueueMenu;
}

// [selecting, picked, upcoming] → rows
const ROWS = [
  [false, 0, 0, []],
  [false, 0, 3, ["select", "clear"]],
  [true, 0, 3, ["select-all", "done"]],
  [true, 0, 0, ["done"]],
  [true, 1, 3, ["play-now", "play-next", "move-end", "remove", "select-all", "done"]],
  [true, 3, 3, ["play-now", "play-next", "move-end", "remove", "done"]],
];
// item 253: [selecting, picked, upcoming, played, among the played] → rows
const PLAYED = [
  [false, 0, 3, 2, false, ["select", "select-played", "clear"]],
  [false, 0, 0, 2, false, ["select-played"]],
  [true, 0, 3, 2, true, ["select-all", "done"]],
  [true, 1, 3, 2, true, ["again-next", "again-from", "again-end", "select-all", "done"]],
  [true, 2, 0, 2, true, ["again-next", "again-end", "done"]],
  [true, 1, 3, 2, false, ["play-now", "play-next", "move-end", "remove", "select-all", "done"]],
];
const DONE = [["again-next", 1, "Playing next"], ["again-next", 3, "3 tracks playing next"], ["again-end", 1, "Added to the queue"], ["again-end", 2, "2 tracks added to the queue"], ["again-from", 1, null]];
const HEADINGS = [[false, 0, "Queue"], [true, 0, "Tap tracks to select them"], [true, 1, "1 track selected"], [true, 4, "4 tracks selected"]];
const LABELS = { select: "Select tracks", clear: "Clear upcoming tracks", "play-now": "Play now", "play-next": "Play next",
  "move-end": "Move to end", remove: "Remove from queue", "select-all": "Select all", done: "Done",
  "select-played": "Select played tracks", "again-next": "Play next", "again-from": "Play from here", "again-end": "Add to queue",
  "live-from": "Play from here" };

test("the Queue's ⋯ offers what the selection allows", () => {
  const Q = menu();
  for (const [s, p, u, want] of ROWS) assert.deepEqual([...Q.rows(s, p, u)], want, `${s} ${p} ${u}`);
  for (const [s, p, want] of HEADINGS) assert.equal(Q.heading(s, p), want);
  assert.deepEqual({ ...Q.LABELS }, LABELS);
});

test("the played tracks: chosen and put in again; a played row's own options (item 253)", () => {
  const Q = menu();
  for (const [s, p, u, pl, inP, want] of PLAYED) assert.deepEqual([...Q.rows(s, p, u, pl, inP)], want, `${s} ${p} ${u} ${pl} ${inP}`);
  assert.deepEqual([...Q.ONE], ["again-next", "again-from", "again-end"]);
  for (const [id, n, want] of DONE) assert.equal(Q.done(id, n), want, `${id} ${n}`);
});

test("an upcoming track's own options, tapped (item 255)", () => {
  const Q = menu();
  assert.deepEqual([...Q.LIVE], ["live-from", "play-next", "move-end", "remove"]);
  assert.deepEqual([...Q.LIVE].map((/** @type {string} */ id) => Q.word(id)), ["Play from here", "Play next", "Move to end", "Remove"]);
  assert.deepEqual([...Q.ONE].map((/** @type {string} */ id) => Q.word(id)), ["Play next", "Play from here", "Add to queue"]);
});

module.exports = { ROWS, PLAYED, DONE, HEADINGS, LABELS };
