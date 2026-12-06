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
 *       same title whatever the edition words (lib/album-version.js), and the services' editions of it the library
 *       hasn't: { kind: "library", album, label, source, current } | { kind: "service", row, label, source }. The
 *       services' are found by searching each for "artist title" (item 63: the artist page's walk found none), all at
 *       once, 15 s each, kept 15 minutes. Mandarin's rule: the same title from another year with NO edition words is
 *       another record (Peter Gabriel's four), not a version; one with edition words, or a year apart, is.
 */
const { isAlbum, mostlyAlbums } = require("./appsearch");
const { splitVersion, GENERIC } = require("./album-version");
const { isDiscMark } = require("./discsets");

const KEEP_MS = 15 * 60 * 1000;
const ASK_MS = 15 * 1000;   // one service's editions search
/** What joins an artist's credits ("A & B", "A, B", "A feat. B"): each part is an artist of the album. */
const PARTS = /\s*(?:,|&|\/|;|\+|\bfeat\.?|\bfeaturing\b|\bft\.?|\bwith\b)\s*/i;
const NAMES = { qobuz: "Qobuz", tidal: "TIDAL", deezer: "Deezer", spotty: "Spotify" };
/** A row that opens a page, not an album. @param {any} r */
const opens = (r) => !!r && (r.kind === "node" || r.kind === "playable") && !!r.go && !r.album_page && !r.album;

/**
 * An album's title as one record, whatever edition it is: its edition parts (lib/album-version.js), a year in brackets
 * and the service's marks (" (Hi-Res)", " [E]"…: bareTitle) taken off, then every other bracket but a disc's (item 121).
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
  // Every other bracket, anywhere, is the record's edition too (item 121, owner: "it must ignore anything in (), [], {}"
  // — MC5's "10 More (Live)" is "10 More"), except one that names a disc ("(Disc 2)", "(2)": lib/discsets.js).
  const kept = [];
  let rest = t;
  for (let k = 0; k < 3; k++) {
    rest = rest.replace(/\s*(?:\(([^()]*)\)|\[([^[\]]*)\]|\{([^{}]*)\})/g, (all, a, b, c) => {
      const inner = String(a ?? b ?? c ?? "").trim();
      if (isDiscMark(inner)) return all;
      if (inner) kept.push(inner);
      return " ";
    });
  }
  rest = rest.replace(/\s+/g, " ").trim();
  if (kept.length && rest) { t = rest; edition = kept.join(" · ") + (edition ? " · " + edition : ""); }
  return { base: t, edition };
}

/** @typedef {{ artistKey: (s: string) => string, normalize: (s: string) => string, bareTitle: (t: string) => string }} Fold */
/** An album title's key as one record. @param {string} t @param {Fold} f */
const keyOf = (t, f) => f.normalize(baseOf(t, f.bareTitle).base);
/** A row's artist: the album page's second line, "(Year)" off. @param {any} r */
const artistOf = (r) => String(r.subtitle || "").replace(/\s*\(\d{4}\)\s*$/, "").trim();

/**
 * The albums the library hasn't, one edition each, newest first: what the artist page adds (item 32).
 * @param {any[]} rows every service's albums @param {Set<string>} owned the library's albums of the artist, by keyOf @param {Fold} f
 */
function missing(rows, owned, f) {
  /** @type {Map<string, any>} */ const one = new Map();
  for (const r of rows) {
    if (r.album || Number.isInteger(r.album_offset)) continue;   // the MPP knows it as the library's
    const k = keyOf(r.title, f);
    if (!k || owned.has(k)) continue;
    const was = one.get(k);
    // the first service's (Qobuz first), and of its editions the plain one
    if (!was || (was.service === r.service && baseOf(was.title, f.bareTitle).edition && !baseOf(r.title, f.bareTitle).edition)) one.set(k, r);
  }
  return [...one.values()].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
}

/** The heading for the services [rows] come from: "More on Qobuz", "More on Qobuz and TIDAL". @param {any[]} rows */
function heading(rows) {
  const order = Object.keys(NAMES), at = (/** @type {string} */ t) => (order.indexOf(t) + 1) || 99;
  const names = [...new Set(rows.map((r) => String(r.service)))].sort((a, b) => at(a) - at(b)).map((t) => /** @type {any} */ (NAMES)[t] || t);
  return names.length ? "More on " + (names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]) : "";
}

/** Whether [sub] (a row's artist line) credits [artist], or one of its parts does (either way round). @param {string} sub @param {string} artist @param {Fold} f */
function credits(sub, artist, f) {
  const mine = artist.split(PARTS).map(f.artistKey).filter(Boolean), theirs = sub.split(PARTS).map(f.artistKey).filter(Boolean);
  return f.artistKey(sub) === f.artistKey(artist) || theirs.some((t) => mine.includes(t));
}

/** A search answer's editions of [artist]'s record [k] (rows not yet marked with their service). @param {any[]} rows @param {string} artist @param {string} k @param {Fold} f */
const editionRows = (rows, artist, k, f) => rows.filter((a) => isAlbum(a) && keyOf(a.title, f) === k && credits(artistOf(a), artist, f));

/** Mandarin's rule: [a] is a version of [rec] with an edition word on either, a year unknown, or a year apart at most —
 * else another record (Peter Gabriel's four). @param {any} a @param {any} rec @param {Fold} f */
function joins(a, rec, f) {
  const edition = (/** @type {string} */ t) => baseOf(t, f.bareTitle).edition;
  const t = f.normalize(baseOf(rec.title, f.bareTitle).base);   // a title one artist gives several records (owner, 2 Dec: else any year joins)
  const ambiguous = GENERIC.has(t) || f.artistKey(t) === f.artistKey(String(rec.subtitle || rec.artist || ""));
  return a === rec || !!edition(a.title) || !!edition(rec.title) || !a.year || !rec.year || Math.abs(Number(a.year) - Number(rec.year)) <= 1 || !ambiguous;
}

/** A service album's id in a url or an extid ("tidal://album:123", "wimp:album:123"), or "". @param {any} s */
const albumIdOf = (s) => { const m = /album[:/]+([A-Za-z0-9]+)/i.exec(String(s || "")); return m ? m[1] : ""; };

/** Where a library copy is from. @param {any} r */
const sourceOf = (r) => {
  const x = r.extid ? String(r.extid) : "";
  if (/^(tidal|wimp):/i.test(x)) return "tidal";
  if (/^qobuz:/i.test(x)) return "qobuz";
  if (/^spotify:/i.test(x)) return "spotify";
  const m = /^music247e:(yousee|telmore):/i.exec(x);
  return m ? m[1].toLowerCase() : "library";
};

/**
 * An album's versions (item 33/64/67): its library copies [own], and the services' editions [rows] that aren't the
 * library's own import, nor another record (Mandarin's rule), each once — the open one first, then by year.
 * @param {any} rec @param {any[]} own @param {any[]} rows @param {Fold} f @param {(rec: any) => any} out @param {(offset: number) => any} record
 * @returns {{ versions: any[], found: number, left: any[] }}
 */
function versionsOf(rec, own, rows, f, out, record) {
  const label = (/** @type {string} */ title, /** @type {any} */ year) => baseOf(title, f.bareTitle).edition || (year ? year + " release" : "Original");
  /** @type {any[]} */ const versions = own.map((r) => ({ kind: "library", album: { ...out(r), year: Number(r.year) || null }, label: label(r.title, r.year), source: sourceOf(r), current: r.offset === rec.offset, main: own.length > 1 && r.versionOf === undefined }));
  // EVERY COPY, with where it is from (owner, item 67; Mandarin lists each copy): a service's album is a version unless it
  // IS the copy the library holds from that same service (its import) — your files' copy never hides Qobuz's or TIDAL's,
  // nor the MPP's "this is the library's" mark one service's copy behind another's
  const bareKey = (/** @type {string} */ t) => f.artistKey(f.bareTitle(t));
  // by the album's id when both say one (a TIDAL row's url, the import's extid: its other releases and its explicit or clean
  // twin are other copies, item 80), else by its names
  const imported = (/** @type {string} */ src, /** @type {string} */ t, /** @type {any} */ y, /** @type {string} */ id) => own.some((r) => sourceOf(r) === src
    && (id && albumIdOf(r.extid) ? albumIdOf(r.extid) === id : bareKey(r.title) === bareKey(t) && (!r.year || !y || Number(r.year) === Number(y))));
  const seen = new Set(), left = /** @type {any[]} */ ([]);
  for (const r of rows) {
    const markedAt = Number.isInteger(r.album_offset) ? r.album_offset : r.album && Number.isInteger(r.album.offset) ? r.album.offset : null;
    const marked = markedAt === null ? null : record(markedAt);
    const id = albumIdOf(r.url);
    const why = marked && sourceOf(marked) === r.service && !(id && albumIdOf(marked.extid) && albumIdOf(marked.extid) !== id) ? "the library's own import"
      : !joins(r, rec, f) ? "another year, no edition words" : imported(r.service, r.title, r.year, id) ? "the library's own import" : null;
    const once = r.service + "|" + f.artistKey(String(r.title || "")) + "|" + (Number(r.year) || "") + "|" + (r.image_key || "");
    if (why || seen.has(once)) { left.push({ service: r.service, title: r.title, year: r.year || null, why: why || "the same copy twice" }); continue; }
    seen.add(once);
    const { album, album_offset, ...row } = r;   // a service's copy opens as its service's page, not the library's
    void album; void album_offset;
    versions.push({ kind: "service", row, label: label(r.title, r.year), source: r.service });
  }
  const yearOf = (/** @type {any} */ v) => Number((v.kind === "service" ? v.row : v.album).year) || 9999;
  versions.sort((a, b) => Number(b.current || false) - Number(a.current || false) || yearOf(a) - yearOf(b));
  return { versions, found: rows.length, left };
}

/**
 * @param {{ engine: () => any, appSearch: () => any, services: (pid: string) => Promise<string[]>, artistKey: (s: string) => string,
 *   normalize: (s: string) => string, bareTitle: (t: string) => string, log: any, now?: () => number }} deps
 */
function makeDiscography(deps) {
  const now = deps.now || Date.now;
  /** @type {Map<string, { at: number, value: Promise<any[]> }>} */
  const kept = new Map();
  const fold = { artistKey: deps.artistKey, normalize: deps.normalize, bareTitle: deps.bareTitle };
  const key = (/** @type {string} */ t) => keyOf(t, fold);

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

  /** App [tag]'s editions of [artist]'s [base] (key [k]): its own search for "artist title", its albums folder read to 100. */
  async function editionsOn(/** @type {string} */ tag, /** @type {string} */ artist, /** @type {string} */ base, /** @type {string} */ k, /** @type {string} */ pid) {
    const engine = deps.engine(), s = deps.appSearch();
    if (!engine || !s) return [];
    const r = await s.search(tag, artist + " " + base, pid, 50);
    if (!r || r.none || !r.menu) return [];
    let rows = r.menu.rows || [];
    if (r.albums) rows = (((await engine.browse(r.albums.go, pid, 0, 100)) || {}).rows) || r.albums.rows;
    return editionRows(rows, artist, k, fold).map((/** @type {any} */ a) => ({ ...a, service: tag }));
  }

  /**
   * Every service's editions of [artist]'s [title] for [pid], in the services' order: asked all at once, 15 s each, kept
   * 15 minutes (a service that fails or is slow is left out, and the keeping forgotten so it is asked again).
   * @param {string} artist @param {string} title @param {string} pid @returns {Promise<any[]>}
   */
  function editions(artist, title, pid) {
    const k = key(title), at = "v|" + deps.artistKey(artist) + "|" + k + "|" + pid, hit = kept.get(at);
    if (hit && now() - hit.at < KEEP_MS) return hit.value;
    const base = baseOf(title, deps.bareTitle).base;
    const value = (async () => {
      let failed = false;
      const each = await Promise.all((await deps.services(pid)).map((tag) => new Promise((ok) => {
        const t = setTimeout(() => { failed = true; deps.log.debug(`versions: ${tag} for ${artist} – ${base}: too slow`); ok([]); }, ASK_MS);
        if (t.unref) t.unref();
        editionsOn(tag, artist, base, k, pid).then((v) => { clearTimeout(t); ok(v); }, (e) => {
          clearTimeout(t); failed = true; deps.log.debug(`versions: ${tag} for ${artist} – ${base}:`, /** @type {Error} */ (e).message); ok([]);
        });
      })));
      if (failed) kept.delete(at);
      return each.flat();
    })();
    kept.set(at, { at: now(), value });
    return value;
  }

  return { all, editions, missing: (/** @type {any[]} */ rows, /** @type {Set<string>} */ owned) => missing(rows, owned, fold), heading, key, fold, forget: () => kept.clear() };
}

/**
 * The routes. [records]: the index's albums; [albumOut]: a record as the apps' album; [player]: the player for a room.
 * @param {any} app @param {ReturnType<typeof makeDiscography>} disc
 * @param {{ connected: (res: any) => boolean, player: (zone: any) => string, records: () => any[], record: (offset: number) => any,
 *   albumOut: (rec: any) => any, artistKey: (s: string) => string, copies?: (rec: any) => any[], log: any }} deps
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
    // the album's grouped copies (lib/albumversions.js, item 64: the same rules), else the same record by name
    const own = deps.copies ? deps.copies(rec) : byArtist(artist).filter((r) => disc.key(r.title) === k && joins(r, rec, disc.fold));
    const pid = deps.player(req.query.zone);
    let complete = true, rows = /** @type {any[]} */ ([]);
    if (pid) {
      try { rows = await disc.editions(artist, rec.title, pid); }
      catch (e) { complete = false; deps.log.debug("versions:", /** @type {Error} */ (e).message); }
    }
    const { versions, found, left } = versionsOf(rec, own, rows, disc.fold, deps.albumOut, deps.record);
    /** what the services answered and what was left out, and why (?debug=1, item 67) */
    const looked = { player: pid || null, found, left };
    res.json({ versions, complete, ...(req.query.debug ? { looked } : {}) });
  });
}

module.exports = { makeDiscography, mountDiscography, baseOf, NAMES, missing, heading, credits, editionRows, versionsOf, sourceOf, joins };
