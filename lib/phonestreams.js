// @ts-check
"use strict";
/*
 * phonestreams.js — a streaming service's tracks kept ahead on the phone, as the library's are (owner, bug-list item 59:
 * "Qobuz and TIDAL and any other streaming service needs to do the same", and the owner's choice "Phone caches them").
 * LMS gives a Qobuz or TIDAL track's stream to no one but the player it plays on, so lib/phonefiles.js used to skip them
 * and they played only as the player's bytes. With Mallard's helper plugin in LMS (lib/lmshelper.js), `<player> mallard
 * stream url:…` answers the stream as the service's own plugin would play it on THAT player (its account, its quality,
 * its sample-rate limit); this server fetches it and hands it to the phone under an id of its own, so the phone keeps it
 * as it keeps a file: the stream itself at home, its Opus (made here, as a file's) away with Opus chosen.
 *
 *   - An id is `qobuz-<track>` or `tidal-<track>`, taken from the address LMS has for the queue's row. The service's
 *     signed address never leaves this server.
 *   - Only a track SEEN in a phone's own queue (ahead or as it starts) is fetched, with that phone's player: an id alone
 *     can't make the server spend the account on anything else ([known], kept for the last [MAX] tracks seen).
 *   - The answer is kept five minutes (Qobuz's addresses last ten) and asked again once if the service refuses it.
 */

const MAX = 500;
const KEEP_MS = 5 * 60 * 1000;

/** A queue row's streaming track: its id here and LMS's address, or null. @param {any} row */
function streamOf(row) {
  const url = String((row && row.url) || "");
  const q = /^qobuz:\/\/(\d+)\.(?:flac|mp3)$/i.exec(url);
  if (q) return { id: "qobuz-" + q[1], url };
  const t = /^(?:tidal|wimp):\/\/(\d+)(?:\.\w+)?$/i.exec(url);
  if (t) return { id: "tidal-" + t[1], url };
  return null;
}

/** Whether [id] is one of ours. @param {string} id */
const isStreamId = (id) => /^(?:qobuz|tidal)-\d+$/.test(id);

/**
 * @param {{ lms: () => any, helper: () => ({ installed: () => Promise<boolean> }|null), log: any, now?: () => number }} deps
 */
function makePhoneStreams(deps) {
  const now = deps.now || Date.now;
  /** @type {Map<string, { url: string, player: string }>} */ const known = new Map();
  /** @type {Map<string, { at: number, stream: string, mime: string|null }>} */ const resolved = new Map();
  /** @type {{ at: number, yes: boolean }|null} */ let can = null;

  /** Whether LMS's helper has `mallard stream` (1.1.0 and on), asked a minute at a time. */
  async function ready() {
    const h = deps.helper(), lms = deps.lms();
    if (!h || !lms || !(await h.installed())) return false;
    if (can && now() - can.at < 60 * 1000) return can.yes;
    try { const r = await lms.request("", ["can", "mallard", "stream", "?"]); can = { at: now(), yes: Number(r && r._can) === 1 }; }
    catch (e) { return can ? can.yes : false; }
    return can.yes;
  }

  /**
   * The streaming track in [row] of phone player [player]'s queue: its id, remembered so it may be fetched; null for
   * anything else. @param {any} row @param {string} player
   */
  function seen(row, player) {
    const s = streamOf(row);
    if (!s) return null;
    known.delete(s.id); known.set(s.id, { url: s.url, player });
    while (known.size > MAX) known.delete(/** @type {string} */ (known.keys().next().value));
    return s.id;
  }

  /**
   * [id]'s stream address now (kept five minutes; [fresh]: asked again), or null when it isn't a track seen in a phone's
   * queue, the helper isn't there or the service couldn't say. @param {string} id @param {boolean} [fresh]
   * @returns {Promise<{ stream: string, mime: string|null }|null>}
   */
  async function resolve(id, fresh = false) {
    const k = known.get(id);
    if (!k) return null;
    const r = resolved.get(id);
    if (!fresh && r && now() - r.at < KEEP_MS) return r;
    if (!(await ready())) return null;
    try {
      const a = await deps.lms().request(k.player, ["mallard", "stream", "url:" + k.url]);
      if (!a || !/^https?:\/\//i.test(String(a.stream_url || ""))) { deps.log.debug(`phone streams: ${id}:`, a && a.error); return null; }
      const got = { at: now(), stream: String(a.stream_url), mime: a.mime ? String(a.mime) : null };
      resolved.set(id, got);
      if (resolved.size > MAX) resolved.delete(/** @type {string} */ (resolved.keys().next().value));
      return got;
    } catch (e) { deps.log.debug(`phone streams: ${id} failed:`, /** @type {Error} */ (e).message); return null; }
  }

  return { seen, resolve, ready, forget: (/** @type {string} */ id) => { resolved.delete(id); } };
}

module.exports = { makePhoneStreams, streamOf, isStreamId };
