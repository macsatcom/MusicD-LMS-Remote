// @ts-check
"use strict";
/*
 * slimproto.js — the PLAYER side of Lyrion's Slimproto, as bytes (for lib/relayplayer.js, the bit-perfect relay).
 * Verified against squeezelite's slimproto.c/.h and LMS 9.2's Slim/Networking/Slimproto.pm + Slim/Player/Squeezebox.pm.
 *
 * Player → server: op(4) len(u32 BE) payload.   Server → player: len(u16 BE, counting op and payload) op(4) payload.
 */

/** A player→server frame. @param {string} op @param {Buffer} payload */
function frame(op, payload) {
  const head = Buffer.alloc(8);
  head.write(op, 0, 4, "latin1");
  head.writeUInt32BE(payload.length, 4);
  return Buffer.concat([head, payload]);
}

/** "02:6d:…" → its six bytes. @param {string} mac */
function macBytes(mac) {
  // checked BEFORE Buffer.from, which turns a NaN into 0 (so "zz" used to pass as 00)
  const parts = String(mac).split(":").map((x) => (/^[0-9a-f]{1,2}$/i.test(x) ? parseInt(x, 16) : NaN));
  if (parts.length !== 6 || parts.some((x) => Number.isNaN(x))) throw new Error("bad MAC: " + mac);
  return Buffer.from(parts);
}

/**
 * HELO: device id 12 (SqueezePlay, as squeezelite), revision 0, the MAC, then the capabilities. [reconnect] sets the
 * wlan field's 0x4000 (squeezelite's reconnect flag), so LMS carries on with the player as it was.
 * @param {{ mac: string, caps: string, reconnect?: boolean, bytes?: number }} o
 */
function helo(o) {
  const p = Buffer.alloc(36);
  p.writeUInt8(12, 0);
  p.writeUInt8(0, 1);
  macBytes(o.mac).copy(p, 2);
  // uuid (16 bytes) zero
  p.writeUInt16BE(o.reconnect ? 0x4000 : 0, 24);
  const bytes = BigInt(Math.max(0, Math.floor(o.bytes || 0)));
  p.writeUInt32BE(Number(bytes >> 32n), 26);
  p.writeUInt32BE(Number(bytes & 0xffffffffn), 30);
  p.write("en", 34, 2, "latin1");
  return frame("HELO", Buffer.concat([p, Buffer.from(o.caps, "latin1")]));
}

/**
 * The capabilities string. FORMAT ORDER MATTERS: LMS tries a file against the player's formats in this order and the
 * first rule that exists wins, so with `flc` first every WAV/ALAC file would be re-encoded; in this order each of
 * flac, wav, alac, ogg, opus and mp3 meets its own `X X * * -` passthrough (convert.conf). [maxRate] is the highest
 * rate the phone takes: above it LMS resamples.
 * @param {{ maxRate: number, name?: string }} o
 */
function capabilities(o) {
  const rate = Math.max(44100, Math.min(768000, Math.floor(o.maxRate || 192000)));
  return `Model=mallard,ModelName=Mallard,Firmware=1,MaxSampleRate=${rate},HasDigitalOut=1,AccuratePlayPoints=1,wav,alc,ogg,ops,flc,mp3,aif,pcm`;
}

/**
 * STAT: [event] (STMc, STMs, STMt, …) with the player's state. [elapsedMs] is time played since THIS stream's first
 * sample (LMS adds the seek offset itself); [jiffies] the player's millisecond clock; [serverTs] echoed back raw.
 * @param {{ event: string, elapsedMs?: number, jiffies: number, serverTs?: number, bytes?: number,
 *   streamSize?: number, streamFull?: number, outSize?: number, outFull?: number }} s
 */
function stat(s) {
  const p = Buffer.alloc(53);
  p.write(s.event, 0, 4, "latin1");
  // num_crlf, mas_initialized, mas_mode: 0
  p.writeUInt32BE((s.streamSize || 0) >>> 0, 7);
  p.writeUInt32BE((s.streamFull || 0) >>> 0, 11);
  const bytes = BigInt(Math.max(0, Math.floor(s.bytes || 0)));
  p.writeUInt32BE(Number(bytes >> 32n), 15);
  p.writeUInt32BE(Number(bytes & 0xffffffffn), 19);
  p.writeUInt16BE(0xffff, 23);                       // signal strength: wired
  p.writeUInt32BE(s.jiffies >>> 0, 25);
  p.writeUInt32BE((s.outSize || 0) >>> 0, 29);
  p.writeUInt32BE((s.outFull || 0) >>> 0, 33);
  const ms = Math.max(0, Math.floor(s.elapsedMs || 0));
  p.writeUInt32BE(Math.floor(ms / 1000) >>> 0, 37);
  // voltage: 0
  p.writeUInt32BE(ms >>> 0, 43);
  p.writeUInt32BE((s.serverTs || 0) >>> 0, 47);
  // error code: 0
  return frame("STAT", p);
}

/** DSCO: the HTTP stream ended ([reason] 0: ok). @param {number} [reason] */
const dsco = (reason = 0) => frame("DSCO", Buffer.from([reason & 0xff]));
/** RESP: the stream's HTTP response headers, as received. @param {string} headers */
const resp = (headers) => frame("RESP", Buffer.from(headers, "latin1"));
/** SETD id 0: the player's name. @param {string} name */
const setdName = (name) => frame("SETD", Buffer.concat([Buffer.from([0]), Buffer.from(name + "\0", "utf8")]));

/**
 * Server→player frames out of a byte stream: returns a reader that takes chunks and calls [onFrame](op, payload).
 * @param {(op: string, payload: Buffer) => void} onFrame
 */
function frameReader(onFrame) {
  /** @type {Buffer<ArrayBufferLike>} */
  let buf = Buffer.alloc(0);
  return (/** @type {Buffer<ArrayBufferLike>} */ chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    while (buf.length >= 2) {
      const len = buf.readUInt16BE(0);
      if (len < 4) throw new Error("slimproto frame too short: " + len);
      if (buf.length < 2 + len) break;
      onFrame(buf.toString("latin1", 2, 6), buf.subarray(6, 2 + len));
      buf = buf.subarray(2 + len);
    }
  };
}

/**
 * A strm frame's fields (Squeezebox.pm stream_s, pack `aaaaaaaCCCaCCCNnN`) and its HTTP request string.
 * @param {Buffer} p
 */
function parseStrm(p) {
  if (p.length < 24) throw new Error("strm too short");
  const ch = (/** @type {number} */ i) => String.fromCharCode(p[i]);
  return {
    command: ch(0),
    autostart: p[1] - 48,          // '0'..'3'
    format: ch(2),                 // p pcm/wav/aif, f flac, l alac, o ogg, u opus, m mp3, a aac, d dsd
    pcmSize: ch(3), pcmRate: ch(4), pcmChannels: ch(5), pcmEndian: ch(6),
    threshold: p[7],               // KB
    transitionPeriod: p[9], transitionType: ch(10),
    flags: p[11],
    outputThreshold: p[12],
    replayGain: p.readUInt32BE(14),     // also the interval (p/a) or the jiffies (u), and the timestamp to echo (t)
    replayGainRaw: p.subarray(14, 18),
    serverPort: p.readUInt16BE(18),
    serverIp: p.readUInt32BE(20),       // 0: the slimproto server's own address
    request: p.toString("latin1", 24),
  };
}

/** The MIME type a strm format's passthrough bytes are. @param {string} f @param {string} [pcmSize] */
function mimeFor(f, pcmSize) {
  switch (f) {
    case "f": return pcmSize === "o" ? "audio/ogg" : "audio/flac";
    case "l": return "audio/mp4";
    case "o": case "u": return "audio/ogg";
    case "m": return "audio/mpeg";
    case "a": return "audio/aac";
    case "p": return "audio/wav";
    default: return "application/octet-stream";
  }
}

// ---- a FLAC stream restarted part-way (the owner's pause, 1 Dec) ----------------------------------------------------
// Lyrion resumes a paused track whose next one is already streamed by RESTARTING it at the paused place (its
// StreamingController's _JumpOrResume). For a streamed service's FLAC with no header processor it sends the file from a
// byte offset: no "fLaC" and no STREAMINFO, perhaps mid-frame. Squeezelite finds the next frame; sox (the Opus) and the
// phone's player refuse it. So the relay rebuilds the header from the first good frame and drops what came before it.

const FLAC_RATES = [0, 88200, 176400, 192000, 8000, 16000, 22050, 24000, 32000, 44100, 48000, 96000];
const FLAC_BITS = [0, 8, 12, 0, 16, 20, 24, 32];

/** CRC-8 (poly 7), as a FLAC frame header carries it. @param {Buffer} b @param {number} from @param {number} to */
function crc8(b, from, to) {
  let c = 0;
  for (let i = from; i < to; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = c & 0x80 ? ((c << 1) ^ 7) & 0xff : (c << 1) & 0xff; }
  return c;
}

/**
 * The frame header at [i] of [b], checked by its CRC: { len, block, rate, channels, bits, variable }; null when there
 * is none there (or its numbers live in the STREAMINFO that is missing); undefined when [b] ends inside it.
 * @param {Buffer} b @param {number} i
 */
function flacFrame(b, i) {
  if (b[i] !== 0xff || (b[i + 1] & 0xfe) !== 0xf8) return null;
  if (i + 4 > b.length) return undefined;
  const bc = b[i + 2] >> 4, rc = b[i + 2] & 15, ch = b[i + 3] >> 4, sc = (b[i + 3] >> 1) & 7;
  if (bc === 0 || rc === 15 || ch > 10 || sc === 3 || (b[i + 3] & 1)) return null;
  let j = i + 4;
  if (j >= b.length) return undefined;
  const lead = b[j];   // the frame (or sample) number, UTF-8 coded
  let more = 0;
  if (lead >= 0xfe) return null;
  for (let m = 0x80; lead & m; m >>= 1) more++;
  if (more === 1) return null;
  j += more ? more : 1;
  let block = bc === 1 ? 192 : bc <= 5 ? 576 << (bc - 2) : bc >= 8 ? 256 << (bc - 8) : 0;
  if (bc === 6) { if (j + 1 > b.length) return undefined; block = b[j] + 1; j += 1; }
  if (bc === 7) { if (j + 2 > b.length) return undefined; block = b.readUInt16BE(j) + 1; j += 2; }
  let rate = FLAC_RATES[rc] || 0;
  if (rc === 12) { if (j + 1 > b.length) return undefined; rate = b[j] * 1000; j += 1; }
  if (rc === 13) { if (j + 2 > b.length) return undefined; rate = b.readUInt16BE(j); j += 2; }
  if (rc === 14) { if (j + 2 > b.length) return undefined; rate = b.readUInt16BE(j) * 10; j += 2; }
  if (j + 1 > b.length) return undefined;
  if (crc8(b, i, j) !== b[j]) return null;
  if (!rate || !FLAC_BITS[sc]) return null;
  return { len: j + 1 - i, block, rate, channels: ch < 8 ? ch + 1 : 2, bits: FLAC_BITS[sc], variable: (b[i + 1] & 1) === 1 };
}

/**
 * What a FLAC stream's first bytes [b] need: { skip, head } — drop [skip] bytes, put [head] first ("" when it already
 * starts "fLaC", or nothing in it reads as FLAC frames); null while [b] is too short to say.
 * @param {Buffer} b @returns {{ skip: number, head: Buffer }|null}
 */
function flacHead(b) {
  const none = { skip: 0, head: Buffer.alloc(0) };
  if (b.length >= 4 && b.toString("latin1", 0, 4) === "fLaC") return none;
  if (b.length < 4) return null;
  for (let i = 0; i + 1 < b.length; i++) {
    const f = flacFrame(b, i);
    if (f === undefined) return b.length < 131072 ? null : none;
    if (!f) continue;
    // a frame is believed only when ANOTHER like it follows (a chance sync with a good CRC in other bytes is 1 in 256)
    let next = null, short = false;
    for (let k = i + f.len; k + 1 < b.length && k < i + 65536 && !next; k++) {
      const g = flacFrame(b, k);
      if (g === undefined) { short = true; break; }
      if (g && g.rate === f.rate && g.channels === f.channels && g.bits === f.bits) next = g;
    }
    if (!next && (short || b.length < i + 65536)) return b.length < 131072 ? null : none;
    if (!next) continue;
    const h = Buffer.alloc(42);
    h.write("fLaC", 0, "latin1");
    h.writeUInt32BE(0x80000022, 4);   // the last metadata block, STREAMINFO, 34 bytes
    h.writeUInt16BE(f.variable ? 16 : f.block, 8);
    h.writeUInt16BE(f.variable ? 65535 : f.block, 10);
    // frame sizes 0 (unknown); rate 20 bits, channels-1 3, bits-1 5, total samples 36 (0: unknown); MD5 0
    h.writeUInt32BE(((f.rate << 12) | ((f.channels - 1) << 9) | ((f.bits - 1) << 4)) >>> 0, 18);
    return { skip: i, head: h };
  }
  return b.length < 131072 ? null : none;
}

/** A FLAC stream's bytes put right as they come: push(chunk) and end() give what to keep. */
function flacFixer() {
  /** @type {Buffer|null} */ let pending = Buffer.alloc(0);
  const out = (/** @type {{ skip: number, head: Buffer }} */ r, /** @type {Buffer} */ b) => Buffer.concat([r.head, b.subarray(r.skip)]);
  return {
    push(/** @type {Buffer} */ d) {
      if (!pending) return d;
      const b = Buffer.concat([pending, d]);
      const r = flacHead(b);
      if (!r) { pending = b; return Buffer.alloc(0); }
      pending = null;
      return out(r, b);
    },
    end() { const b = pending; pending = null; return b && b.length ? out(flacHead(b) || { skip: 0, head: Buffer.alloc(0) }, b) : Buffer.alloc(0); },
  };
}

module.exports = { flacHead, flacFixer, frame, helo, capabilities, stat, dsco, resp, setdName, frameReader, parseStrm, mimeFor, macBytes };
