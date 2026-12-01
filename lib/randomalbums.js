// @ts-check
"use strict";
/*
 * randomalbums.js — GET /api/random-albums (moved out of index.js): the Home carousel's "Random albums" and the random
 * wall, the same albums both (owner, 2026-11-30, bug-list item 40: "the random albums carousel and when opened must show
 * the same random albums … only changes when manually refreshed and/or at midnight each day").
 *
 * The whole library's random set is ONE list of LMS album ids a day, kept in data/home-picks.json through lib/homepicks.js
 * (as the Album of the Day is): every caller gets the first `count` of it, so the carousel is the head of the wall and the
 * same on every return, through restarts and rescans (an album gone since is left out). `refresh=1` (the wall's Refresh)
 * draws a new list; the next day draws one by itself. `fresh=1` is a one-off draw kept nowhere (Random Album's fallback).
 * A genre or decade wall stays a draw of its own each time, as before.
 */

/** As many as any wall asks for. */
const SET_SIZE = 96;

/** The local date as the Album of the Day keys it (YYYY-M-D). @param {Date} [now] */
/** The albums the lists show: one per album, its main version (lib/albumversions.js, item 64). @param {any} index */
const shown = (index) => index.shown || index.records;
/** [rec], or its album's main version when it is another copy. @param {any} index @param {any} rec */
const main = (index, rec) => (rec && rec.versionOf !== undefined ? index.byOffset.get(rec.versionOf) : rec);

function dayKey(now = new Date()) { return now.getFullYear() + "-" + (now.getMonth() + 1) + "-" + now.getDate(); }

/** [n] distinct places of [len], drawn at random. @param {number} len @param {number} n @returns {number[]} */
function draw(len, n) {
  const picked = new Set();
  while (picked.size < Math.min(n, len)) picked.add(Math.floor(Math.random() * len));
  return [...picked];
}

/**
 * Today's set: the kept list of ids, drawn anew on [refresh] or a new day.
 * @param {{ stable: Function, clear: Function }} picks lib/homepicks.js @param {any[]} pool the index's records
 * @param {boolean} refresh @param {string} day @returns {string[]}
 */
function todaysIds(picks, pool, refresh, day) {
  if (refresh) picks.clear("random");
  const ids = picks.stable("random", day, (/** @type {any} */ v) => Array.isArray(v) && v.length > 0,
    () => draw(pool.length, SET_SIZE).map((i) => String(pool[i].id)));
  return Array.isArray(ids) ? ids : [];
}

/**
 * @param {any} app
 * @param {{ connected: () => boolean, notConnected: (res: any) => any, ensureIndex: () => Promise<any>, index: () => any,
 *   albumOut: (rec: any) => any, getGenres: () => Promise<any[]>, lms: () => any, picks: any }} deps
 */
function mountRandomAlbums(app, deps) {
  app.get("/api/random-albums", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.connected()) return deps.notConnected(res);
    const count = Math.max(1, Math.min(SET_SIZE, parseInt(req.query.count || "24", 10)));
    try {
      // A genre isn't in the index, so its wall is a filtered LMS query, sampled; each album mapped back to its
      // indexed record by LMS id (the page's offset is the filtered page's, not the library's).
      if (req.query.filter_type === "genre" && req.query.filter_value) {
        const wanted = String(req.query.filter_value);
        const list = await deps.getGenres();
        const match = list.find((g) => g.title === wanted) || list.find((g) => g.title.toLowerCase() === wanted.toLowerCase());
        if (!match) return res.json({ albums: [], total: 0, filtered: true });
        const total = await deps.lms().countAlbums({ genreId: match.id });
        if (!total) return res.json({ albums: [], total: 0, filtered: true });
        const { albums } = await deps.lms().listAlbums({ start: 0, count: Math.min(total, 500), genreId: match.id });
        await deps.ensureIndex();
        const out = draw(albums.length, Math.min(count, total)).map((i) => main(deps.index(), deps.index().byId.get(albums[i].id))).filter(Boolean).map(deps.albumOut);
        return res.json({ albums: out, total, filtered: true });
      }
      await deps.ensureIndex();
      const index = deps.index();
      // A decade's wall, off the index (its records carry the year and the library's offsets)
      if (req.query.filter_type === "decade" && req.query.filter_value) {
        const start = parseInt(String(req.query.filter_value), 10);   // "1990s" → 1990
        if (!Number.isFinite(start)) return res.json({ albums: [], total: 0, filtered: true });
        const pool = shown(index).filter((/** @type {any} */ r) => r.year != null && r.year >= start && r.year <= start + 9);
        return res.json({ albums: draw(pool.length, count).map((i) => deps.albumOut(pool[i])), total: pool.length, filtered: true });
      }
      const pool = shown(index);
      if (!pool.length) return res.json({ albums: [], total: 0, filtered: false });
      if (req.query.fresh === "1") return res.json({ albums: draw(pool.length, count).map((i) => deps.albumOut(pool[i])), total: pool.length, filtered: false });
      const recs = todaysIds(deps.picks, pool, req.query.refresh === "1", dayKey()).map((id) => index.byId.get(id)).filter((/** @type {any} */ r) => r && r.versionOf === undefined);   // a set drawn before a copy was grouped
      res.json({ albums: recs.slice(0, count).map(deps.albumOut), total: pool.length, filtered: false });
    } catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });
}

module.exports = { mountRandomAlbums, todaysIds, dayKey, SET_SIZE };
