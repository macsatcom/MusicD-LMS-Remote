// @ts-check
"use strict";
/*
 * helperfacts.js — each album's added time, format and genre FROM LYRION'S OWN DATABASE (owner, bug-list item 70: Step 1
 * of moving the server into the Mallard plugin). LMS's `albums` query has no tag for them — they are its tracks' — so
 * the server swept the whole track table (lib/lms.js albumAddedTimes: `titles` 500 at a time, ~120 requests for 60,000
 * tracks, on every rebuild). Mallard helper 1.3.0 answers them per page of albums from Lyrion's database
 * (`mallard albums`, lms-plugin/MallardHelper/Library.pm): ~N/1000 requests.
 *
 * Same answer as the sweep, { added: Map(albumId → epoch s), format: Map(albumId → { type, bitrate, rate, bits, track,
 * genre }) }, so index.js stamps it as before. Each album's plays ride along (`plays`: albumId → { count, last }) for
 * the steps after this one. WITHOUT the helper's command, or when any page can't give its facts, it is the sweep, as
 * before: never a half-read library.
 */

/** Albums a page: the plugin's own cap (Library.pm MAX). */
const PAGE = 1000;

/**
 * @param {{ request: (player: string, cmd: any[]) => Promise<any>, albumAddedTimes: () => Promise<{ added: Map<string, number>, format: Map<string, any> }> }} lms
 * @param {{ log?: { info: Function, warn: Function } }} [o]
 * @returns {Promise<{ added: Map<string, number>, format: Map<string, any>, plays?: Map<string, { count: number, last: number|null }>, from: "helper"|"sweep" }>}
 */
async function albumFacts(lms, o = {}) {
  const sweep = async () => ({ ...(await lms.albumAddedTimes()), from: /** @type {"sweep"} */ ("sweep") });
  const has = await lms.request("", ["can", "mallard", "albums", "?"]).then((r) => Number(r && r._can) === 1, () => false);
  if (!has) return sweep();
  /** @type {Map<string, number>} */ const added = new Map();
  /** @type {Map<string, any>} */ const format = new Map();
  /** @type {Map<string, { count: number, last: number|null }>} */ const plays = new Map();
  let total = Infinity;
  for (let start = 0; start < total; start += PAGE) {
    let r;
    try { r = await lms.request("", ["mallard", "albums", start, PAGE, "tags:"]); } catch (e) { r = null; }
    if (!r || r.error || Number(r.facts) !== 1) {
      if (o.log) o.log.warn(`helper facts: page at ${start} ${r && r.error ? "failed: " + r.error : "came without its facts"}; the track sweep instead`);
      return sweep();
    }
    total = Number(r.count) || 0;
    const loop = r.albums_loop || [];
    for (const row of loop) {
      const id = String(row.id), f = row.facts || {};
      if (f.added != null) added.set(id, Number(f.added));
      if (f.type || f.samplerate || f.genre) {   // genres: every genre of its tracks, main first (plugin 1.5.3, items 74/78)
        format.set(id, { type: f.type || null, bitrate: f.bitrate || null, rate: num(f.samplerate), bits: num(f.samplesize), track: num(f.tracknum), genre: f.genre || null, ...(Array.isArray(f.genres) ? { genres: f.genres.map(String) } : {}), ...(f.channels != null ? { channels: num(f.channels) } : {}) });
      }
      plays.set(id, { count: Number(f.playcount) || 0, last: num(f.lastplayed) });
    }
    if (!loop.length) break;   // a library that shrank while it was read
  }
  if (o.log) o.log.info(`helper facts: ${added.size} albums' added times and ${format.size} formats from Lyrion's database`);
  return { added, format, plays, from: "helper" };
}

/** @param {any} v */
function num(v) { const n = Number(v); return v == null || v === "" || !Number.isFinite(n) ? null : n; }

module.exports = { albumFacts, PAGE };
