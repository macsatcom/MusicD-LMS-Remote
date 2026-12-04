"use strict";
// THE PLUGIN'S OWN OPUS ENCODER IS THE CI'S, BYTE FOR BYTE (bug-list item 70, Step 78; owner: "the plugin will have to bring
// Opus support as LMS does not … I want it in the plugin, that's the whole idea"). The binaries under
// lms-plugin/MallardHelper/Bin/<Lyrion's arch>/ are taken from a run of .github/workflows/opusenc.yml (tools/opusenc/BUILT
// names it) and never built by hand: each must match that run's own manifest (tools/opusenc/opusenc.sha256), every
// platform Lyrion runs on must be there, and the packed plugin carries them executable.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const BIN = path.join(ROOT, "lms-plugin", "MallardHelper", "Bin");
/** Lyrion's own names for its platforms' Bin folders (Slim::Utils::OS initSearchPath; $^O for macOS). */
/** Each one's opusenc and, beside it, mallarddsp (item 184: the 64-bit float headroom and resampling before it). */
const ARCHES = ["MSWin32-x64-multi-thread/mallarddsp.exe", "MSWin32-x64-multi-thread/opusenc.exe", "aarch64-linux/mallarddsp", "aarch64-linux/opusenc",
  "arm-linux/mallarddsp", "arm-linux/opusenc", "armhf-linux/mallarddsp", "armhf-linux/opusenc", "darwin/mallarddsp", "darwin/opusenc",
  "i386-linux/mallarddsp", "i386-linux/opusenc", "x86_64-linux/mallarddsp", "x86_64-linux/opusenc"];

const manifest = () => fs.readFileSync(path.join(ROOT, "tools", "opusenc", "opusenc.sha256"), "utf8").trim().split("\n")
  .map((l) => /^([0-9a-f]{64}) {2}(.+)$/.exec(l)).map((m) => (m ? { sha: m[1], file: m[2] } : null));

test("every platform Lyrion runs on has its opusenc and mallarddsp, and nothing else is in Bin/", () => {
  const m = manifest();
  assert.ok(m.every(Boolean), "every manifest line is `sha256  path`");
  assert.deepEqual(m.map((e) => e.file).sort(), ARCHES);
  const onDisk = [];
  const walk = (d, rel) => { for (const n of fs.readdirSync(d).sort()) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p, rel + n + "/"); else onDisk.push(rel + n); } };
  walk(BIN, "");
  assert.deepEqual(onDisk.sort(), ARCHES);
});

test("each one is the CI run's, byte for byte, and the run is this repository's opusenc workflow", () => {
  for (const e of manifest()) {
    const got = crypto.createHash("sha256").update(fs.readFileSync(path.join(BIN, e.file))).digest("hex");
    assert.equal(got, e.sha, e.file);
  }
  const built = fs.readFileSync(path.join(ROOT, "tools", "opusenc", "BUILT"), "utf8");
  assert.match(built, /^run https:\/\/github\.com\/meltface-80\/MusicD-LMS-Remote\/actions\/runs\/\d+ \(commit [0-9a-f]{40}\)\n?$/);
});

test("the packed plugin carries them, executable", () => {
  const z = require("./lmshelper").pack().zip;
  const sig = Buffer.from([0x50, 0x4b, 0x01, 0x02]);
  const ents = new Map();
  for (let i = z.indexOf(sig); i >= 0; i = z.indexOf(sig, i + 4)) ents.set(z.toString("utf8", i + 46, i + 46 + z.readUInt16LE(i + 28)), z.readUInt32LE(i + 38) >>> 16);
  for (const a of ARCHES) assert.equal(ents.get("MallardHelper/Bin/" + a), 0o100755, a);
});
