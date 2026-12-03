// @ts-check
// ---------------------------------------------------------------------------
// EVERY ARTIST (owner, bug-list item 161): the bottom bar's Artists button opens every act the library's albums are
// credited to — each name an album's artist string splits into (search.splitArtistNames: " / ", "; ", ", ", " & ",
// " + ", feat.), one per identity (search.artistKey: P!nk = Pink, the first spelling met), with how many albums and the
// first album's cover. A to Z as a record shelf files them (search.sortKey) or Z to A, most albums first or fewest
// first (item 163), or at random (a seed, so pages hold), found by part of a name as the search's artist chips are.
// A page at a time: GET /api/artists?sort=az|za|albums|fewest|random&offset&limit[&seed][&q] → { artists: [{ name, albumCount, image_key }], offset, total }.
// lms-plugin/MallardHelper/Artists.pm is the plugin's copy (lib/artists.test.js runs both); Mallard's core ArtistsWall
// reads the same answer.
// ---------------------------------------------------------------------------
"use strict";

const search = require("./search");
const { seededRank } = require("./libraryview");

const SORTS = ["az", "za", "albums", "fewest", "random"];
const PAGE = 120;
const MOST = 500;

/**
 * Every act of [records] (the shown copies: one per album), ordered and found as asked, and the page wanted.
 * @param {any[]} records
 * @param {{ sort?: any, offset?: any, limit?: any, seed?: any, q?: any }} ask
 * @returns {{ artists: { name: string, albumCount: number, image_key: string|null }[], offset: number, total: number }}
 */
function artistsPage(records, ask) {
  /** @type {Map<string, { name: string, id: string, n: string, k: string, count: number, image_key: string|null }>} */
  const acts = new Map();
  for (const r of records) {
    const seen = new Set();
    for (const a of r.artistNames || []) {
      const id = a.k || a.n;
      if (!id || seen.has(id)) continue;   // "A & A" is one credit
      seen.add(id);
      const had = acts.get(id);
      if (had) { had.count++; if (!had.image_key && r.image_key) had.image_key = r.image_key; }
      else acts.set(id, { name: a.name, id, n: a.n, k: a.k, count: 1, image_key: r.image_key || null });
    }
  }
  let list = [...acts.values()];
  const q = search.normalize(ask.q == null ? "" : String(ask.q));
  if (q) {
    const qk = search.artistKey(String(ask.q));
    list = list.filter((a) => a.n.includes(q) || (!!qk && !!a.k && a.k.includes(qk)));
  }
  const sort = SORTS.includes(String(ask.sort)) ? String(ask.sort) : "az";
  /** @param {string} a @param {string} b */
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const az = (/** @type {any} */ a, /** @type {any} */ b) => cmp(search.sortKey(a.name), search.sortKey(b.name)) || cmp(a.id, b.id);
  if (sort === "albums") list.sort((a, b) => b.count - a.count || az(a, b));
  else if (sort === "fewest") list.sort((a, b) => a.count - b.count || az(a, b));
  else if (sort === "za") list.sort((a, b) => az(b, a));
  else if (sort === "random") {
    const seed = parseInt(String(ask.seed), 10) || 1;
    list.sort((a, b) => seededRank(a.id, seed) - seededRank(b.id, seed) || cmp(a.id, b.id));
  } else list.sort(az);
  const total = list.length;
  const offset = Math.max(0, Math.min(total, parseInt(String(ask.offset), 10) || 0));
  const limit = Math.max(1, Math.min(MOST, parseInt(String(ask.limit), 10) || PAGE));
  return { artists: list.slice(offset, offset + limit).map((a) => ({ name: a.name, albumCount: a.count, image_key: a.image_key })), offset, total };
}

/**
 * GET /api/artists, over the index's shown copies.
 * @param {any} app @param {{ connected: () => boolean, notConnected: (res: any) => void, ensureIndex: () => Promise<any>, index: () => any }} deps
 */
function mountArtists(app, deps) {
  app.get("/api/artists", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.connected()) return deps.notConnected(res);
    try {
      await deps.ensureIndex();
      const ix = deps.index();
      res.json(artistsPage(ix ? ix.shown || ix.records : [], req.query));
    } catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });
}

module.exports = { artistsPage, mountArtists, SORTS, PAGE };
