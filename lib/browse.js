// @ts-check
"use strict";
/*
 * browse.js — what the library's browse answers DECIDE, apart from asking Lyrion (moved out of index.js for the plugin's
 * port, bug-list item 70): an artist's albums, the decades, the "not played lately" pool. lms-plugin/MallardHelper/
 * Browse.pm is the plugin's copy, held to this one by lib/plugin-parity.test.js. Change one, change both.
 */
const search = require("./search");

/** The albums the lists show: one per album, its main version (item 64). @param {any} index */
const shown = (index) => index.shown || index.records;

/**
 * The spellings Lyrion's own (literal) artist search must be run for: [artist] and every stylised spelling of the same
 * artist in the library ("Pink" won't find "P!nk"), six at most. @param {any} index @param {string} artist
 * @returns {string[]}
 */
function artistSpellings(index, artist) {
  const key = search.artistKey(artist) || search.normalize(artist);
  const spellings = new Set([artist]);
  for (const al of index.records) {
    for (const a of (al.artistNames || [])) {
      if ((a.k || a.n) === key) spellings.add(a.name);
      if (spellings.size >= 6) break;
    }
  }
  return [...spellings];
}

/**
 * An artist's albums (GET /api/artist-albums[?sort=year|year_asc|title], newest first unless asked): PRIMARY where the artist is a main artist, FEATURED where only credited
 * (a guest, or named in the subtitle). [lmsIds] are the Lyrion album ids its contributors appear on (their own search,
 * best-effort): each adds its album's main version — primary if billed there, else featured.
 * @param {any} index @param {string} artist @param {string[]} lmsIds @param {(rec: any) => any} albumOut
 */
function artistAlbums(index, artist, lmsIds, albumOut, sort = "year") {
  const key = search.artistKey(artist) || search.normalize(artist);
  const norm = search.normalize(artist);
  const isMain = (/** @type {any} */ al) => (al.mainArtists || []).some((/** @type {any} */ a) => (a.k || a.n) === key);
  const isCredited = (/** @type {any} */ al) => (al.artistNames || []).some((/** @type {any} */ a) => (a.k || a.n) === key) ||
    (norm && search.normalize(al.subtitle || "").includes(norm));
  const primary = new Map(), featured = new Map();   // offset → record
  for (const al of shown(index)) {
    if (isMain(al)) primary.set(al.offset, al);
    else if (isCredited(al)) featured.set(al.offset, al);
  }
  for (const id of lmsIds) {
    const hit = index.byId.get(String(id)), rec = hit && hit.versionOf !== undefined ? index.byOffset.get(hit.versionOf) : hit;   // its album's main (item 64)
    if (!rec || primary.has(rec.offset)) continue;
    if (isMain(rec)) { featured.delete(rec.offset); primary.set(rec.offset, rec); }
    else featured.set(rec.offset, rec);
  }
  const byTitle = (/** @type {any} */ a, /** @type {any} */ b) => (a.title || "").localeCompare(b.title || "");
  // the owner's order (item 76): newest first (the default), oldest first, or A–Z; an album with no year after the dated
  const yearOf = (/** @type {any} */ a) => (Number(a.year) > 0 ? Number(a.year) : 0);
  const order = (/** @type {any} */ a, /** @type {any} */ b) => sort === "title" ? byTitle(a, b)
    : (Number(!yearOf(a)) - Number(!yearOf(b))) || (sort === "year_asc" ? yearOf(a) - yearOf(b) : yearOf(b) - yearOf(a)) || byTitle(a, b);
  return { artist, primary: [...primary.values()].sort(order).map(albumOut), featured: [...featured.values()].sort(order).map(albumOut) };
}

/** GET /api/filters/decades: each decade with albums, newest first, in the filter sheet's shape. @param {any} index */
function decades(index) {
  const counts = new Map();   // 1990 → n
  for (const rec of shown(index)) {
    if (!rec.year || rec.year < 1000) continue;
    const start = Math.floor(rec.year / 10) * 10;
    counts.set(start, (counts.get(start) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[0] - a[0])
    .map(([start, n]) => ({ title: start + "s", subtitle: n + (n === 1 ? " album" : " albums") }));
}

/**
 * The albums not played in [months] (Home's "Not played in 6 months"): every shown album whose title isn't among the
 * play log's since then. @param {any} index @param {Set<string>} heard lib/plays.js getPlayedTitlesSince(cutoff)
 */
function unplayedPool(index, heard) {
  return shown(index).filter((/** @type {any} */ rec) => {
    const t = (rec.title || "").toLowerCase().trim();
    return !(t && heard.has(t));
  });
}

/** [n] distinct places of [len], drawn at random. @param {number} len @param {number} n @returns {number[]} */
function draw(len, n) {
  const picked = new Set();
  while (picked.size < Math.min(n, len)) picked.add(Math.floor(Math.random() * len));
  return [...picked];
}

/**
 * A library record by album name (+ artist when there is one), where Lyrion hands back a title but no id: an exact
 * title+artist match, else the ONE album with that title — two without an artist to tell them apart is a coin toss.
 * @param {any} index @param {any} title @param {any} artist
 */
function findRecordByName(index, title, artist) {
  const nT = search.normalize(String(title || ""));
  if (!nT) return null;
  const nA = search.normalize(String(artist || ""));
  const hits = index.records.filter((/** @type {any} */ r) => r.nTitle === nT);
  if (!hits.length) return null;
  if (nA) { const exact = hits.find((/** @type {any} */ r) => r.nArtist === nA); if (exact) return exact; }
  return hits.length === 1 ? hits[0] : null;
}

/**
 * The library ALBUM a plugin's row or a streaming row names (the MPP's finders, a service row's "in your library"): as
 * findRecordByName, but an artist the row names must BE the album's (folded as normalize or artistKey, the scanned
 * artist too) — never the one album that merely shares the title. Owner, 1 Dec: Listen Later's "DJ Plead – Please" was
 * shown as Pet Shop Boys' Please, the library's only "Please". With no artist named, the one album with that title.
 * @param {any} index @param {any} title @param {any} artist
 */
function findAlbumByName(index, title, artist) {
  const nT = search.normalize(String(title || ""));
  if (!nT) return null;
  const hits = index.records.filter((/** @type {any} */ r) => r.nTitle === nT);
  if (!hits.length) return null;
  const a = String(artist || "").trim();
  const nA = search.normalize(a), kA = search.artistKey(a);
  if (!nA && !kA) return hits.length === 1 ? hits[0] : null;
  return hits.find((/** @type {any} */ r) => (!!nA && r.nArtist === nA)
    || (!!kA && (search.artistKey(r.subtitle) === kA || search.artistKey(r.origArtist) === kA))) || null;
}

/**
 * The play log's albums, newest first, each once (title+artist), at most [limit], played within [sinceMs] of [now]
 * (lib/plays.js recentAlbums). Sorted by ts, not walked backwards: "newest first" is the contract.
 * @param {any[]} rows @param {number} limit @param {number} sinceMs @param {number} now
 */
function recentAlbums(rows, limit, sinceMs, now) {
  const cutoff = Number.isFinite(sinceMs) && sinceMs > 0 ? now - sinceMs : 0;
  const cap = Number.isFinite(limit) && limit > 0 ? limit : 30;
  const seen = new Set();
  const out = [];
  const byNewest = rows.filter((r) => r && r.album).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  for (const r of byNewest) {
    if (out.length >= cap) break;
    if (cutoff && !(r.ts >= cutoff)) continue;
    const title = String(r.album).trim();
    const artist = String(r.artist || "").trim();
    if (!title) continue;
    const key = title.toLowerCase() + "|" + artist.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, artist, ts: r.ts || 0 });
  }
  return out;
}

/**
 * Home's "Recently played" (GET /api/home/history): the last 30 days' albums still in the library, each its main version
 * (item 64) and each once, at most [count]. @param {any} index @param {any[]} rows the play log @param {number} count @param {number} now
 */
function history(index, rows, count, now) {
  const out = [];
  for (const r of recentAlbums(rows, count * 2, 30 * 24 * 60 * 60 * 1000, now)) {
    if (out.length >= count) break;
    const hit = findRecordByName(index, r.title, r.artist), rec = hit && hit.versionOf !== undefined ? index.byOffset.get(hit.versionOf) : hit;
    // A play naming an album no longer here is skipped, never a tile that opens nothing; two copies (or a set's parts)
    // played are ONE album, at the newest play's place (item 129).
    if (rec && !out.includes(rec)) out.push(rec);
  }
  return out;
}

/** FNV-1a over UTF-16 code units, unsigned 32-bit (the Album of the Day's pick from the date). @param {string} str */
function fnv1aHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * "More by" on the Shelf's album view (GET /api/album/more): the other albums whose main artists include [artist]'s LEAD
 * one (by artistKey: P!nk is Pink), newest first, 24 at most, the album itself left out; nothing for no artist.
 * @param {any[]} records the shown albums @param {string} title @param {string} artist
 */
function albumMore(records, title, artist) {
  const lead = search.mainArtistNames(artist)[0];
  if (!lead) return { artist, by: [] };
  const by = records
    .filter((r) => !(r.title === title && r.subtitle === artist) && search.mainArtistNames(r.subtitle || "").some((/** @type {any} */ m) => m.k === lead.k))
    .sort((a, b) => (b.year || 0) - (a.year || 0) || String(a.title).localeCompare(String(b.title)))
    .slice(0, 24)
    .map((r) => ({ offset: r.offset, title: r.title, subtitle: r.subtitle, image_key: r.image_key || null, year: r.year || null }));
  return { artist: lead.name, by };
}

/**
 * The merges screen (GET /api/albums/merges): each merge, newest first, with its live album when it is in the library —
 * one whose albums have left still lists, so it can be undone. [doc] is album-merges.json as stored; [records] null when
 * the library can't be read. @param {any} doc @param {any[]|null} records
 */
function mergesList(doc, records) {
  const rows = (Array.isArray(doc) ? doc : (doc && Array.isArray(doc.entries) ? doc.entries : []))
    .filter((/** @type {any} */ r) => r && r.id && Array.isArray(r.parts) && r.parts.length >= 2)   // lib/albummerges.js load
    .sort((/** @type {any} */ a, /** @type {any} */ b) => (b.at || 0) - (a.at || 0));
  const byKey = records ? new Map(records.filter((r) => r.mergeId).map((r) => [r.mergeId, r])) : null;
  return {
    total: rows.length,
    merges: rows.map((/** @type {any} */ m) => {
      const live = byKey && byKey.get(m.id);
      return { id: m.id, title: m.title, artist: m.artist, at: m.at, parts: m.parts.map((/** @type {any} */ p) => ({ title: p.title, artist: p.artist })),
        part_count: m.parts.length, offset: live ? live.offset : null, image_key: live ? live.image_key : null, present: live ? (live.partCount || 0) : 0 };
    }),
  };
}

module.exports = { albumMore, mergesList, artistSpellings, artistAlbums, decades, unplayedPool, draw, findRecordByName, findAlbumByName, recentAlbums, history, fnv1aHash };
