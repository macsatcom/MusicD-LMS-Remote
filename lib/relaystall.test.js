"use strict";
// This phone when Lyrion sends it no audio (owner, bug-list item 53). The relay against a stand-in LMS whose stream
// connection is accepted and then silent — what the owner's Lyrion did after two quick restarts — and the recovery's
// choices (lib/relayrecover.js), from LMS's own source: never report the stalled track to LMS (STMn/DSCO≠0 make it SKIP,
// STMd makes it think the track was delivered); check that LMS takes a NEW connection; ask for the track afresh, twice
// at most; else tell the phone.
process.env.RELAY_STALL_MS = "400";
const net = require("net");
const http = require("http");
const { makeRelayPlayer } = require("./relayplayer");
const { makeRecovery, probe, SAY_NO_ACCEPT, SAY_NO_AUDIO, WAITS_MS } = require("./relayrecover");
const { macFor } = require("./phoneplayers");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = { info() {}, warn() {}, debug() {} };
setTimeout(() => { console.log("  [FAIL] timed out"); process.exit(1); }, 30000);

function strm(cmd, o = {}) {
  const p = Buffer.alloc(24);
  p.write(cmd, 0); p.write("1", 1); p.write("f", 2); p.write("????", 3); p[7] = 1; p.write("0", 10);
  p.writeUInt16BE(o.port || 0, 18);
  const body = Buffer.concat([p, Buffer.from(o.request || "", "latin1")]);
  const head = Buffer.alloc(6); head.writeUInt16BE(body.length + 4, 0); head.write("strm", 2);
  return Buffer.concat([head, body]);
}

(async () => {
  // ---- the relay: a stream accepted and never answered
  const held = [];
  const silent = net.createServer((c) => { held.push(c); });   // takes the connection, reads nothing, sends nothing
  await new Promise((r) => silent.listen(0, "127.0.0.1", r));
  let conn = null; const events = [];
  const lms = net.createServer((c) => {
    conn = c; let buf = Buffer.alloc(0);
    c.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 8) {
        const op = buf.toString("latin1", 0, 4), len = buf.readUInt32BE(4);
        if (buf.length < 8 + len) break;
        const p = buf.subarray(8, 8 + len); buf = buf.subarray(8 + len);
        events.push(op === "STAT" ? p.toString("latin1", 0, 4) : op);
      }
    });
  });
  await new Promise((r) => lms.listen(0, "127.0.0.1", r));
  const told = [], stalls = [];
  const relay = makeRelayPlayer({ host: "127.0.0.1", port: lms.address().port, mac: macFor("stall-test"), name: "Pixel 8", maxRate: 96000, log,
    send: (e) => told.push(e), stalled: (n) => stalls.push(n) });
  relay.start();
  await wait(200);
  conn.write(strm("s", { port: silent.address().port, request: "GET /stream.mp3?player=x HTTP/1.0\r\n\r\n" }));
  await wait(150);
  ok("the stream connects (STMc) and the phone is given the track", events.includes("STMc") && told.some((e) => e.cmd === "add" && e.seq === 1));
  ok("before the phone starts it, Now playing has no form to show", relay.nowPlaying() === null);
  relay.item(1, "opus");   // the phone asks for it as Opus
  ok("…asked for as Opus, Now playing says Opus at once (not the file's bit-perfect format)", relay.nowPlaying() && relay.nowPlaying().form === "opus");
  await wait(500);
  ok("no audio in the stall time: the recovery is called for it", stalls.join() === "1");
  ok("…and LMS is told nothing about it: no DSCO, no STMd (delivered), no STMn (skip)", !events.includes("DSCO") && !events.includes("STMd") && !events.includes("STMn"));
  relay.phoneEvent({ ev: "failed", seq: 1, ms: 0 });   // the phone gives up on the empty track
  await wait(100);
  ok("the phone's failing on it sends no STMn either (LMS would skip the track)", !events.includes("STMn"));
  relay.stop(); lms.close(); silent.close(); for (const c of held) c.destroy();

  // ---- the recovery's choices
  const said = [], sent = [], slept = [];
  let mode = "play";
  const fakeLms = { cfg: { host: "h", port: 9000 }, request: async (mac, cmd) => { sent.push(cmd.join(" ")); return cmd[0] === "mode" ? { _mode: mode } : cmd[2] === "?" ? { _index: "4" } : {}; } };
  let answers = false;
  const rec = makeRecovery({ lms: () => fakeLms, log, say: (m, t) => said.push(t), probe: async () => answers, sleep: async (ms) => { slept.push(ms); } });
  await rec.stalled("aa");
  ok("LMS takes no new connection: asked again at 2, 4, 8, 16 s, then the phone is told to restart Lyrion",
    slept.join() === WAITS_MS.filter(Boolean).join() && said.join() === SAY_NO_ACCEPT && sent.length === 0);
  answers = true; said.length = 0;
  await rec.stalled("aa");
  ok("LMS answers: the track it is on asked for afresh (still playing? then playlist index ?, then playlist index 4)", sent.join(" | ") === "mode ? | playlist index ? | playlist index 4" && !said.length);
  await rec.stalled("aa");
  await rec.stalled("aa");
  ok("…at most twice in an episode; then the phone is told, and nothing skips", sent.filter((x) => x === "playlist index 4").length === 2 && said.join() === SAY_NO_AUDIO);
  {   // item 60: `playlist index` always PLAYS — never for a player paused or stopped since
    sent.length = 0; said.length = 0; mode = "pause";
    const rec2 = makeRecovery({ lms: () => fakeLms, log, say: (m, t) => said.push(t), probe: async () => true, sleep: async () => {} });
    await rec2.stalled("bb");
    ok("paused meanwhile: not started again (nothing played, nothing said)", sent.join(" | ") === "mode ?" && !said.length);
    mode = "play";
  }

  // ---- the probe: a NEW connection, answered or not
  const good = http.createServer((q, r) => { r.writeHead(200); r.end("{}"); });
  const mute = net.createServer(() => {});   // accepts, never answers (the backlog LMS didn't read)
  await new Promise((r) => good.listen(0, "127.0.0.1", r));
  await new Promise((r) => mute.listen(0, "127.0.0.1", r));
  ok("the probe: an answering LMS is true", await probe({ host: "127.0.0.1", port: good.address().port }, 1000));
  ok("…one that takes the connection and says nothing is false, within its time", !(await probe({ host: "127.0.0.1", port: mute.address().port }, 300)));
  good.close(); mute.close();

  console.log(`\n${pass}/${pass + fail} relay stall tests passed.`);
  process.exit(fail ? 1 : 0);
})();
