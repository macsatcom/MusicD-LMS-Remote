"use strict";
// Qobuz's and TIDAL's tracks kept ahead on the phone (lib/phonestreams.js through lib/phonefiles.js, bug-list item 59),
// against a stand-in LMS (its queue with qobuz:// and tidal:// rows, Mallard helper's `mallard stream`) and a stand-in
// service (signed addresses that expire). Pinned: listed ahead only with the helper; fetched with the phone's own player;
// the stream passed through untouched with Range; an expired address asked again once; an id never seen in a phone's
// queue never fetched; its Opus made from the stream.
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const express = require("express");
const { makePhoneFiles } = require("./phonefiles");
const { makePhoneStreams, streamOf, isStreamId } = require("./phonestreams");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const log = { info() {}, warn() {}, debug() {} };
setTimeout(() => { console.log("  [FAIL] timed out"); process.exit(1); }, 30000).unref();

(async () => {
  ok("ids from LMS's addresses: Qobuz's and TIDAL's, nothing else",
    streamOf({ url: "qobuz://123456.flac" }).id === "qobuz-123456" && streamOf({ url: "tidal://77.flc" }).id === "tidal-77" && streamOf({ url: "wimp://78" }).id === "tidal-78"
    && streamOf({ url: "file:///m/a.flac" }) === null && streamOf({ url: "spotify://track:1" }) === null && streamOf({}) === null);
  ok("…and only those are ours", isStreamId("qobuz-1") && isStreamId("tidal-2") && !isStreamId("qobuz-x") && !isStreamId("../qobuz-1") && !isStreamId("12"));

  // The service: its signed address works while its signature is the newest one handed out.
  const bytes = { 123456: crypto.randomBytes(120000), 77: crypto.randomBytes(80000) };
  let sig = 0;
  const cdn = http.createServer((req, res) => {
    const m = /^\/stream\/(\d+)\?sig=(\d+)$/.exec(req.url);
    const body = m && bytes[m[1]];
    if (!body) { res.statusCode = 404; return res.end(); }
    if (Number(m[2]) !== sig) { res.statusCode = 403; return res.end(); }   // expired
    const r = /^bytes=(\d+)-$/.exec(req.headers.range || "");
    if (r) { const from = Number(r[1]); res.writeHead(206, { "Content-Type": "audio/flac", "Content-Range": `bytes ${from}-${body.length - 1}/${body.length}`, "Content-Length": body.length - from }); return res.end(body.subarray(from)); }
    res.writeHead(200, { "Content-Type": "audio/flac", "Content-Length": body.length, "Accept-Ranges": "bytes" }); res.end(body);
  });
  await new Promise((r) => cdn.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${cdn.address().port}`;

  // LMS: the phone's queue, and the helper (switched on below).
  let helper = false;
  const asked = [];
  const queue = [{ id: -3, remote: 1, url: "qobuz://123456.flac" }, { id: 54256, url: "qobuz://123456.flac" }, { id: -4, remote: 1, url: "tidal://77.flc" }, { id: 12, url: "file:///m/b.flac" }];
  const lms = { cfg: { host: "127.0.0.1", port: 1 }, request: async (pid, cmd) => {
    if (cmd[0] === "can") return { _can: helper ? 1 : 0 };
    if (cmd[0] === "mallard" && cmd[1] === "stream") {
      asked.push(pid + " " + cmd[2]);
      const id = /(\d+)/.exec(cmd[2])[1];
      sig++;
      return { service: "qobuz", track_id: id, stream_url: `${base}/stream/${id}?sig=${sig}`, mime: "audio/flac" };
    }
    if (cmd[0] === "status") return { time: 0.2, playlist_loop: queue.slice(0, Number(cmd[2])) };
    return {};
  } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "phonestreams-"));
  // A stand-in ffmpeg: fetches its -i address and writes "OPUS:" and the bytes.
  const ff = path.join(dir, "ffmpeg");
  fs.writeFileSync(ff, `#!${process.execPath}\nconst a = process.argv.slice(2), u = a[a.indexOf("-i") + 1];
require("http").get(u, { agent: false }, (r) => { process.stdout.write("OPUS:"); r.pipe(process.stdout); });\n`, { mode: 0o755 });
  const streams = makePhoneStreams({ lms: () => lms, log, helper: () => ({ installed: async () => helper }) });
  const f = makePhoneFiles({ lms: () => lms, dir: path.join(dir, "opus"), log, ffmpeg: ff, musicDir: path.join(dir, "no-mount"), streams });

  ok("without Mallard helper: the queue ahead is the library's own, as before", (await f.ahead("02:6d:aa", 4)).map((t) => t.id).join() === "12");
  helper = true;
  ok("with it: Qobuz's and TIDAL's too, in play order, each once", (await f.ahead("02:6d:aa", 4)).map((t) => t.id).join() === "qobuz-123456,tidal-77,12");
  ok("…and LMS's streaming track as it starts is named the same (gapless: the next)", (await f.identify("02:6d:aa", false)) === "qobuz-123456");

  const app = express();
  app.get("/file", (req, res) => f.serve(req, res, String(req.query.id), req.query.q));
  const srv = await new Promise((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const get = (p, headers = {}) => new Promise((resolve) => http.get({ host: "127.0.0.1", port: srv.address().port, path: p, headers }, (res) => {
    const parts = []; res.on("data", (d) => parts.push(d)); res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
  }));

  const whole = await get("/file?id=qobuz-123456");
  ok("the stream itself, untouched, asked with the phone's own player", whole.status === 200 && whole.body.equals(bytes[123456]) && whole.headers["content-type"] === "audio/flac"
    && asked[0] === "02:6d:aa url:qobuz://123456.flac");
  const part = await get("/file?id=qobuz-123456", { Range: "bytes=5000-" });
  ok("…Range passed through (a resumed fetch), the address kept a while", part.status === 206 && part.body.equals(bytes[123456].subarray(5000)) && asked.length === 1);
  sig += 10;   // the service's address has expired
  const later = await get("/file?id=qobuz-123456", { Range: "bytes=100-" });
  ok("an expired address: asked again once, and the track still comes", later.status === 206 && later.body.equals(bytes[123456].subarray(100)) && asked.length === 2);

  const n = asked.length;
  const stranger = await get("/file?id=qobuz-999999");
  ok("an id never seen in a phone's queue: not fetched (503), nothing asked of the account", stranger.status === 503 && asked.length === n);
  ok("a bad id: 400", (await get("/file?id=qobuz-1/../12")).status === 400);

  const o = await get("/file?id=tidal-77&q=opus");
  ok("away with Opus: its Opus, made here from the stream", o.status === 200 && o.headers["content-type"].startsWith("audio/ogg") && o.body.equals(Buffer.concat([Buffer.from("OPUS:"), bytes[77]])));
  ok("…kept as a file's Opus is", fs.existsSync(path.join(dir, "opus", "tidal-77.ogg")));

  helper = false;
  const off = makePhoneFiles({ lms: () => lms, dir: path.join(dir, "opus2"), log, ffmpeg: ff, streams: makePhoneStreams({ lms: () => lms, log, helper: () => ({ installed: async () => false }) }) });
  ok("the helper gone: a streaming track is the player's bytes again (no id)", (await off.identify("02:6d:aa", false)) === null);

  srv.close(); cdn.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\n${pass}/${pass + fail} phone stream tests passed.`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
