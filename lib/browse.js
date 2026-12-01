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
 * An artist's albums (GET /api/artist-albums): PRIMARY where the artist is a main artist, FEATURED where only credited
 * (a guest, or named in the subtitle). [lmsIds] are the Lyrion album ids its contributors appear on (their own search,
 * best-effort): each adds its album's main version — primary if billed there, else featured.
 * @param {any} index @param {string} artist @param {string[]} lmsIds @param {(rec: any) => any} albumOut
 */
function artistAlbums(index, artist, lmsIds, albumOut) {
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
  return { artist, primary: [...primary.values()].map(albumOut).sort(byTitle), featured: [...featured.values()].map(albumOut).sort(byTitle) };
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

module.exports = { artistSpellings, artistAlbums, decades, unplayedPool, draw };
