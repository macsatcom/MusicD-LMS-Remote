"use strict";
// The random albums keep one set a day (lib/randomalbums.js): the carousel and the wall alike, the same on every
// return, new on Refresh or the next day (owner, bug-list item 40).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const makeHomePicks = require("./homepicks");
const { todaysIds, SET_SIZE } = require("./randomalbums");

const pool = Array.from({ length: 300 }, (_, i) => ({ id: "a" + i }));

test("one set a day: the same on every ask, new on Refresh, new the next day", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rand-"));
  try {
    const picks = makeHomePicks({ dataDir: dir });
    const first = todaysIds(picks, pool, false, "2026-11-30");
    assert.equal(first.length, SET_SIZE);
    assert.deepEqual(todaysIds(picks, pool, false, "2026-11-30"), first, "a return the same day: the same albums");
    assert.deepEqual(todaysIds(makeHomePicks({ dataDir: dir }), pool, false, "2026-11-30"), first, "after a restart too");
    const fresh = todaysIds(picks, pool, true, "2026-11-30");
    assert.notDeepEqual(fresh, first, "Refresh draws anew");
    assert.deepEqual(todaysIds(picks, pool, false, "2026-11-30"), fresh, "…and that is kept");
    assert.notDeepEqual(todaysIds(picks, pool, false, "2026-12-1"), fresh, "midnight draws anew");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
