// @ts-check
// ---------------------------------------------------------------------------
// Plays log — lightweight play-history used by the Home "not played in N
// months" row (/api/home/unplayed).
//
// The sibling Roon-based MusicD Remote app records this in a SQLite `plays`
// table (better-sqlite3, a native module). This repo deliberately has NO
// native dependencies (see Dockerfile), so instead we persist a plain JSON
// array of play rows under DATA_DIR — same pattern as index.js's
// loadSettings()/saveSettings() for lms-settings.json. We don't need the
// sibling's two-phase insert/complete scrobble-stats tracking, just one row
// per qualifying listen.
//
// Pure-ish module: takes the file path as a parameter so it's easy to point
// at a scratch file in tests instead of the real data dir.
// ---------------------------------------------------------------------------
"use strict";

const fs = require("fs");
const path = require("path");
const browse = require("./browse");

// Cap growth since there's no DB indexing here — keep only recent/bounded
// history. Either limit alone would do; both together avoid unbounded growth
// from either "plays forever" or "a burst of many plays in a short window".
const MAX_ROWS = 5000;
const MAX_AGE_MS = 13 * 30 * 24 * 60 * 60 * 1000; // ~13 months

/**
 * [rows] with one play added and the log bounded (13 months, 5000 rows): a new array. The plugin's Plays.pm the same.
 * @param {any[]} rows @param {{ album?: string, artist?: string, track?: string, duration?: number, ts?: number|null }} play @param {number} now
 */
function appendPlay(rows, { album, artist, track, duration, ts }, now) {
  const all = rows.concat([{ ts: ts != null ? ts : now, album: album || "", artist: artist || "", track: track || "", duration: duration || 0 }]);
  const trimmed = all.filter((r) => r && r.ts >= now - MAX_AGE_MS);   // a broken row (null) dropped, never a crash
  return trimmed.length > MAX_ROWS ? trimmed.slice(trimmed.length - MAX_ROWS) : trimmed;
}

function makePlaysLog(file) {
  function load() {
    try {
      const rows = JSON.parse(fs.readFileSync(file, "utf8"));
      return Array.isArray(rows) ? rows : [];
    } catch (e) {
      return []; // missing/corrupt — start empty, degrade gracefully
    }
  }

  function save(rows) {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(rows));
    } catch (e) {
      // Best-effort — a failed write just loses this one play record; playback
      // and the rest of the app continue regardless.
    }
  }

  // Record one qualifying listen. `ts` defaults to now (tests may pass an
  // explicit timestamp to simulate old plays).
  function recordPlay(/** @type {any} */ play) {
    const bounded = appendPlay(load(), play, Date.now());
    save(bounded);
    return bounded;
  }

  // Set of album titles (lowercased, trimmed) with at least one play since
  // cutoffMs. Mirrors the sibling's getPlayedTitlesSince() — matching is by
  // title only (imprecise, but accepted/documented behaviour).
  function getPlayedTitlesSince(cutoffMs) {
    const rows = load();
    const set = new Set();
    for (const r of rows) {
      if (r && r.ts > cutoffMs && r.album) {
        const t = String(r.album).toLowerCase().trim();
        if (t) set.add(t);
      }
    }
    return set;
  }

  // Per-title play stats for the Library's "Most played" / "Last played"
  // sorts: Map(lowercased album title → { count, lastTs }).
  //
  // HONEST LIMITS, inherited from this log's shape — the UI must say so rather
  // than implying a full listening history:
  //  * keyed by TITLE, not album id (a row carries no id), so two different
  //    albums sharing a title share a bucket — same imprecision
  //    getPlayedTitlesSince() already ships with;
  //  * `count` counts TRACK listens, not album plays;
  //  * history is capped at MAX_ROWS / MAX_AGE_MS, so this is "most played
  //    recently", never all-time. An album with no rows is absent from the map
  //    (callers treat that as count 0 / never played).
  function getPlayStats() {
    const rows = load();
    const stats = new Map();
    for (const r of rows) {
      if (!r || !r.album) continue;
      const t = String(r.album).toLowerCase().trim();
      if (!t) continue;
      const cur = stats.get(t);
      if (cur) { cur.count++; if (r.ts > cur.lastTs) cur.lastTs = r.ts; }
      else stats.set(t, { count: 1, lastTs: r.ts || 0 });
    }
    return stats;
  }

  /* Most recently played albums, newest first, one entry per album.
   *
   * The log is per-TRACK, so an album played through appears many times; the
   * first sighting when walking backwards is its most recent play, and the
   * rest are folded away. Keyed on title+artist rather than title alone —
   * "Greatest Hits" is not one album, and this list is short enough that two
   * of them side by side would be obvious.
   *
   * `sinceMs` is a DISPLAY window and must never be confused with the log's
   * own retention: lib/plays.js keeps ~13 months because "not played in 6
   * months", the play-count sort and Focus→Never-played all read further back
   * than this row does. Narrowing retention to match a display window would
   * silently destroy those.
   */
  function recentAlbums(limit, sinceMs) { return browse.recentAlbums(load(), limit, sinceMs, Date.now()); }   // lib/browse.js (the plugin ports it)

  return { recordPlay, getPlayedTitlesSince, getPlayStats, recentAlbums, _load: load };
}

module.exports = { makePlaysLog, appendPlay };
