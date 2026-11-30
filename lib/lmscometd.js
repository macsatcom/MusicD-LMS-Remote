// @ts-check
"use strict";
/*
 * lmscometd.js — Lyrion's own push channel, Cometd (`/cometd`, Slim/Web/Cometd.pm), as a client that isn't a browser
 * (owner, bug-list item 59: "instant events for track changes, scans and plugins … less polling"). No plugin needed:
 * every LMS has it. Verified against Cometd.pm (public/9.0):
 *   - POST a JSON array of messages to /cometd; `/meta/handshake` answers a clientId (8 hex);
 *   - `/slim/subscribe` with `data: { response: "/<clientId>/…", request: [player, [words…]] }` and an `id` — the
 *     response channel MUST carry the clientId; a request with `subscribe:N` is run now and again on every change
 *     (`subscribe:0`: on changes only), one without is a plain subscription to those first words (`rescan`, `prefset`…);
 *   - `/meta/connect` (long-polling) is held up to 60 s and answered with what has come; a client that doesn't poll
 *     again within 3 minutes is dropped, and an unknown clientId is told to handshake again.
 * This client keeps one session: the server's status (players, scans), each named player's status, and LMS's own
 * notifications of scans, library changes and settings (plugins installed or switched are `prefset plugin.state …`).
 * Anything that goes wrong only makes it start again after a pause: the server's own polling never depends on it.
 */
const http = require("http");

/**
 * @param {{ target: () => ({ host: string, port: number|string, username?: string, password?: string }|null), log: any,
 *   onServer?: (data: any) => void, onPlayer?: (id: string, data: any) => void, onEvent?: (words: any[]) => void,
 *   onLive?: (live: boolean) => void, post?: (body: any[], timeoutMs: number) => Promise<any[]>, wait?: (ms: number) => Promise<void>,
 *   statusWords?: any[] }} deps
 */
function makeCometd(deps) {
  const wait = deps.wait || ((ms) => new Promise((r) => setTimeout(r, ms)));
  /** @type {string|null} */ let clid = null;
  let running = false, live = false, msgId = 0, misses = 0;
  /** @type {Set<string>} */ let players = new Set();
  /** @type {Set<string>} */ let subscribed = new Set();

  /** One POST to LMS's /cometd. @param {any[]} body @param {number} timeoutMs @returns {Promise<any[]>} */
  function post(body, timeoutMs) {
    if (deps.post) return deps.post(body, timeoutMs);
    const t = deps.target();
    if (!t) return Promise.reject(new Error("no LMS"));
    const data = Buffer.from(JSON.stringify(body));
    /** @type {Record<string, any>} */
    const headers = { "Content-Type": "application/json", "Content-Length": data.length };
    if (t.username) headers.Authorization = "Basic " + Buffer.from(`${t.username}:${t.password || ""}`).toString("base64");
    return new Promise((resolve, reject) => {
      const req = http.request({ host: t.host, port: t.port, path: "/cometd", method: "POST", headers, agent: false }, (res) => {
        const parts = /** @type {Buffer[]} */ ([]);
        res.on("data", (d) => parts.push(d));
        res.on("end", () => {
          if ((res.statusCode || 0) !== 200) return reject(new Error("cometd HTTP " + res.statusCode));
          try { const j = JSON.parse(Buffer.concat(parts).toString("utf8")); resolve(Array.isArray(j) ? j : [j]); } catch (e) { reject(e); }
        });
      });
      req.setTimeout(timeoutMs, () => req.destroy(new Error("cometd: no answer")));
      req.on("error", reject);
      req.end(data);
    });
  }

  const ch = (/** @type {string} */ rest) => `/${clid}/slim/${rest}`;
  /** A subscription message. @param {string} channel @param {string} player @param {any[]} words */
  const sub = (channel, player, words) => ({ channel: "/slim/subscribe", clientId: clid, id: ++msgId, data: { response: ch(channel), request: [player, words] } });
  const playerSub = (/** @type {string} */ id) => sub("playerstatus/" + id, id, deps.statusWords || ["status", "-", 1, "tags:a", "subscribe:0"]);

  /** A new session: handshake, then the server's status, LMS's notifications and each player's status. */
  async function handshake() {
    const r = await post([{ channel: "/meta/handshake", version: "1.0", supportedConnectionTypes: ["long-polling"] }], 15000);
    const h = r.find((m) => m && m.channel === "/meta/handshake");
    if (!h || !h.successful || !/^[0-9a-f]{8}$/.test(String(h.clientId))) throw new Error("cometd: handshake refused");
    clid = String(h.clientId);
    subscribed = new Set(players);
    await post([
      sub("serverstatus", "", ["serverstatus", 0, 50, "subscribe:60"]),
      sub("events", "", ["rescan", "library", "prefset", "client"]),
      ...[...players].map(playerSub),
    ], 15000).then(take);
  }

  /** Each message LMS sent, to its hook; false when the session is gone (handshake again). @param {any[]} msgs */
  function take(msgs) {
    let ok = true;
    for (const m of msgs || []) {
      if (!m || typeof m !== "object") continue;
      if (m.successful === false && (m.error === "invalid clientId" || (m.advice && m.advice.reconnect === "handshake"))) ok = false;
      const c = String(m.channel || "");
      if (!clid || !c.startsWith(`/${clid}/slim/`) || m.data === undefined) continue;
      const what = c.slice(clid.length + 7);
      try {
        if (what === "serverstatus") { if (deps.onServer) deps.onServer(m.data); }
        else if (what === "events") { if (deps.onEvent && Array.isArray(m.data)) deps.onEvent(m.data); }
        else if (what.startsWith("playerstatus/")) { if (deps.onPlayer) deps.onPlayer(what.slice(13), m.data); }
      } catch (e) { deps.log.debug("cometd: a hook failed:", /** @type {Error} */ (e).message); }
    }
    return ok;
  }

  const setLive = (/** @type {boolean} */ v) => { if (v !== live) { live = v; deps.log.info(v ? "lms: push channel (Cometd) up" : "lms: push channel (Cometd) down — polling carries on"); if (deps.onLive) deps.onLive(v); } };

  async function loop() {
    while (running) {
      try {
        if (!clid) { await handshake(); setLive(true); }   // the session is there: pushes will come
        const msgs = await post([{ channel: "/meta/connect", clientId: clid, connectionType: "long-polling" }], 75000);
        if (!running) break;
        if (!take(msgs)) { clid = null; continue; }
        misses = 0; setLive(true);
      } catch (e) {
        clid = null; setLive(false);
        deps.log.debug("cometd:", /** @type {Error} */ (e).message);
        await wait(Math.min(60000, 2000 * 2 ** Math.min(5, misses++)));   // 2 s, 4 s … a minute
      }
    }
  }

  return {
    /** Start keeping the session (once). */
    start() { if (!running) { running = true; loop(); } },
    stop() { running = false; clid = null; setLive(false); },
    /** Whether LMS's pushes are arriving now. */
    get live() { return live; },
    /** The players whose status is pushed: the new ones subscribed at once, the rest unsubscribed. @param {string[]} ids */
    players(ids) {
      const want = new Set(ids.filter((id) => typeof id === "string" && id));
      players = want;
      if (!clid) return;
      const add = [...want].filter((id) => !subscribed.has(id)), drop = [...subscribed].filter((id) => !want.has(id));
      if (!add.length && !drop.length) return;
      subscribed = new Set(want);
      post([...add.map(playerSub), ...drop.map((id) => ({ channel: "/slim/unsubscribe", clientId: clid, id: ++msgId, data: { unsubscribe: ch("playerstatus/" + id) } }))], 15000)
        .then(take).catch((e) => deps.log.debug("cometd: players:", e.message));
    },
  };
}

module.exports = { makeCometd };
