"use strict";
// THE PHONE'S RELAY PLAYER IN THE PLUGIN SPEAKS SLIMPROTO AS THE SERVER'S DOES (bug-list item 70, Step 78c): the
// plugin's Slimproto.pm run over one table with lib/slimproto.js (lms-plugin/test/parity.pl runs the Perl). Frames are
// compared byte for byte (as latin1 text). Change one, change both.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { execFileSync } = require("child_process");
const sp = require("./slimproto");

/** The plugin's answers to [calls] ({ module, fn, args }). */
function perl(calls) {
  const out = execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 });
  return JSON.parse(out.toString("utf8"));
}
const bin = (/** @type {Buffer} */ b) => b.toString("latin1");
const call = (fn, ...args) => ({ module: "Slimproto", fn, args });

test("the player's frames are the same bytes: HELO, capabilities, STAT, DSCO, RESP, SETD", () => {
  const HELOS = [{ mac: "02:6d:0a:bc:de:f0", caps: sp.capabilities({ maxRate: 96000 }) }, { mac: "02:6D:01:02:03:04", caps: "x", reconnect: true, bytes: 5e9 + 7 },
    { mac: "02:6d:00:00:00:01", caps: "", bytes: 123456 }];
  assert.deepEqual(perl(HELOS.map((h) => call("helo", h))), HELOS.map((h) => bin(sp.helo(h))), "HELO");
  const RATES = [0, 1000, 44100, 96000, 192000, 384000.9, 10000000, undefined];
  assert.deepEqual(perl(RATES.map((r) => call("capabilities", { maxRate: r }))), RATES.map((r) => sp.capabilities({ maxRate: /** @type {any} */ (r) })), "capabilities");
  const STATS = [{ event: "STMt", jiffies: 12345, serverTs: 0xdeadbeef, bytes: 1 << 20, elapsedMs: 61234.7, streamSize: 2 << 20, streamFull: 1 << 20, outSize: 1 << 20, outFull: 1 << 19 },
    { event: "STMs", jiffies: 2 ** 32 + 5, elapsedMs: -5 }, { event: "STMd", jiffies: 0, bytes: 2 ** 33 + 99 }, { event: "STMf", jiffies: 1 }];
  assert.deepEqual(perl(STATS.map((s) => call("stat", s))), STATS.map((s) => bin(sp.stat(s))), "STAT");
  assert.deepEqual(perl([call("dsco", 0), call("dsco", 1), call("dsco"), call("resp", "HTTP/1.0 200 OK\r\nContent-Type: audio/flac\r\n\r\n"), call("setdName", "Ann’s phone"), call("setdName", "")]),
    [sp.dsco(0), sp.dsco(1), sp.dsco(), sp.resp("HTTP/1.0 200 OK\r\nContent-Type: audio/flac\r\n\r\n"), sp.setdName("Ann’s phone"), sp.setdName("")].map(bin), "DSCO, RESP, SETD");
  assert.deepEqual(perl([call("macBytes", "02:6d:zz:00:00:00"), call("macBytes", "02:6d:00:00:00"), call("macBytes", "02:6d:0A:0b:0c:0d")]),
    [null, null, bin(sp.macBytes("02:6d:0A:0b:0c:0d"))], "MACs");
  assert.throws(() => sp.macBytes("02:6d:zz:00:00:00"));
});

test("the server's frames are read the same: frames split across chunks, strm's fields, its MIME type", () => {
  /** A server→player frame. @param {string} op @param {Buffer} p */
  const srv = (op, p) => { const h = Buffer.alloc(2); h.writeUInt16BE(4 + p.length); return Buffer.concat([h, Buffer.from(op, "latin1"), p]); };
  const strm = (/** @type {string} */ cmd, /** @type {string} */ fmt, /** @type {string} */ req, o = {}) => {
    const p = Buffer.alloc(24);
    p.write(cmd, 0, "latin1"); p.write(o.auto || "1", 1, "latin1"); p.write(fmt, 2, "latin1"); p.write(o.size || "?", 3, "latin1"); p.write("?", 4, "latin1"); p.write("?", 5, "latin1"); p.write(o.endian || "?", 6, "latin1");
    p[7] = 255; p[9] = 10; p.write("0", 10, "latin1"); p[11] = 0x40; p[12] = 5;
    p.writeUInt32BE(o.gain || 0, 14); p.writeUInt16BE(9000, 18); p.writeUInt32BE(o.ip || 0, 20);
    return Buffer.concat([p, Buffer.from(req, "latin1")]);
  };
  const S = [strm("s", "f", "GET /stream.mp3?player=02:6d:0a:bc:de:f0 HTTP/1.0\r\n\r\n", { gain: 0x8000, ip: 0x7f000001 }), strm("t", "m", "", { gain: 0xfeedface }),
    strm("s", "f", "x", { size: "o" }), strm("s", "p", "GET / HTTP/1.0\r\n\r\n", { auto: "0", endian: "1" }), strm("q", "?", "")];
  const bytes = Buffer.concat([...S.map((p) => srv("strm", p)), srv("audg", Buffer.alloc(18)), srv("setd", Buffer.from([0]))]);
  const js = [];
  const rd = sp.frameReader((op, p) => js.push([op, bin(p)]));
  for (let i = 0; i < bytes.length; i += 7) rd(bytes.subarray(i, i + 7));
  assert.deepEqual(perl([call("frames", bin(bytes))])[0], js, "frames");
  assert.deepEqual(perl(S.map((p) => call("parseStrm", bin(p)))), S.map((p) => { const { replayGainRaw: _raw, ...r } = sp.parseStrm(p); return r; }), "strm's fields");
  assert.deepEqual(perl([call("parseStrm", "short")]), [null], "a strm too short");
  assert.throws(() => sp.parseStrm(Buffer.from("short")));
  const F = [["f"], ["f", "o"], ["l"], ["o"], ["u"], ["m"], ["a"], ["p"], ["d"], ["?"]];
  assert.deepEqual(perl(F.map((a) => call("mimeFor", ...a))), F.map((a) => sp.mimeFor(a[0], a[1])), "MIME types");
  assert.deepEqual(perl([call("typeFor", "f"), call("typeFor", "f", "o"), call("typeFor", "l"), call("typeFor", "p", "?", "RIFF...."), call("typeFor", "p", "?", "FORM...."), call("typeFor", "d")]),
    ["flc", "ogg", "alc", "wav", "aif", null], "Lyrion's content types, for Opus");
});

test("a phone's player id is made the same: macFor, isPhonePlayer", () => {
  const { macFor, isPhonePlayer } = require("./phoneplayers");
  const DEVS = ["a1b2c3d4", "pixel-8.pro_01", "0000", "x".repeat(80)];
  assert.deepEqual(perl(DEVS.map((d) => ({ module: "Phones", fn: "macFor", args: [d] }))), DEVS.map(macFor), "macFor");
  const IDS = ["02:6d:0a:bc:de:f0", "02:6D:00:00:00:00", "00:04:20:12:34:56", "", null];
  assert.deepEqual(perl(IDS.map((i) => ({ module: "Phones", fn: "isPhonePlayer", args: [i] }))), IDS.map((i) => (isPhonePlayer(/** @type {any} */ (i)) ? 1 : 0)), "isPhonePlayer");
});

test("the tailnet's way in judges callers as the server does: Tailscale's ranges, the forwarded caller", () => {
  const { tailnetRange, tailnetCaller } = require("./tailscale-routes");
  const IPS = ["100.64.0.1", "100.127.255.255", "100.128.0.1", "100.63.255.255", "::ffff:100.100.1.1", "fd7a:115c:a1e0::5", "FD7A:115C:A1E0:AB::1", "fd7a:115c:a1e1::1", "192.168.1.5", "", "junk"];
  assert.deepEqual(perl(IPS.map((i) => ({ module: "Listener", fn: "tailnetRange", args: [i] }))), IPS.map((i) => (tailnetRange(i) ? 1 : 0)), "tailnetRange");
  const XFF = ["100.101.1.1", "1.2.3.4, 100.101.1.1", " 9.9.9.9 ,  ::FFFF:100.64.1.2 ", "", "a,,", "FD7A:115C:A1E0::9"];
  assert.deepEqual(perl(XFF.map((x) => ({ module: "Listener", fn: "lastForwarded", args: [x] }))), XFF.map((x) => tailnetCaller({ headers: { "x-forwarded-for": x } })), "the caller");
});

test("only the app's own paths come in over the tailnet (never Lyrion's pages, settings, JSON-RPC or file downloads)", () => {
  const PATHS = { "/api/status": 1, "/mallard/api/zones": 1, "/api/phone/events": 1, "/music/1234/cover_300x300_o.jpg": 1, "/music/1234/cover.jpg": 1,
    "/imageproxy/https%3A%2F%2Fx/image.jpg": 1, "/music/1234/download": 0, "/jsonrpc.js": 0, "/cometd": 0, "/settings/index.html": 0, "/": 0,
    "/material/": 0, "/plugins/x.html": 0, "/api/../settings/index.html": 0, "/api//x": 0, "/api/a%2F..%2Fb": 0, "/api/a\\b": 0, "/stream.mp3": 0,
    "/mallard/": 0, "api/status": 0, "/apis": 0 };
  const got = perl(Object.keys(PATHS).map((p) => ({ module: "Listener", fn: "allowed", args: [p] })));
  assert.deepEqual(Object.fromEntries(Object.keys(PATHS).map((p, i) => [p, got[i]])), PATHS);
});
