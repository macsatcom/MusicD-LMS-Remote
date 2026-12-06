"use strict";
// A request that changes what plays makes the transport bar ask again at once (public/play-watch.js; the owner: "I hear
// it playing before the UI shows it"). The same table as Mallard's PlaybackChangeTest.kt.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }

const src = fs.readFileSync(path.join(__dirname, "..", "public", "play-watch.js"), "utf8");
let polled = 0;
const sent = [];
const ctx = {
  URL, location: { href: "http://musicd.local:3390/" },
  __pollTransport: () => { polled++; },
  fetch: async (input, init) => { sent.push(input); return { ok: !(init && init.body === "refuse") }; },
};
ctx.globalThis = ctx;
vm.runInNewContext(src, ctx);
const { changes } = ctx.PlayWatch;

const plays = ["/api/play", "/api/play-track", "/api/play-tracks", "/api/play-multi", "/api/play-from-here", "/api/play-unheard",
  "/api/playlist/play", "/api/playlist/play-track", "/api/qobuz/play", "/api/smart-picks/play", "/api/apps/act", "/api/tags/play",
  "/api/control", "/api/seek", "/api/radio", "/api/queue/remove", "/api/queue/move", "/api/queue/clear", "/api/queue/again", "/api/transfer-zone", "/api/pause-all",
  "/api/lms/player/aa%3Abb/mode", "/api/lms/player/aa%3Abb/power", "/api/play?zone=x"];
ok("every way of starting music changes what plays", plays.every(changes));
const others = ["/api/playlists/add", "/api/playlists/delete", "/api/volume", "/api/mute-all", "/api/favourites/toggle",
  "/api/lms/player/aa%3Abb/pref/digitalVolumeControl", "/api/lms/player/aa%3Abb/name", "/api/diagnostics/app", "/api/reindex"];
ok("a playlist edited, a volume or a setting changes nothing that plays", others.every((p) => !changes(p)));

(async () => {
  await ctx.fetch("/api/play", { method: "POST", body: "{}" });
  ok("a play the server accepted asks the bar again", polled === 1 && sent[0] === "/api/play");
  await ctx.fetch("http://musicd.local:3390/api/play-track", { method: "post", body: "{}" });
  ok("by its whole address too, whatever the method's case", polled === 2);
  await ctx.fetch("/api/play", { method: "POST", body: "refuse" });
  await ctx.fetch("/api/volume", { method: "POST", body: "{}" });
  await ctx.fetch("/api/zone-state?zone=aa");
  await ctx.fetch("/api/play");   // a GET of the same path
  ok("a refused play, a volume, and reads ask nothing", polled === 2 && sent.length === 6);
  console.log(`\n${pass}/${pass + fail} play-watch tests passed.`);
  process.exit(fail ? 1 : 0);
})();
