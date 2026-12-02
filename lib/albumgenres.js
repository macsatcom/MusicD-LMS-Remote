// @ts-check
"use strict";
/*
 * EVERY GENRE OF AN ALBUM (bug-list items 74/78, owner 2 Dec: "are you using multiple genres per album or just 1?").
 * Lyrion keeps several genres per track (a tag "Rock; Alternative" split on its separators — Roon's Style, as Picard
 * writes it) in genre_track; Mallard kept ONE per album, its first track's first, so an album filed first under
 * "Alternative Rock" never counted as Rock on the Shelf or in the Library's Focus. Now a record carries `genres`: its
 * MAIN genre first (the first track's first, as before — `genre`, which sorting reads), then every other genre of its
 * tracks, those on most tracks first. lms-plugin/MallardHelper/AlbumGenres.pm is the plugin's copy
 * (lib/plugin-parity.test.js holds the two alike).
 */

/**
 * The album's genres in order: [main] first, then [counts] (each [name, tracks]) by most tracks, then name.
 * @param {string|null|undefined} main @param {Array<[string, number]>} counts @returns {string[]}
 */
function orderGenres(main, counts) {
  const rest = (counts || []).filter((c) => c && c[0]).slice()
    .sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0) || (String(a[0]) < String(b[0]) ? -1 : String(a[0]) > String(b[0]) ? 1 : 0));
  return unionGenres([main ? [main] : [], rest.map((c) => String(c[0]))]);
}

/**
 * The lists joined in order, each name once (exactly as written: Lyrion keeps one row per name).
 * @param {Array<any[]|null|undefined>} lists @returns {string[]}
 */
function unionGenres(lists) {
  /** @type {string[]} */ const out = [];
  for (const l of lists) for (const g of Array.isArray(l) ? l : []) { const s = g == null ? "" : String(g); if (s && !out.includes(s)) out.push(s); }
  return out;
}

/**
 * An album record's genres: `genres` when it has them, else its one `genre`.
 * @param {any} rec @returns {string[]}
 */
function genresOf(rec) {
  if (rec && Array.isArray(rec.genres) && rec.genres.length) return rec.genres.map(String);
  return rec && rec.genre ? [String(rec.genre)] : [];
}

/**
 * Stamps [rec] with its genres from [factsOf] (a Lyrion album id → its facts, whose `genres` is in order and `genre` the
 * main one): its own genre first, then its primary part's, then every other part's (a merged multi-disc set); `genre`
 * is filled when the record had none.
 * @param {any} rec @param {(id: string) => any} factsOf
 */
function stamp(rec, factsOf) {
  const ids = Array.isArray(rec.partIds) && rec.partIds.length ? rec.partIds.map(String) : [String(rec.id)];
  const lists = ids.map((id) => { const f = factsOf(id); return f ? (Array.isArray(f.genres) && f.genres.length ? f.genres : f.genre ? [f.genre] : []) : []; });
  const all = unionGenres([rec.genre ? [rec.genre] : [], ...lists]);
  if (!all.length) return;
  if (!rec.genre) rec.genre = all[0];
  rec.genres = all;
}

module.exports = { orderGenres, unionGenres, genresOf, stamp };
