// @ts-check
"use strict";
/*
 * The MPP's rules for a plugin's menus drawn as the app's own screens (owner, with screenshots of Qobuz and TIDAL,
 * 2026-11-29: "follow the same grid layout per screen size", "make the albums open to the Mallard album view", "use
 * Mallard colour themes for the icons"; and the Apps list's own icons, "same for these icons"). Pure, used by
 * lib/apps.js's shapeMenu and the Apps list:
 *   glyphPath(path)        a plugin's own picture (its icon), not a cover: the apps draw it in brass (row.glyph)
 *   layoutOf(rows, items)  "albums" for a menu that is mostly albums or playlists with covers (the Library's tiles and
 *                          columns), else "list" (categories, tracks, settings)
 *   albumRow(row, item)    a row that is an album or a playlist (opens as the app's album page, row.album_page)
 *   serviceNames(text)     a streaming service's "Album\nArtist (Year)" as { title, artist, year }
 *   serviceAlbumFinder(d)  the library album a streaming row is (by its service id, else its names)
 *   dressRows(rows, items, quiet)  all of it on a shaped menu's rows (and a release's `release`: a tap opens its first match)
 */

/**
 * A plugin's own picture: anything the LMS host serves from its plugins, skins or html (`/plugins/TIDAL/html/…`), never
 * a cover (`/music/<id>/cover`, an image proxy) or a picture by key (a cover id, a url).
 * @param {any} path an image_path @returns {boolean}
 */
function glyphPath(path) {
  return typeof path === "string" && path.startsWith("/") && !/^\/(music|imageproxy)\//i.test(path);
}

/**
 * The layout of a menu: "albums" when at least four rows and three in five are albums or playlists (or folders) with
 * a real picture — a cover, not an icon, and not a track (a track list is a list, its rows sharing the album's cover).
 * @param {any[]} rows the shaped rows @param {any[]} items the plugin's items, row for row
 * @returns {"albums"|"list"}
 */
function layoutOf(rows, items) {
  if (rows.length < 4) return "list";
  const tiles = rows.filter((r, i) => (r.kind === "playable" || r.kind === "node") && (r.image_key || (r.image_path && !glyphPath(r.image_path)))
    && String((items[i] && items[i].type) || "") !== "audio").length;
  return tiles / rows.length >= 0.6 ? "albums" : "list";
}

/**
 * In an album grid, the rows that aren't albums — a plugin's "View: Genre (tap to change)", Refresh, Settings, a folder
 * wearing the plugin's icon — marked `line`: both apps draw them as lines above the grid, never as blank album tiles.
 * @param {any[]} rows the shaped rows of an "albums" menu
 */
function markLines(rows) {
  for (const r of rows) {
    // an action (run, link, search, choice, text), or a folder wearing the plugin's icon; an album with no cover at all
    // (a release nothing has a picture of) stays a tile, the app's blank one
    const folder = r.kind === "node" && !r.album && !r.image_key && glyphPath(r.image_path);
    if ((r.kind !== "playable" && r.kind !== "node") || folder) r.line = true;
  }
}

/**
 * Whether a row is an album or a playlist, to open as the app's album page: one the plugin calls a playlist (XMLBrowser's
 * word for anything with tracks) that can be browsed and played.
 * @param {any} row @param {any} item @returns {boolean}
 */
function albumRow(row, item) {
  return row.kind === "playable" && !!row.go && String((item && item.type) || "") === "playlist";
}

/**
 * A streaming service's album row's names: Qobuz writes "Album\nArtist (Year)", TIDAL "Album\nArtist", an explicit album
 * " [E]" after its title.
 * @param {any} text @returns {{ title: string, artist: string, year: number|null }|null}
 */
function serviceNames(text) {
  const [first, second] = String(text || "").split("\n");
  if (!first || !second) return null;
  const y = /\s*\((\d{4})\)\s*$/.exec(second);
  const title = first.replace(/\s*\[E\]\s*$/i, "").trim(), artist = (y ? second.slice(0, y.index) : second).trim();
  return title && artist ? { title, artist, year: y ? Number(y[1]) : null } : null;
}

/**
 * The library album a streaming service's album row is, so a tap opens the app's own album page: by the service's id
 * where its favourites url names one (`qobuz://album:…`, `tidal://album:…`, matched to the library's extid, as the online
 * library imports it), else by its names through the index's findRecordByName, which refuses a coin toss.
 * @param {{ records: () => any[], findRecordByName: (title: string, artist: string) => any }} deps
 * @returns {(tag: string, item: any) => any}
 */
function serviceAlbumFinder(deps) {
  return (tag, item) => {
    if (!item || item.type !== "playlist") return null;
    const url = String((item.presetParams && item.presetParams.favorites_url) || "");
    const m = /^(qobuz|tidal|deezer):\/\/album[:/]([A-Za-z0-9]+)/i.exec(url);
    if (m) { const ext = `${m[1].toLowerCase()}:album:${m[2]}`; const r = deps.records().find((x) => x.extid === ext); if (r) return r; }
    const n = serviceNames(item.text || item.name);
    return n ? deps.findRecordByName(n.title, n.artist) || null : null;
  };
}

/**
 * A shaped menu's rows dressed as the app's own screens: a plugin's icon marked (glyph, drawn in brass), an album or
 * playlist marked to open as the album page (album_page) with its title over its artist and its year. [quiet]: a
 * REVIEW_TEXT_TAGS plugin's (Pitchfork Reviews), whose rows' second line is review text: never read into a subtitle.
 * @param {any[]} rows @param {any[]} items @param {boolean} quiet
 */
function dressRows(rows, items, quiet) {
  rows.forEach((row, i) => {
    if (glyphPath(row.image_path)) row.glyph = true;
    // a release with its streaming matches on its page (ListenBrainz Fresh Releases', item 192): a tap opens the first
    if (items[i] && items[i].mpp_release && row.kind === "node" && row.go && !row.album) row.release = true;
    if (!albumRow(row, items[i])) return;
    row.album_page = true;
    const n = quiet || items[i].mpp_title ? null : serviceNames(items[i].text || items[i].name);
    if (n) { row.title = n.title; row.subtitle = n.artist; if (n.year) row.year = n.year; }
  });
}

/**
 * A streaming service's album pages named by their service: Qobuz's rows carry no durable url (its plugin's album item's
 * url is code, Plugin.pm _albumItem), so the album page asks /api/streaming/library by service, title and artist
 * (lib/streaminglib.js identify) for its ⊕ and "Add to Qobuz library". TIDAL's rows have their tidal://album: url.
 * @param {any} menu shapeMenu's answer @param {string} tag the app's @returns {any} the same menu
 */
function withService(menu, tag) {
  if (tag === "qobuz" || tag === "tidal") for (const row of (menu && menu.rows) || []) if (row.album_page && !row.url) row.service = tag;
  if (menu) menu.tag = tag;   // whose menu it is: its Search row opens the one search with this app first (item 55)
  return menu;
}

module.exports = { glyphPath, layoutOf, markLines, albumRow, serviceNames, serviceAlbumFinder, dressRows, withService };
