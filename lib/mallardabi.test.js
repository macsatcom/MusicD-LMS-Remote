// @ts-check
"use strict";
/*
 * Mallard installs on 32-bit ARM too (owner, 5 Dec, item 213: "I tried to sideload install mallard app on a fire TV stick
 * … it failed to install"). Fire TV Sticks run 32-bit apps only (armeabi-v7a), and Android refuses an APK whose native
 * code has nothing for the device's ABI: the APK carried arm64-v8a alone. Now both, and mallard.yml fails a build whose
 * APK lacks either one's libraries. The phone's Tailscale engine stays arm64's (Go links android/arm only through the
 * NDK; a TV never goes away from home), and the app says so where it would be used.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), "utf8");

test("the APK carries native code for 64-bit and 32-bit ARM", () => {
  const gradle = read("android/app/build.gradle.kts");
  const m = /ndk \{ abiFilters \+= listOf\(([^)]*)\) \}/.exec(gradle);
  assert.ok(m, "abiFilters as a list");
  assert.deepEqual(m[1].split(",").map((s) => s.trim().replace(/"/g, "")).sort(), ["arm64-v8a", "armeabi-v7a"]);
  assert.doesNotMatch(gradle, /splits\s*\{/, "one APK for every device: mallard.json names one file");
});

test("CI refuses an APK missing either ABI's libraries; the engine is arm64's alone", () => {
  const yml = read(".github/workflows/mallard.yml");
  for (const lib of ["arm64-v8a/libopusV2JNI.so", "arm64-v8a/libmallardusb.so", "arm64-v8a/libmusicdnet.so", "armeabi-v7a/libopusV2JNI.so", "armeabi-v7a/libmallardusb.so"])
    assert.ok(yml.includes(lib), lib);
  assert.match(yml, /unzip -l "\$APK" "lib\/\$lib" > \/dev\/null \|\| \{ echo "::error::lib\/\$lib is missing from the APK"; exit 1; \}/);
  assert.match(yml, /GOOS=android GOARCH=arm64 CGO_ENABLED=0 go build/);
  assert.doesNotMatch(yml, /jniLibs\/armeabi-v7a/, "no engine for 32-bit");
  assert.match(read("android/app/src/main/java/com/musicd/mallard/SettingsAwayPhone.kt"), /if \(!installed\) \{ SetupNote\("Tailscale for this phone isn't in this build: it needs a 64-bit phone\."/,
    "where it would be used, the app says why it isn't there");
});
