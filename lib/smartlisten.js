// @ts-check
"use strict";
/*
 * smartlisten.js — what Smart Picks' seeds (smartseeds.js, Rouen's) read, made from THIS server's play log
 * (lib/plays.js) and the library index. Rouen counts an album played whole (95% of its tracks) and the tracks played on
 * their own; this log is one row per track listened to ({ts, album, artist, track}), with no player and no track count,
 * so here:
 *
 *   an album        a library record: its credits split as everywhere (search.splitArtistNames), its genre (its first
 *                   track's) and its year
 *   a row's album   the library record of that title — the one, or of several, the one whose credit names the row's
 *                   artist; never a coin toss between two (the old seeds counted a "Greatest Hits" play for every
 *                   "Greatest Hits" in the library)
 *   an album play   a sitting with that album: its tracks each within SITTING_GAP of the one before, at least
 *                   ALBUM_TRACKS different ones (an album played through, not sampled; an EP of fewer counts as its
 *                   tracks — the log can't tell a whole short record from a sampled long one)
 *   a track alone   any other row: a tenth as much, at most one a day an artist (smartseeds.js scoreArtists)
 *
 * listened() is what the Tune sheet lists: the genres and decades of the listening as it is untuned.
 */

const { scoreArtists, chooseSeeds, whyOf } = require("./smartseeds");
const { halfLifeOf, seedTune, defaultTune, describeTune } = require("./smarttune");

/** Tracks of one album this close together are one sitting. */
const SITTING_GAP = 60 * 60 * 1000;
/** This many different tracks in a sitting make it an album played (not sampled). */
const ALBUM_TRACKS = 4;
/** The seed slots. */
const SEED_CAP = 24;

const low = (/** @type {unknown} */ s) => String(s || "").toLowerCase().trim();

/**
 * @typedef {{ title?: string, subtitle?: string, genre?: string|null, year?: number|null, id?: unknown }} Rec
 * @typedef {{ ts: number, album?: string, artist?: string, track?: string }} Row
 * @param {{ records: () => Rec[], rows: () => Row[], split: (credit: string) => Array<{ name: string }>,
 *   canon: (name: string) => string, now?: () => number }} deps
 */
function createSeedInput(deps) {
  const now = deps.now || Date.now;
  /** @param {string} credit */
  const artistsOf = (credit) => deps.split(credit || "").map((a) => ({ canon: deps.canon(a.name), name: a.name })).filter((a) => a.canon);

  /** The library as smartseeds' albums, and the log as its album plays and tracks played alone. */
  function input() {
    /** @type {import("./smartseeds").Album[] & any[]} */
    const albums = [];
    /** @type {Map<string, any[]>} */
    const byTitle = new Map();
    for (const rec of deps.records() || []) {
      if (!rec || !rec.title) continue;
      const al = { key: low(rec.title) + "|" + low(rec.subtitle), title: String(rec.title), credits: artistsOf(rec.subtitle || ""),
        genres: rec.genre ? [String(rec.genre)] : [], year: Number.isFinite(rec.year) && rec.year ? Number(rec.year) : null };
      albums.push(al);
      const t = low(rec.title);
      if (!byTitle.has(t)) byTitle.set(t, []);
      /** @type {any[]} */ (byTitle.get(t)).push(al);
    }
    /** The library album a row names, or null. @param {Row} r */
    const albumOf = (r) => {
      const all = byTitle.get(low(r.album)) || [];
      if (all.length <= 1) return all[0] || null;
      const who = new Set(artistsOf(r.artist || "").map((a) => a.canon));
      const mine = all.filter((al) => al.credits.some((/** @type {any} */ c) => who.has(c.canon)));
      return mine.length === 1 ? mine[0] : null;
    };
    const rows = (deps.rows() || []).filter((r) => r && Number.isFinite(r.ts) && r.album).slice().sort((a, b) => a.ts - b.ts);
    /** Each album's sittings, in order. @type {Map<string, Array<{ start: number, last: number, tracks: Set<string>, rows: Row[] }>>} */
    const sittings = new Map();
    /** @type {Array<{ key: string|null, artists: Array<{ canon: string, name: string }>, ts: number }>} */
    const trackPlays = [];
    for (const r of rows) {
      const al = albumOf(r);
      if (!al) {   // not in the library: its artist may still be one of the library's
        trackPlays.push({ key: null, artists: artistsOf(r.artist || ""), ts: r.ts });
        continue;
      }
      const list = sittings.get(al.key) || [];
      const cur = list[list.length - 1];
      if (cur && r.ts - cur.last <= SITTING_GAP) { cur.last = r.ts; cur.tracks.add(low(r.track) || String(r.ts)); cur.rows.push(r); }
      else list.push({ start: r.ts, last: r.ts, tracks: new Set([low(r.track) || String(r.ts)]), rows: [r] });
      sittings.set(al.key, list);
    }
    /** @type {Array<{ key: string, ts: number }>} */
    const albumPlays = [];
    for (const [key, list] of sittings) {
      for (const s of list) {
        if (s.tracks.size >= ALBUM_TRACKS) { albumPlays.push({ key, ts: s.start }); continue; }
        for (const r of s.rows) trackPlays.push({ key, artists: artistsOf(r.artist || ""), ts: r.ts });
      }
    }
    return { albums, albumPlays, trackPlays };
  }

  /** Every artist scored, the Listening window [halfLifeDays] given. @param {Set<string>} hubs @param {number} [halfLifeDays] */
  function scored(hubs, halfLifeDays) {
    const i = input();
    return scoreArtists({ albums: i.albums, albumPlays: i.albumPlays, trackPlays: i.trackPlays, hubs, now: now(), halfLifeDays });
  }

  /**
   * The seeds under [tune] (smarttune.js; untuned when not given): each with its `name` and `canon`.
   * @param {Set<string>} hubs @param {import("./smarttune").Tune} [tune] @param {number} [cap]
   */
  function seeds(hubs, tune, cap) {
    const t = tune || defaultTune();
    return chooseSeeds(scored(hubs, halfLifeOf(t)), cap || SEED_CAP, seedTune(t));
  }

  /** The genres (the ten largest) and decades of the listening, untuned, each with its share. @param {Set<string>} hubs */
  function listened(hubs) {
    /** @type {Map<string, number>} */
    const genres = new Map();
    /** @type {Map<string, number>} */
    const decades = new Map();
    for (const r of scored(hubs).values()) {
      for (const [g, v] of r.share) genres.set(g, (genres.get(g) || 0) + v);
      for (const [d, v] of r.decades) decades.set(d, (decades.get(d) || 0) + v);
    }
    const list = (/** @type {Map<string, number>} */ m) => {
      const sum = [...m.values()].reduce((x, y) => x + y, 0);
      return [...m].filter(([, v]) => v > 0).map(([name, v]) => ({ name, share: Math.round(v / sum * 1000) / 1000 }));
    };
    return {
      genres: list(genres).sort((a, b) => b.share - a.share || (a.name < b.name ? -1 : 1)).slice(0, 10),
      decades: list(decades).sort((a, b) => (a.name === "unknown" ? 1 : b.name === "unknown" ? -1 : a.name < b.name ? -1 : 1)),
    };
  }

  return { input, seeds, listened };
}

/**
 * Why these picks (smartseeds.js whyOf) for a build: its seeds as [chosen], those MusicBrainz didn't know ([noMbid]),
 * the [tune] it was built with, and each stored pick's starting artists.
 * @param {string} day @param {ReturnType<typeof chooseSeeds>} chosen @param {string[]} noMbid
 * @param {import("./smarttune").Tune} tune @param {Array<{ artist: string, seeds?: string[] }>} picks
 */
function whyOfBuild(day, chosen, noMbid, tune, picks) {
  return whyOf(day, chosen, noMbid, Date.now(), { halfLifeDays: halfLifeOf(tune), tuned: describeTune(tune),
    picks: picks.map((p) => ({ artist: p.artist, seedNames: p.seeds || [] })) });
}

module.exports = { createSeedInput, whyOfBuild, SITTING_GAP, ALBUM_TRACKS, SEED_CAP };
