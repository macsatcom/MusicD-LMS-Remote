// @ts-check
"use strict";
/*
 * listenbrainzfresh.js — the MPP for SimonArnold002's ListenBrainz Fresh Releases (LMS-ListenBrainz-New-Releases; the
 * owner's next, 2026-11-30), the plugin untouched (only its own `listenbrainzfreshreleases items` menus).
 *
 *   its lists   For You, a week of All Releases, People You Follow's albums (Browse.pm _buildReleaseItem): each release
 *               a row "Artist – Album (Year)" over "Album / Live · Family (subs)  ★★★", its cover from the Cover Art
 *               Archive (…/release/<mbid>/front-250.jpg), a `link` to the plugin's page for it (its streaming matches,
 *               the tracklist) or plain `text` when it has no MusicBrainz id. Here: the Library's album grid, each
 *               release its album over "artist · kind" ("EP", or an album's "Live"/"Remaster"; no genres, no
 *               stars), the week dividers and the "Options" header left out and the count what is shown (the
 *               withheld rows would leave a "More" re-reading the screen, Pitchfork's trap), its toggles ("Sorted by
 *               …", "Showing Albums …", Refresh, Show more) lines above the grid (lib/appalbums.js markLines).
 *   its albums  a release the library has opens the app's own album page: by its MusicBrainz release id (in its cover
 *               url; LMS's albums carry theirs, tag M), else its names through the index's findRecordByName. Any other
 *               is marked `release` (lib/appalbums.js dressRows): a tap reads the plugin's page for it and opens its first
 *               streaming match — the plugin orders them by its own service priority — as the album page, the page itself
 *               only when it has none (owner, 4 Dec, item 192: "open the album using the user's preferred streaming
 *               service"). The page's prose rows come without the HTML the plugin writes for Material (plainText).
 *   its tiles   the top menu's For You / Playlists / All Releases tiles are named by their DATE SPAN (the branded
 *               picture carries the title, which the apps' brass drawing flattens): named by their picture here, the
 *               span under it.
 *   its top     headed sections (Created for You, All Releases, People You Follow, Settings; Browse.pm topLevel): each
 *               header, with the plugin's logo, a FOLDER of its rows (owner, 30 Nov: "it'll tidy the page up"), as
 *               Listen Later's are. A folder is the top menu read again with its section kept; its place rides as
 *               `mpp_section`, never sent to LMS.
 */

const WHOLE = 500;
/** The plugin's own icon, which it gives a release it has no cover for: the app's blank tile instead. */
const PLUGIN_ICON = /plugins\/ListenBrainzFreshReleases\/html\/images\/ListenBrainzFreshReleasesIcon/i;
/** A release's label: "Artist – Album (Year)" (an en dash; the year only when it has a date). */
const LABEL = /^(.+?) – (.+?)(?: \((\d{4})\))?$/;
/** The top menu's tiles, known by their picture (their names are date spans). @type {Array<[RegExp, string]>} */
const TILES = [[/menu-new-releases\./i, "For You"], [/menu-playlists\./i, "Playlists"], [/menu-all-releases\./i, "All Releases"]];

/** @param {any} it @returns {string} */
const pic = (it) => String((it && (it.image || it.icon || it["icon-id"])) || "");
/** Created for You's playlists, known by their picture (the plugin prints their names only in it; item 75). */
const PLAYLIST = /\/images\/playlist-([a-z-]+?)(?:-prev)?\.png/i;
const PLAYLIST_NAMES = /** @type {Record<string, string>} */ ({ "weekly-jams": "Weekly Jams", "weekly-exploration": "Weekly Exploration", "daily-jams": "Daily Jams" });

/**
 * A Created for You playlist row named by its picture: "Weekly Jams" over "W/C 24 November 2026 · 47 of 50 tracks matched"
 * (`mpp_playlist`: its covers are looked for, coversMore). Any other row as it came. @param {any} it @returns {any}
 */
function asPlaylist(it) {
  if (!it || it.type !== "playlist") return it;
  const m = PLAYLIST.exec(pic(it));
  if (!m) return it;
  const lines = String(it.text || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const name = PLAYLIST_NAMES[m[1].toLowerCase()];
  const sub = (name ? lines : lines.slice(1)).join(" · ");
  return { ...it, mpp_title: name || lines[0] || "", mpp_subtitle: sub || null, mpp_playlist: 1 };
}

/**
 * A playlist's cover: its first four albums' covers from its page's track rows (each "Title\nArtist – Album", its album's
 * picture), one per album; a plugin's own picture never. @param {any} answer @param {(item: any) => any} rowImage @returns {string[]}
 */
function playlistCovers(answer, rowImage) {
  const out = /** @type {string[]} */ ([]), seen = new Set();
  for (const it of (answer && answer.item_loop) || []) {
    if (!it || it.type === "text" || it.type === "link") continue;
    const img = rowImage(it);
    const music = /^\/music\/([0-9a-f]+)\/cover/i.exec(String(img.image_path || ""));   // a track id, or a cover id (8 hex)
    const key = img.image_key ? String(img.image_key) : music ? music[1] : "";
    if (!key) continue;
    const album = (String(it.text || "").split("\n")[1] || "").trim().toLowerCase() || "k:" + key;
    if (seen.has(album)) continue;
    seen.add(album);
    out.push(key);
    if (out.length === 4) break;
  }
  return out;
}

/**
 * The covers of a page's playlists, looked for after it is read (the engine's `more` step, lib/apps.js run): each one's
 * page read (24 rows, as a tap would) — at once, at most 2.5 s for all, the rest kept for the next visit; kept 6 hours by
 * its picture and first line (stable across menu sessions), only when found (a playlist still being built has none).
 * @param {{ now?: () => number, wait?: number }} [o]
 */
function coversMore(o = {}) {
  const now = o.now || Date.now, wait = o.wait == null ? 2500 : o.wait, TTL = 6 * 3600 * 1000;
  /** @type {Map<string, { at: number, covers: string[] }>} */ const kept = new Map();
  /** @type {Map<string, Promise<string[]>>} */ const flying = new Map();
  /** @param {any} r @param {{ peek: (item: any, n: number) => Promise<any>, rowImage: (item: any) => any }} io */
  return async function more(r, io) {
    const todo = ((r && r.item_loop) || []).filter((/** @type {any} */ it) => it && it.mpp_playlist);
    if (!todo.length) return r;
    const jobs = todo.map(async (/** @type {any} */ it) => {
      const k = pic(it) + "|" + String(it.text || "").split("\n")[0];
      const hit = kept.get(k);
      if (hit && now() - hit.at < TTL) { it.mpp_covers = hit.covers; return; }
      let p = flying.get(k);
      if (!p) {
        p = io.peek(it, 24).then((a) => playlistCovers(a, io.rowImage)).catch(() => []).then((c) => {
          flying.delete(k);
          if (c.length >= 2) { kept.set(k, { at: now(), covers: c }); if (kept.size > 200) kept.delete(/** @type {string} */ (kept.keys().next().value)); }
          return c;
        });
        flying.set(k, p);
      }
      const c = await p;
      if (c.length >= 2) it.mpp_covers = c;
    });
    let timer = /** @type {any} */ (null);
    await Promise.race([Promise.all(jobs), new Promise((res) => { timer = setTimeout(res, wait); })]);
    clearTimeout(timer);
    return r;
  };
}

/**
 * A release's names from its row: its label's artist and album, and its type (the second line's first part).
 * @param {any} it @returns {{ artist: string, album: string, year: number|null, type: string }|null}
 */
function releaseNames(it) {
  if (!it || (it.type !== "link" && it.type !== "text")) return null;
  const [first, second] = String(it.text || it.name || "").split("\n");
  const m = LABEL.exec((first || "").trim());
  if (!m || second === undefined) return null;
  return { artist: m[1].trim(), album: m[2].trim(), year: m[3] ? Number(m[3]) : null, type: second.split(" · ")[0].replace(/\s*★+\s*$/, "").trim() };
}

/** A release row as the app's album tile. @param {any} it @returns {any} */
function asRelease(it) {
  const n = releaseNames(it);
  if (!n) return it;
  // what is particular about it, short enough for a tile: an album's second type ("Live", "Remaster"), else its kind ("EP")
  const [primary, ...rest] = n.type.split(" / ").map((x) => x.trim()).filter(Boolean);
  const kind = /^album$/i.test(primary || "") ? rest.join(" / ") : (primary || "");
  const out = { ...it, mpp_title: n.album, mpp_subtitle: n.artist + (kind ? " \u00b7 " + kind : "") };
  if (it.type === "link") out.mpp_release = 1;   // its page has its streaming matches: a tap opens the first (item 192)
  if (PLUGIN_ICON.test(pic(it))) { delete out.image; delete out.icon; delete out["icon-id"]; }
  return out;
}

/**
 * A text row's words without the HTML the plugin writes into its prose (Browse.pm _proseBlock: "<div style='…'>escaped
 * text</div>", for Material's web page): its tags gone, its escapes read back (&amp; last). Any other row as it came.
 * @param {any} it @returns {any}
 */
function plainText(it) {
  if (!it || it.type !== "text" || typeof it.text !== "string" || !/<\/?[a-z][^>]*>/i.test(it.text)) return it;
  const text = it.text.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0*39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
  return { ...it, text };
}

/** @param {any} it @returns {string} a row's first line */
const label = (it) => String((it && (it.text || it.name)) || "").split("\n")[0].trim();
/** A header of the top menu: a row that does nothing, wearing the plugin's own icon (Browse.pm _sectionHeader). @param {any} it */
const isHeader = (it) => !!it && (it.type === "text" || it.type === "header") && !(it.actions && it.actions.go) && PLUGIN_ICON.test(pic(it));

/**
 * The top menu cut at its headers, in the plugin's own order (known by place: their names are translated).
 * @param {any[]} items @returns {{ before: any[], sections: { head: any, rows: any[] }[] }}
 */
function sectionsOf(items) {
  const before = [], sections = [];
  for (const it of items) {
    if (isHeader(it)) sections.push({ head: it, rows: [] });
    else if (sections.length) sections[sections.length - 1].rows.push(it);
    else before.push(it);
  }
  return { before, sections };
}

/** A top-menu tile named by its picture, its date span under it. @param {any} it @returns {any} */
function asTile(it) {
  const t = TILES.find(([re]) => re.test(pic(it)));
  if (!t || !it || it.type !== "link") return it;
  const span = String(it.text || it.name || "").split("\n").join(" · ");
  return { ...it, mpp_title: t[1], mpp_subtitle: span || null };
}

/**
 * The MPP's reshaping of the plugin's pages (lib/apps.js reshape): a list of releases read whole and made the album
 * grid; the top menu's tiles named.
 * @param {string} tag @param {any} act @param {number} start @param {number} count (a list of releases is read whole)
 * @returns {{ send: any, start: number, count: number, after: (r: any) => any }|null}
 */
function pages(tag, act, start, count) {
  if (tag !== "listenbrainzfreshreleases" || !act || act.cmd[act.cmd.length - 1] !== "items" || act.menu) return null;
  const params = act.params || {};
  if ("mpp_section" in params) {   // a folder: the top menu read again, only its own section kept
    const n = Number(params.mpp_section), rest = { ...params };
    delete rest.mpp_section;
    return { send: { ...act, params: rest }, start: 0, count: WHOLE, after: (r) => {
      const sec = sectionsOf((r && r.item_loop) || []).sections[n];
      const rows = sec ? sec.rows.map(asTile) : [];
      return { ...r, item_loop: rows, count: rows.length, offset: 0, window: { ...((r && r.window) || {}), text: sec ? label(sec.head) : "" } };
    } };
  }
  const top = !("item_id" in params) && !Object.keys(params).some((k) => /^lbf_/.test(k));
  return { send: act, start: 0, count: WHOLE, after: (r) => {
    const items = (r && r.item_loop) || [];
    if (top) {   // each header (Created for You, All Releases, People You Follow, Settings) a folder of its rows
      const { before, sections } = sectionsOf(items);
      const loop = before.map(asTile).concat(sections.map((s, i) => ({ text: label(s.head), type: "link", image: pic(s.head),
        actions: { go: { cmd: act.cmd, params: { ...params, mpp_section: i } } } })));
      return { ...r, item_loop: loop, count: loop.length, offset: 0 };
    }
    const releases = items.filter((it) => releaseNames(it)).length;
    if (releases < 2) {   // a release's own page, a picker: as the plugin draws it (from the start, as asked)
      const shown = items.slice(start, start + count).map(asPlaylist).map(plainText);   // its prose without its HTML (item 192)
      const lists = shown.some((it) => it && it.mpp_playlist);   // Created for You's playlists: a list, each its covers (item 75)
      return { ...r, item_loop: shown, count: items.length, offset: start, ...(lists ? { mpp_layout: "list" } : {}) };
    }
    const kept = items.filter((it) => it && (releaseNames(it) || it.type !== "text")).map(asRelease);
    return { ...r, item_loop: kept, count: kept.length, offset: 0, mpp_layout: "albums" };
  } };
}

/**
 * The library album a release is: by the MusicBrainz release id its cover names, else its names.
 * @param {{ records: () => any[], findRecordByName: (title: string, artist: string) => any }} deps
 * @returns {(tag: string, item: any) => any}
 */
function albumFinder(deps) {
  return (tag, item) => {
    if (tag !== "listenbrainzfreshreleases") return null;
    const n = releaseNames(item);
    if (!n) return null;
    const m = /\/release\/([0-9a-f-]{36})\//i.exec(pic(item));
    if (m) { const id = m[1].toLowerCase(); const r = deps.records().find((x) => x.mbid && String(x.mbid).toLowerCase() === id); if (r) return r; }
    return deps.findRecordByName(n.album, n.artist) || null;
  };
}

module.exports = { pages, plainText, albumFinder, releaseNames, asRelease, asTile, sectionsOf, asPlaylist, playlistCovers, coversMore };
