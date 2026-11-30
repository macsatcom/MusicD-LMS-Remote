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
 *               opens the plugin's page, whose streaming matches are albums that open as the album page.
 *   its tiles   the top menu's For You / Playlists / All Releases tiles are named by their DATE SPAN (the branded
 *               picture carries the title, which the apps' brass drawing flattens): named by their picture here, the
 *               span under it.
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
  if (PLUGIN_ICON.test(pic(it))) { delete out.image; delete out.icon; delete out["icon-id"]; }
  return out;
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
  const top = !act.params || !("item_id" in act.params) && !Object.keys(act.params).some((k) => /^lbf_/.test(k));
  return { send: act, start: top ? start : 0, count: top ? count : WHOLE, after: (r) => {
    const items = (r && r.item_loop) || [];
    if (top) return { ...r, item_loop: items.map(asTile) };
    const releases = items.filter((it) => releaseNames(it)).length;
    if (releases < 2) {   // a release's own page, a picker: as the plugin draws it (from the start, as asked)
      const shown = items.slice(start, start + count);
      return { ...r, item_loop: shown, count: items.length, offset: start };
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

module.exports = { pages, albumFinder, releaseNames, asRelease, asTile };
