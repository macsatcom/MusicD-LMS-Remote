// @ts-check
"use strict";
/*
 * Test builds count ONE UP (owner, 5 Dec: "Each test build should increase by 1"; "test builds of the plugin should have a
 * tx so we aren't burning through release numbers"). Mallard's: .github/mallard-test-number.sh reads the published
 * mallard-test build's code (mallardBase*1000+N) and gives N+1 — never the workflow's run number, which every pull
 * request and cancelled run used up (t888 → t892 for one merge). The plugin's: lib/lmshelper.test.js holds 1.6.66t1, t2 ….
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const root = path.join(__dirname, "..");
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), "utf8");

const number = (/** @type {string[]} */ ...args) => {
  const r = spawnSync("bash", [path.join(root, ".github/mallard-test-number.sh"), ...args], { encoding: "utf8" });
  return { ok: r.status === 0, out: r.stdout.trim() };
};

test("Mallard: one up from the published test build of the same base, else 1", () => {
  assert.deepEqual(number("12", "12892"), { ok: true, out: "893" }, "t892 published: t893 next");
  assert.deepEqual(number("13", "12892"), { ok: true, out: "1" }, "a new base starts at 1");
  assert.deepEqual(number("12", ""), { ok: true, out: "1" }, "nothing published");
  assert.deepEqual(number("12"), { ok: true, out: "1" });
  assert.deepEqual(number("12", "11999"), { ok: true, out: "1" }, "the last release of the base before");
  const later = number("12", "13004");
  assert.equal(later.ok, false, "a later base out there: refused"); assert.match(later.out, /raise mallardBase/);
  assert.equal(number("12", "12999").ok, false, "the release's own code: no test build can follow it");
  assert.equal(number("12", "12998").ok, false, "998 builds: the base is spent");
});

test("the workflows count from what is published, never the run number", () => {
  const yml = read(".github/workflows/mallard.yml");
  assert.doesNotMatch(yml, /GITHUB_RUN_NUMBER|run_number/);
  assert.match(yml, /releases\/download\/mallard-test\/mallard\.json[\s\S]*"\$GITHUB_WORKSPACE\/\.github\/mallard-test-number\.sh" "\$BASE" "\$CODE"/, "from the repository's root: the job runs in android/");
  assert.match(yml, /echo "MALLARD_TEST_BUILD=\$n" >> "\$GITHUB_ENV"/);
  assert.match(yml, /push:\n\s+branches: \[dev, main\]/, "a work branch's pushes don't run it as well as its pull request");
  assert.match(read("android/app/build.gradle.kts"), /val mallardBase = \d+/, "what the step reads");
  const helper = read(".github/workflows/helper-test.yml");
  assert.match(helper, /node tools\/helper-pack\.js --test out "\$OLDV" "\$OLDS"/, "the plugin's next test build after what the channel holds");
  assert.doesNotMatch(helper, /raise it in install\.xml, Plugin\.pm and helper\.t \(Lyrion offers only a higher version\)/, "no version raised per change");
});
