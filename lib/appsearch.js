// @ts-check
"use strict";
/*
 * appsearch.js — one search for everything (owner, 30 Nov, bug-list item 55: "Search … must be a global search. Searches
 * all apps/plugins like Qobuz and Tidal"). Each LMS app's OWN search, found and run by the server through the MPP's
 * generic engine (lib/apps.js), with no per-plugin code:
 *   - the app's top page is read; a row that takes a search term (kind "search": TIDAL's "Search", Spotty's…) is it;
 *   - else a row named or pictured Search that opens a page (Qobuz's) is read one level down for that row ("New search");
 *   - the term goes in as the engine's own search does (engine.search), and the answer is the app's menu as the Apps
 *     screen draws it (rows with tokens: categories, albums as the album page, playable rows).
 * The search row found is kept per app and player for 20 minutes (the engine's tokens live 30), and "this app has no
 * search" for as long, so the apps aren't walked on every letter. A failure forgets it, so the next asks afresh.
 * REVIEW_TEXT_TAGS plugins (Pitchfork Reviews: review text never reaches a client) are never searched here.
 */

const KEEP_MS = 20 * 60 * 1000;
/** A row that opens a page (a folder; some plugins' folders carry a play action too, so "playable" with a go), not an album. @param {any} r */
const opens = (r) => (r.kind === "node" || r.kind === "playable") && !!r.go && !r.album_page && !r.album;
/**
 * An album (the engine's album page, or a library album the MPP knows) — never a playlist, though a plugin draws one as an
 * album page (TIDAL's search: its Playlists folder came before its Albums and was taken for them, item 80). @param {any} r
 */
const isAlbum = (r) => !!r && !r.line && !/playlist/i.test(String(r.url || "")) && (!!r.album_page || !!(r.album && Number.isInteger(r.album.offset)));
/** Rows that are mostly albums (a search's few results never reach the engine's four-row album grid). @param {any[]} rows */
const mostlyAlbums = (rows) => { const n = rows.filter((r) => !r.line).length; const a = rows.filter(isAlbum).length; return a > 0 && a >= n * 0.6; };
const SEARCH_WORD = /search|suche|recherche|zoek|cerca|busca|sök|søk|haku/i;
/** A search's Artists folder by its picture (Qobuz's html/images/artists.png); its Songs and Playlists folders (Qobuz's
 *  playlists.png, TIDAL's playall.png) are never read for albums or artists. */
const ARTISTS_PIC = /artists\.png/i, SKIP_PIC = /playlists\.png|playall\.png/i;
/** An artist's row (Qobuz's and TIDAL's, from their sources): it opens a page, has one line, no favourites url (an album's
 *  and a playlist's carry one) and a picture of its own. @param {any} r */
const isArtist = (r) => opens(r) && !r.url && !r.subtitle && !r.symbol && !!r.image_key;
/**
 * The artists of a folder's [rows] (at most 12, as Mandarin's row), or null: in a folder pictured Artists ([byPicture])
 * every row that opens and has one line and no url (an artist without a photo too), else only when they are mostly
 * artists' rows. @param {any[]} rows @param {boolean} byPicture @returns {any[]|null}
 */
function artistsOf(rows, byPicture) {
  const n = rows.filter((r) => !r.line).length;
  const a = byPicture ? rows.filter((r) => opens(r) && !r.url && !r.subtitle) : rows.filter(isArtist);
  return a.length && (byPicture || a.length >= n * 0.6) ? a.slice(0, 12) : null;
}

/**
 * @param {{ engine: () => any, log: any, now?: () => number, skip?: Set<string> }} deps skip: tags never searched
 */
function makeAppSearch(deps) {
  const now = deps.now || Date.now;
  /** @type {Map<string, { at: number, token: string|null }>} per "tag|player": the app's search row's token, or none */
  const found = new Map();

  /** The token of [tag]'s search row for [pid], or null when it has none. @param {any} engine @param {any} app @param {string} pid */
  async function searchRow(engine, app, pid) {
    const k = app.tag + "|" + pid;
    const kept = found.get(k);
    if (kept && now() - kept.at < KEEP_MS) return kept.token;
    const top = await engine.browse(app.go, pid, 0, 50);
    const rows = (top && top.rows) || [];
    let row = rows.find((/** @type {any} */ r) => r.kind === "search" && r.search);
    if (!row) {
      const node = rows.find((/** @type {any} */ r) => opens(r) && (SEARCH_WORD.test(String(r.title || "")) || /search/i.test(String(r.image_path || ""))));
      if (node) row = (((await engine.browse(node.go, pid, 0, 50)) || {}).rows || []).find((/** @type {any} */ r) => r.kind === "search" && r.search);
    }
    const token = row ? row.search : null;
    found.set(k, { at: now(), token });
    return token;
  }

  /**
   * What a search found when its answer is folders (Qobuz's: Releases, Artists, Songs, Playlists; TIDAL's: Everything,
   * Playlists, Artists, Albums, Songs — each named in the server's language): up to six folders read AT ONCE (owner, 2 Dec,
   * item 99: one at a time, a service's section came seconds after the library's), then by their ROWS, never a name —
   * `albums`, the first whose rows are mostly albums (never a playlist's, item 80), and `artists` (artistFolder), each
   * { title, go, rows } or null. An answer that is itself mostly albums is read for its artists only.
   * @param {any} engine @param {any} menu @param {string} pid @returns {Promise<{ albums: any, artists: any }>}
   */
  async function peek(engine, menu, pid) {
    const rows = (menu && menu.rows) || [];
    if (mostlyAlbums(rows)) { const a = artistsOf(rows, false); return { albums: null, artists: a ? { title: null, go: null, rows: a } : null }; }   // the albums are the answer itself
    const folders = rows.filter(opens).filter((/** @type {any} */ n) => !SKIP_PIC.test(String(n.image_path || ""))).slice(0, 6);
    const read = await Promise.all(folders.map((/** @type {any} */ n) => engine.browse(n.go, pid, 0, 24).then((/** @type {any} */ m) => (m && m.rows) || []).catch(() => [])));
    let albums = null, artists = null;
    folders.forEach((/** @type {any} */ n, /** @type {number} */ i) => {
      const got = read[i];
      if (!albums && mostlyAlbums(got)) albums = { title: n.title, go: n.go, rows: got.filter(isAlbum) };
      const a = artists ? null : artistsOf(got, ARTISTS_PIC.test(String(n.image_path || "")));
      if (a) artists = { title: n.title, go: n.go, rows: a };
    });
    return { albums, artists };
  }

  /** The apps that can be searched for [pid]: { tag, name, image_key, image_path, glyph } (the side menu's and Apps' own). */
  async function apps(pid) {
    const engine = deps.engine();
    if (!engine) return [];
    const list = ((await engine.list(pid, false)) || {}).apps || [];
    return list.filter((/** @type {any} */ a) => !(deps.skip && deps.skip.has(a.tag)))
      .map((/** @type {any} */ a) => ({ tag: a.tag, name: a.name, image_key: a.image_key || null, image_path: a.image_path || null, glyph: !!a.glyph }));
  }

  /**
   * [term] in app [tag]'s own search: { tag, name, menu } (the engine's menu: title, total, layout, rows), or
   * { tag, none: true } when it has no search. Throws what the engine throws (the caller isolates each app).
   * @param {string} tag @param {string} term @param {string} pid @param {number} [count]
   */
  async function search(tag, term, pid, count = 50) {
    const engine = deps.engine();
    if (!engine) throw new Error("Lyrion isn't connected");
    if (deps.skip && deps.skip.has(tag)) return { tag, none: true };
    const app = (((await engine.list(pid, false)) || {}).apps || []).find((/** @type {any} */ a) => a.tag === tag);
    if (!app) return { tag, none: true };
    try {
      const token = await searchRow(engine, app, pid);
      if (!token) return { tag, name: app.name, none: true };
      const menu = await engine.search(token, term, pid, 0, count);
      return { tag, name: app.name, menu, ...(await peek(engine, menu, pid)) };
    } catch (e) {
      found.delete(tag + "|" + pid);   // asked afresh next time (an expired token, a plugin restarted)
      throw e;
    }
  }

  return { apps, search, forget: () => found.clear() };
}

module.exports = { makeAppSearch, KEEP_MS, isAlbum, mostlyAlbums, opens, SEARCH_WORD, isArtist, artistsOf };
