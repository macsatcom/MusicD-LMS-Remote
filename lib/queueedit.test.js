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
const HEADINGS = [[false, 0, "Queue"], [true, 0, "Tap tracks to select them"], [true, 1, "1 track selected"], [true, 4, "4 tracks selected"]];
const LABELS = { select: "Select tracks", clear: "Clear upcoming tracks", "play-now": "Play now", "play-next": "Play next",
  "move-end": "Move to end", remove: "Remove from queue", "select-all": "Select all", done: "Done" };

test("the Queue's ⋯ offers what the selection allows", () => {
  const Q = menu();
  for (const [s, p, u, want] of ROWS) assert.deepEqual([...Q.rows(s, p, u)], want, `${s} ${p} ${u}`);
  for (const [s, p, want] of HEADINGS) assert.equal(Q.heading(s, p), want);
  assert.deepEqual({ ...Q.LABELS }, LABELS);
});

module.exports = { ROWS, HEADINGS, LABELS };
