#!/usr/bin/env node
// @ts-check
// launcher.js — supervises index.js and applies in-app updates across restarts.
//
// Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
// Released under the MIT License. See the LICENSE file for details.
//
// This is the container's PID 1 (`npm start` runs it). It spawns index.js and
// watches its exit code. When index.js exits with code 75 it is asking to be
// updated/restarted: the launcher applies the staged build (overlaying files
// while the app is NOT running, so nothing replaces itself in place) and
// relaunches. Any other exit code stops the launcher too, so a genuine crash or
// a clean shutdown still propagates out to Docker. Run `npm run start:direct`
// to bypass the launcher (self-apply path; needs an external restart policy).

const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const updater = require("./lib/updater");

const DIR = __dirname;
const UPDATE_EXIT = 75;
let stopping = false;

function applyStagedIfReady() {
  const readyFile = path.join(DIR, ".update", "READY");
  if (!fs.existsSync(readyFile)) return;
  try {
    const info = JSON.parse(fs.readFileSync(readyFile, "utf8"));
    if (info && info.staged && fs.existsSync(info.staged)) {
      console.log("[launcher] applying staged update -> v" + (info.version || "?"));
      updater.applyStaged(info.staged, DIR, { log: (...a) => console.log("[launcher]", ...a) });
      console.log("[launcher] update applied.");
    }
  } catch (e) {
    console.error("[launcher] failed to apply staged update:", e.message);
  } finally {
    try { fs.rmSync(path.join(DIR, ".update"), { recursive: true, force: true }); } catch (e) {}
  }
}

// THE MOVE to Lyrion (bug-list item 70, Step 80): asked for (data/move-requested, lib/move-routes.js), it runs HERE, with
// the app stopped; once moved (data/moved.json) the app never starts again — this container only says where Mallard went
// (lib/retired.js) until its owner removes it.
const DATA = path.join(DIR, "data");
const say = (/** @type {any[]} */ ...a) => console.log("[launcher]", ...a);
function moved() { try { return JSON.parse(fs.readFileSync(path.join(DATA, "moved.json"), "utf8")); } catch (e) { return null; } }
function retire(/** @type {any} */ m) {
  const pkg = require("./package.json");
  // a stop ends it at once (the app's handlers, from before the move, would wait on a child that is gone)
  for (const sig of ["SIGINT", "SIGTERM"]) { process.removeAllListeners(sig); process.on(sig, () => process.exit(0)); }
  require("./lib/retired").serveRetired({ port: Number(process.env.PORT) || 3390, moved: m, version: pkg.version, app: "musicd-lms-remote", log: say });
}
async function moveIfAsked() {
  const asked = path.join(DATA, "move-requested");
  if (!fs.existsSync(asked)) return;
  fs.rmSync(asked, { force: true });
  say("moving to Lyrion…");
  try { await require("./lib/move").move({ dataDir: DATA, version: require("./package.json").version, log: say }); }
  catch (e) { say("the move failed:", /** @type {Error} */ (e).message); }
}
async function boot() {
  await moveIfAsked();
  const m = moved();
  if (m) return retire(m);
  start();
}

function start() {
  const child = spawn(process.execPath, [path.join(DIR, "index.js")], {
    cwd: DIR,
    stdio: "inherit",
    env: Object.assign({}, process.env, { RRA_VIA_LAUNCHER: "1" })
  });

  child.on("exit", (code, signal) => {
    if (stopping) return;
    if (code === UPDATE_EXIT) {
      console.log("[launcher] update requested; applying and restarting...");
      applyStagedIfReady();
      setTimeout(() => { boot().catch((e) => { say("boot:", e.message); start(); }); }, 500); // brief gap so the HTTP port is fully released
    } else {
      console.log("[launcher] index.js exited (code=" + code + ", signal=" + signal + "); stopping.");
      process.exit(code == null ? 0 : code);
    }
  });

  const forward = (sig) => { stopping = true; try { child.kill(sig); } catch (e) {} };
  process.on("SIGINT", () => forward("SIGINT"));
  process.on("SIGTERM", () => forward("SIGTERM"));
}

console.log("[launcher] starting MusicD LMS Remote (auto-update enabled)");
boot().catch((e) => { say("boot:", e.message); start(); });
