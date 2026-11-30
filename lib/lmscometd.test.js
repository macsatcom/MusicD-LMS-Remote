"use strict";
// Lyrion's push channel (lib/lmscometd.js, bug-list item 59) against a stand-in /cometd that answers as Cometd.pm does:
// a handshake's clientId, subscriptions whose response channel carries it, a long-poll held until something happens, and
// "invalid clientId" (re-handshake) once it has forgotten the session — as after Lyrion restarts.
const http = require("http");
const { makeCometd } = require("./lmscometd");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const log = { info() {}, warn() {}, debug() {} };
const until = async (cond, ms = 3000) => { const end = Date.now() + ms; while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 10)); return cond(); };
setTimeout(() => { console.log("  [FAIL] timed out"); process.exit(1); }, 20000).unref();

(async () => {
  let n = 0, clients = new Set(), up = true;
  const subs = [], unsubs = [];
  /** @type {any[]} */ let queue = [];
  /** @type {any} */ let held = null;
  const flush = () => { if (held && queue.length) { const { res, first } = held; held = null; res.end(JSON.stringify([first, ...queue.splice(0)])); } };
  const lms = http.createServer((req, res) => {
    let b = ""; req.on("data", (d) => b += d); req.on("end", () => {
      if (!up) { res.statusCode = 503; return res.end(); }
      const msgs = JSON.parse(b), out = [];
      for (const m of msgs) {
        if (m.channel === "/meta/handshake") { const id = (++n).toString(16).padStart(8, "0"); clients.add(id); out.push({ channel: "/meta/handshake", clientId: id, successful: true }); continue; }
        if (!clients.has(m.clientId)) { out.push({ channel: m.channel, successful: false, error: "invalid clientId", advice: { reconnect: "handshake" } }); continue; }
        if (m.channel === "/slim/subscribe") { subs.push(m); out.push({ channel: "/slim/subscribe", successful: true, id: m.id }); continue; }
        if (m.channel === "/slim/unsubscribe") { unsubs.push(m.data.unsubscribe); out.push({ channel: "/slim/unsubscribe", successful: true, id: m.id }); continue; }
        if (m.channel === "/meta/connect") { held = { res, first: { channel: "/meta/connect", clientId: m.clientId, successful: true } }; flush(); return; }
      }
      res.end(JSON.stringify(out));
    });
  });
  await new Promise((r) => lms.listen(0, "127.0.0.1", r));
  const push = (m) => { queue.push(m); flush(); };

  const got = { server: [], player: [], events: [], live: [] };
  const c = makeCometd({ target: () => ({ host: "127.0.0.1", port: lms.address().port }), log, wait: (ms) => new Promise((r) => setTimeout(r, 20)),
    onServer: (d) => got.server.push(d), onPlayer: (id, d) => got.player.push([id, d]), onEvent: (w) => got.events.push(w.join(" ")), onLive: (v) => got.live.push(v) });
  c.players(["aa:bb:cc:dd:ee:01"]);
  c.start();
  ok("a session: handshake, then the server's status, LMS's notifications and the player's status, on channels carrying its id",
    await until(() => subs.length === 3) && subs.every((s) => s.data.response.startsWith("/00000001/slim/") && s.id)
    && JSON.stringify(subs[0].data.request) === JSON.stringify(["", ["serverstatus", 0, 50, "subscribe:60"]])
    && JSON.stringify(subs[1].data.request) === JSON.stringify(["", ["rescan", "library", "prefset", "client"]])
    && JSON.stringify(subs[2].data.request[0]) === '"aa:bb:cc:dd:ee:01"' && subs[2].data.request[1].includes("subscribe:0"));
  ok("…and it is live once the long-poll is held", await until(() => c.live && held !== null));

  push({ channel: "/00000001/slim/playerstatus/aa:bb:cc:dd:ee:01", data: { mode: "play", time: 3 } });
  push({ channel: "/00000001/slim/events", data: ["aa:bb:cc:dd:ee:01", "prefset", "plugin.state", "MallardHelper", "needs-install"] });
  push({ channel: "/00000001/slim/serverstatus", data: { lastscan: "1700000001", "player count": 1 } });
  ok("pushes reach their hooks: a player's status, a notification, the server's status",
    await until(() => got.player.length && got.events.length && got.server.length) && got.player[0][0] === "aa:bb:cc:dd:ee:01" && got.player[0][1].mode === "play"
    && got.events[0] === "aa:bb:cc:dd:ee:01 prefset plugin.state MallardHelper needs-install" && got.server[0].lastscan === "1700000001");
  push({ channel: "/99999999/slim/serverstatus", data: { lastscan: "x" } });
  await new Promise((r) => setTimeout(r, 50));
  ok("another session's channel is not ours", got.server.length === 1);

  c.players(["aa:bb:cc:dd:ee:02"]);
  ok("players changed: the new one subscribed, the old one unsubscribed", await until(() => subs.length === 4 && unsubs.length === 1)
    && subs[3].data.response === "/00000001/slim/playerstatus/aa:bb:cc:dd:ee:02" && unsubs[0] === "/00000001/slim/playerstatus/aa:bb:cc:dd:ee:01");

  // Lyrion restarts: it forgets the session, so the next poll is told to handshake again — and everything is asked again.
  clients = new Set();
  push({ channel: "/00000001/slim/serverstatus", data: {} });
  ok("Lyrion forgot the session: a new handshake, every subscription asked again (with the current players)",
    await until(() => subs.length === 7) && subs.slice(4).every((s) => s.data.response.startsWith("/00000002/slim/")) && subs[6].data.response.endsWith("aa:bb:cc:dd:ee:02"));

  // Lyrion away: not live, tried again, back when it answers.
  up = false; if (held) { held.res.destroy(); held = null; }
  ok("Lyrion gone: not live", await until(() => !c.live));
  up = true;
  ok("…and back: live again", await until(() => c.live, 5000) && got.live.join() === "true,false,true");

  c.stop(); if (held) held.res.end("[]"); lms.close();
  console.log(`\n${pass}/${pass + fail} Cometd tests passed.`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
