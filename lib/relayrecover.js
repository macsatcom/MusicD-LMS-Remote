// @ts-check
"use strict";
/*
 * relayrecover.js — This phone's playback when Lyrion sends it no audio (owner, 30 Nov, bug-list item 53: "do the
 * self-recovery for away playback"). The relay (lib/relayplayer.js) notices a track whose stream connected and brought
 * nothing in STALL_MS and calls [stalled]; this decides what to do, from LMS's own source (slimserver 9.1):
 *   - LMS's stream answer always begins with its headers, and every way it refuses closes the socket. Connected and
 *     silent means LMS hasn't READ the request: it is busy inside a long operation (its loop serves only the players'
 *     own sockets then, HTTP waits in the backlog), or it can't accept connections at all (out of file descriptors:
 *     the "Bad file descriptor" storm in its log). Asking for the track again can't help while that lasts.
 *   - So first: does LMS take a NEW connection (a fresh socket, never the pooled keep-alive one, which keeps working
 *     while accepts stall)? Asked again at 2, 4, 8 and 16 s. Never: the phone is told to restart Lyrion.
 *   - It does: `playlist index <N>` for the track it is on (LMS's Play: stop, then a fresh strm s from the start), at
 *     most twice in two minutes; then the phone is told LMS sent no audio. The relay never reports the stalled track to
 *     LMS (STMn or a failing DSCO make it SKIP to the next; STMd makes it think the track was delivered), so nothing
 *     here ever runs through the queue.
 */
const http = require("http");

const WAITS_MS = [0, 2000, 4000, 8000, 16000];
const TRIES = 2;
const EPISODE_MS = 2 * 60 * 1000;
const SAY_NO_ACCEPT = "Lyrion isn’t accepting connections — restart Lyrion, then play again";
const SAY_NO_AUDIO = "Lyrion sent no audio for this track — restart Lyrion if it keeps happening";

/**
 * Whether LMS answers on a NEW connection within [ms]: `serverstatus` on its JSON-RPC, no keep-alive agent.
 * @param {{ host: string, port: number, username?: string|null, password?: string|null }} cfg @param {number} ms
 * @returns {Promise<boolean>}
 */
function probe(cfg, ms) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ id: 1, method: "slim.request", params: ["", ["serverstatus", 0, 0]] });
    /** @type {Record<string, string|number>} */
    const headers = { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body), Connection: "close" };
    if (cfg.username) headers.Authorization = "Basic " + Buffer.from(cfg.username + ":" + (cfg.password || "")).toString("base64");
    const req = http.request({ host: cfg.host, port: cfg.port || 9000, path: "/jsonrpc.js", method: "POST", agent: false, headers, timeout: ms }, (res) => {
      res.resume();
      resolve((res.statusCode || 0) === 200);
    });
    req.on("timeout", () => { req.destroy(); resolve(false); });
    req.on("error", () => resolve(false));
    req.end(body);
  });
}

/**
 * @param {{ lms: () => any, log: any, say: (mac: string, text: string) => void, now?: () => number,
 *   sleep?: (ms: number) => Promise<void>, probe?: (cfg: any) => Promise<boolean> }} deps
 * @returns {{ stalled: (mac: string) => Promise<void> }}
 */
function makeRecovery(deps) {
  const now = deps.now || Date.now;
  const sleep = deps.sleep || ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));
  const ask = deps.probe || ((/** @type {any} */ cfg) => probe(cfg, 3000));
  /** @type {Map<string, { busy: boolean, tries: number, at: number }>} */
  const players = new Map();

  /** Player [mac]'s track came with no audio. @param {string} mac */
  async function stalled(mac) {
    const s = players.get(mac) || { busy: false, tries: 0, at: 0 };
    players.set(mac, s);
    if (s.busy) return;
    if (now() - s.at > EPISODE_MS) s.tries = 0;   // a new episode
    s.busy = true; s.at = now();
    try {
      const lms = deps.lms();
      if (!lms || !lms.cfg) return;
      let answers = false;
      for (const w of WAITS_MS) {
        if (w) await sleep(w);
        if (await ask(lms.cfg)) { answers = true; break; }
      }
      if (!answers) {
        deps.log.warn(`relay ${mac}: Lyrion takes no new connections (tried for 30 s): it needs a restart`);
        return deps.say(mac, SAY_NO_ACCEPT);
      }
      if (s.tries >= TRIES) {
        deps.log.warn(`relay ${mac}: Lyrion still sends no audio after ${TRIES} new starts; stopped trying`);
        return deps.say(mac, SAY_NO_AUDIO);
      }
      // Lyrion's `playlist index` always PLAYS: only for a player still meant to play (item 60: never one paused since)
      const m = await lms.request(mac, ["mode", "?"]);
      if (m && m._mode !== "play") { deps.log.info(`relay ${mac}: no longer playing (${m._mode}); not started again`); return; }
      s.tries++;
      const r = await lms.request(mac, ["playlist", "index", "?"]);
      const n = Number(r && r._index);
      if (!Number.isInteger(n) || n < 0) return deps.say(mac, SAY_NO_AUDIO);
      deps.log.info(`relay ${mac}: Lyrion answers again; asking it to play track ${n} afresh (try ${s.tries} of ${TRIES})`);
      await lms.request(mac, ["playlist", "index", n]);
    } catch (e) {
      deps.log.warn(`relay ${mac}: couldn't ask Lyrion to start again:`, /** @type {Error} */ (e).message);
      deps.say(mac, SAY_NO_AUDIO);
    } finally { s.busy = false; }
  }

  return { stalled };
}

module.exports = { makeRecovery, probe, SAY_NO_ACCEPT, SAY_NO_AUDIO, WAITS_MS, TRIES };
