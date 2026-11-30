// @ts-check
"use strict";
/*
 * discography.js — an artist's albums on the streaming services, and an album's versions (owner, bug-list items 32 and
 * 33; Mandarin's artist-discography and Versions). Through the MPP's generic engine (lib/apps.js) and each app's OWN
 * search (lib/appsearch.js), with no per-service code: the services a pick is looked for on (lib/smartsources.js
 * services: Qobuz first, then TIDAL, Deezer, Spotify), each asked for the artist —
 *   - its search's artist row, known by its name (artistKey), on the answer or one level down in its folders (Artists);
 *   - that artist's page: its albums, or its folders of them (Albums, EPs & Singles…), each judged by its rows (never a
 *     translated name: lib/appsearch.js mostlyAlbums), read up to 200;
 *   - else, no artist row, the albums the search found credited to them.
 * Each kept 15 minutes per artist and player (the engine's tokens live 30).
 *
 *   GET /api/artist-discography?artist=&zone=   { artist, heading, albums: [row + service] } — the albums the library
 *       hasn't, one edition each (the plain one first), newest first, an album two services have under the first;
 *       a row the MPP knows as a library album (album_offset) is the library's and isn't here.
 *   GET /api/album/versions?offset=&zone=        { versions: [...] } — the library's albums by the same artist with the
 *       same title, whatever the edition words (lib/album-version.js) and the year, and the services' editions of it
 *       the library hasn't: { kind: "library", album, label, source, current } | { kind: "service", row, label, source }.
 */
const { isAlbum, mostlyAlbums } = require("./appsearch");
const { splitVersion } = require("./album-version");

const KEEP_MS = 15 * 60 * 1000;
const NAMES = { qobuz: "Qobuz", tidal: "TIDAL", deezer: "Deezer", spotty: "Spotify" };
/** A row that opens a page, not an album. @param {any} r */
const opens = (r) => !!r && (r.kind === "node" || r.kind === "playable") && !!r.go && !r.album_page && !r.album;

/**
 * An album's title as one record, whatever edition it is: its edition parts (lib/album-version.js), a year in brackets
 * and the service's marks (" (Hi-Res)", " [E]"…: bareTitle) taken off. "Live", "Remix" and the like stay: another record.
 * @param {string} title @param {(t: string) => string} bareTitle @returns {{ base: string, edition: string }}
 */
function baseOf(title, bareTitle) {
  let t = bareTitle(String(title || "")).trim(), edition = "";
  for (let k = 0; k < 3; k++) {
    const year = /\s*[([]((?:19|20)\d\d)[)\]]\s*$/.exec(t);
    if (year && year.index > 0) { edition = (year[1] + (edition ? " · " + edition : "")); t = t.slice(0, year.index).trim(); continue; }
    const v = splitVersion(t);
    if (!v) break;
    edition = v.version + (edition ? " · " + edition : "");
    t = v.base;
  }
  return { base: t, edition };
}

/**
 * @param {{ engine: () => any, appSearch: () => any, services: (pid: string) => Promise<string[]>, artistKey: (s: string) => string,
 *   normalize: (s: string) => string, bareTitle: (t: string) => string, log: any, now?: () => number }} deps
 */
function makeDiscography(deps) {
  const now = deps.now || Date.now;
  /** @type {Map<string, { at: number, value: Promise<any[]> }>} */
  const kept = new Map();
  const key = (/** @type {string} */ t) => deps.normalize(baseOf(t, deps.bareTitle).base);
  /** A row's artist: the album page's second line, "(Year)" off. @param {any} r */
  const artistOf = (r) => String(r.subtitle || "").replace(/\s*\(\d{4}\)\s*$/, "").trim();

  /** Every album of [artist] on app [tag] (the engine's rows, each marked with its service), or []. */
  async function onService(/** @type {string} */ tag, /** @type {string} */ artist, /** @type {string} */ pid) {
    const engine = deps.engine(), s = deps.appSearch();
    if (!engine || !s) return [];
    const want = deps.artistKey(artist);
    const r = await s.search(tag, artist, pid, 50);
    if (!r || r.none || !r.menu) return [];
    const top = r.menu.rows || [];
    const isArtist = (/** @type {any} */ x) => opens(x) && deps.artistKey(String(x.title || "")) === want;
    let row = top.find(isArtist);
    for (const f of top.filter(opens).slice(0, 3)) {   // its Artists folder
      if (row) break;
      row = ((await engine.browse(f.go, pid, 0, 50)) || { rows: [] }).rows.find(isArtist);
    }
    /** @type {any[]} */ let albums = [];
    if (row) {
      const page = await engine.browse(row.go, pid, 0, 200);
      const rows = (page && page.rows) || [];
      if (mostlyAlbums(rows)) albums = rows.filter(isAlbum);
      else for (const f of rows.filter(opens).slice(0, 4)) {   // its Albums, EPs & Singles… (by their rows)
        const m = await engine.browse(f.go, pid, 0, 200);
        if (m && mostlyAlbums(m.rows || [])) albums = albums.concat(m.rows.filter(isAlbum));
      }
    } else {
      const found = r.albums ? r.albums.rows : top.filter(isAlbum);
      albums = found.filter((/** @type {any} */ a) => deps.artistKey(artistOf(a)) === want);
    }
    return albums.map((a) => ({ ...a, service: tag }));
  }

  /**
   * Every service's albums of [artist] for [pid], the services in their order (kept 15 minutes; a service that fails is
   * left out, and forgets the keeping so it is asked again next time).
   * @param {string} artist @param {string} pid @returns {Promise<any[]>}
   */
  function all(artist, pid) {
    const k = deps.artistKey(artist) + "|" + pid, hit = kept.get(k);
    if (hit && now() - hit.at < KEEP_MS) return hit.value;
    const value = (async () => {
      let out = /** @type {any[]} */ ([]), failed = false;
      for (const tag of await deps.services(pid)) {
        try { out = out.concat(await onService(tag, artist, pid)); }
        catch (e) { failed = true; deps.log.debug(`discography: ${tag} for ${artist}:`, /** @type {Error} */ (e).message); }
      }
      if (failed) kept.delete(k);
      return out;
    })();
    kept.set(k, { at: now(), value });
    value.catch(() => kept.delete(k));
    return value;
  }

  /**
   * The albums the library hasn't, one edition each, newest first: what the artist page adds (item 32).
   * @param {any[]} rows from all() @param {Set<string>} owned the library's albums of the artist, by key()
   */
  function missing(rows, owned) {
    /** @type {Map<string, any>} */ const one = new Map();
    for (const r of rows) {
      if (r.album || Number.isInteger(r.album_offset)) continue;   // the MPP knows it as the library's
      const k = key(r.title);
      if (!k || owned.has(k)) continue;
      const was = one.get(k);
      // the first service's (Qobuz first), and of its editions the plain one
      if (!was || (was.service === r.service && baseOf(was.title, deps.bareTitle).edition && !baseOf(r.title, deps.bareTitle).edition)) one.set(k, r);
    }
    return [...one.values()].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
  }

  /** The heading for the services [rows] come from: "More on Qobuz", "More on Qobuz and TIDAL". @param {any[]} rows */
  function heading(rows) {
    const order = Object.keys(NAMES), at = (/** @type {string} */ t) => (order.indexOf(t) + 1) || 99;
    const names = [...new Set(rows.map((r) => String(r.service)))].sort((a, b) => at(a) - at(b)).map((t) => /** @type {any} */ (NAMES)[t] || t);
    return names.length ? "More on " + (names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]) : "";
  }

  return { all, missing, heading, key, baseOf: (/** @type {string} */ t) => baseOf(t, deps.bareTitle), bare: deps.bareTitle, forget: () => kept.clear() };
}

/**
 * The routes. [records]: the index's albums; [albumOut]: a record as the apps' album; [player]: the player for a room.
 * @param {any} app @param {ReturnType<typeof makeDiscography>} disc
 * @param {{ connected: (res: any) => boolean, player: (zone: any) => string, records: () => any[], record: (offset: number) => any,
 *   albumOut: (rec: any) => any, artistKey: (s: string) => string, log: any }} deps
 */
function mountDiscography(app, disc, deps) {
  /** The library's albums whose artist is [artist]. @param {string} artist */
  const byArtist = (artist) => { const k = deps.artistKey(artist); return deps.records().filter((r) => deps.artistKey(r.subtitle || "") === k); };

  app.get("/api/artist-discography", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.connected(res)) return;
    const artist = String(req.query.artist || "").trim();
    if (!artist) return res.status(400).json({ error: "artist required" });
    const pid = deps.player(req.query.zone);
    if (!pid) return res.json({ artist, heading: "", albums: [] });
    try {
      const owned = new Set(byArtist(artist).map((r) => disc.key(r.title)));
      const albums = disc.missing(await disc.all(artist, pid), owned);
      res.json({ artist, heading: disc.heading(albums), albums });
    } catch (e) {
      deps.log.debug("discography:", /** @type {Error} */ (e).message);
      res.status(503).json({ artist, heading: "", albums: [], error: "The streaming services didn’t answer" });
    }
  });

  app.get("/api/album/versions", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.connected(res)) return;
    const rec = deps.record(Number(req.query.offset));
    if (!rec) return res.status(404).json({ error: "That album isn't in the library any more" });
    const artist = String(rec.subtitle || ""), k = disc.key(rec.title);
    const label = (/** @type {string} */ title, /** @type {any} */ year) => disc.baseOf(title).edition || (year ? year + " release" : "Original");
    const own = byArtist(artist).filter((r) => disc.key(r.title) === k);
    /** @type {any[]} */ const versions = own.map((r) => ({ kind: "library", album: deps.albumOut(r), label: label(r.title, r.year),
      source: r.extid ? (/^(tidal|wimp):/i.test(String(r.extid)) ? "tidal" : /^qobuz:/i.test(String(r.extid)) ? "qobuz" : "library") : "library", current: r.offset === rec.offset }));
    const pid = deps.player(req.query.zone);
    let complete = true;
    if (pid) {
      try {
        // the same title as one the library has is that version (its files, or its import); two services' alike, one
        const named = (/** @type {string} */ t) => deps.artistKey(disc.bare(t));
        const seen = new Set(own.map((r) => named(r.title)));
        for (const r of await disc.all(artist, pid)) {
          if (r.album || Number.isInteger(r.album_offset) || disc.key(r.title) !== k) continue;
          const t = named(r.title);
          if (seen.has(t)) continue;
          seen.add(t);
          versions.push({ kind: "service", row: r, label: label(r.title, r.year), source: r.service });
        }
      } catch (e) { complete = false; deps.log.debug("versions:", /** @type {Error} */ (e).message); }
    }
    res.json({ versions, complete });
  });
}

module.exports = { makeDiscography, mountDiscography, baseOf, NAMES };
