// @ts-check
"use strict";
/*
 * Item 122: Mallard crashed as it opened ("Reading a state that was created after the snapshot was taken") because
 * PhoneNow's Compose state was first made on the lock screen poll's thread while a frame was being drawn. Every Kotlin
 * object that holds Compose state is now made on the main thread at start (MusicDApp's ComposeState.create), and the
 * one read from another thread (PhoneNow.zone) reads plain copies. :app builds only in CI, so this reads the sources.
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const DIR = path.join(__dirname, "..", "android", "app", "src", "main", "java", "com", "musicd", "mallard");
const STATE = /\bmutable(?:State|StateList|StateMap|IntState|LongState|FloatState|DoubleState)Of\b/;

/** @param {string} src @returns {string[]} names of top-level objects whose own properties are Compose state */
function stateObjects(src) {
  const out = [];
  const lines = src.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = /^(?:internal |private )?object (\w+)/.exec(lines[i]);
    if (!m) continue;
    let depth = 0;
    let found = false;
    for (let j = i; j < lines.length; j++) {
      const line = lines[j];
      if (depth === 1 && /^\s{4}(?:private |internal |@Volatile )*(?:val|var) /.test(line) && STATE.test(line)) found = true;
      depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
      if (j > i && depth <= 0) break;
      if (j === i && depth === 0) break;
    }
    if (found) out.push(m[1]);
  }
  return out;
}

/** @returns {string[]} the objects ComposeState.create names */
function created() {
  const src = fs.readFileSync(path.join(DIR, "MusicDApp.kt"), "utf8");
  const body = /object ComposeState \{[\s\S]*?listOf<Any>\(([\s\S]*?)\)/.exec(src);
  assert.ok(body, "MusicDApp.kt has ComposeState.create's list");
  assert.match(src, /super\.onCreate\(\)\s*\n\s*ComposeState\.create\(\)/, "made first thing in MusicDApp.onCreate");
  return body[1].split(",").map((s) => s.trim()).filter(Boolean);
}

test("every object holding Compose state is made on the main thread at start", () => {
  const listed = new Set(created());
  const holders = fs.readdirSync(DIR).filter((f) => f.endsWith(".kt"))
    .flatMap((f) => stateObjects(fs.readFileSync(path.join(DIR, f), "utf8")));
  assert.ok(holders.includes("PhoneNow") && holders.includes("LocalNow"), "the scan finds the state holders");
  const missing = holders.filter((o) => !listed.has(o));
  assert.deepStrictEqual(missing, [], "add these to ComposeState.create in MusicDApp.kt");
});

test("the lock screen's poll reads no Compose state from PhoneNow", () => {
  const src = fs.readFileSync(path.join(DIR, "PhoneNow.kt"), "utf8");
  const zone = /fun zone\([\s\S]*?\n {4}\}/.exec(src);
  assert.ok(zone, "PhoneNow.zone");
  assert.doesNotMatch(zone[0], /\b(?:own|playerId)\b(?!Now)/, "zone() reads ownNow/playerIdNow, never the state");
  assert.match(src, /set\(v\) \{ ownNow = v; ownState\.value = v \}/, "own's setter keeps the copy in step");
  assert.match(src, /set\(v\) \{ playerIdNow = v; playerIdState\.value = v \}/, "playerId's setter keeps the copy in step");
});
