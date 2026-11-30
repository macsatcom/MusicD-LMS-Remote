// @ts-check
"use strict";
/*
 * listeninghistory.js — the MPP for SimonArnold002's Listening History (LMS-Listening-History, owner's choice of the
 * next plugin, 2026-11-30): its menus as the app's own screens, the plugin untouched (only its own `listeninghistory
 * items` menus). The plugin's tree (Browse.pm): Recently played, Search history, By date, By artist, By release, By
 * service, By player, Settings; under each, an ENTRY LIST (a "Sorted by … (tap to change)" row, then what was played:
 * an album as a `playlist` row, "Album\nArtist", that opens its tracks; a track or a station as an `audio` row), or, By
 * release, a list of RELEASES (`link` rows, "Album\nArtist", with the cover and the service's `extid`).
 *
 *   albumFinder  an album the library has opens the app's own album page: by its `extid` (qobuz:album:<id>, and TIDAL's
 *                both spellings, tidal: and wimp:, as the online library may import it), else by its two lines through
 *                the index's findRecordByName, which refuses a coin toss. Releases too, though they aren't `playlist`s.
 *   lists        an entry list stays a LIST, newest first (albums and tracks mixed: the grid would come and go with the
 *                mix), the plugin's icon left out of what has no cover; a list of releases is the Library's album grid, each its title over its artist, the plugin's
 *                own icon left out where it has no cover (the app's blank tile instead).
 *
 * The sort row runs and redraws (lib/apps.js RUN_THEN); Remove from history is the plugin's own context menu, as Listen
 * Later's. Rows are addressed by place (XMLBrowser's item ids), so a play made meanwhile can shift a list under a token:
 * the apps read lists again on every visit.
 */

const OWN_ICON = /plugins\/ListeningHistory\/html\/images\//i;

/**
 * Plugins that file themselves in LMS's Radio menu (OPMLBased `menu => 'radios'`, Listening History's Plugin.pm) but are
 * apps: the apps list them with the apps, not under Radio (owner, 2026-11-30: "It is installed so I am confused why it
 * doesn't show in apps"). @param {string} tag
 */
const appFromRadio = (tag) => tag === "listeninghistory";

/** A row's two lines, "Album\nArtist" (XMLBrowser's line1 and line2). @param {any} text @returns {{ title: string, artist: string }|null} */
function twoLines(text) {
  const [first, second] = String(text || "").split("\n");
  const title = (first || "").trim(), artist = (second || "").trim();
  return title && artist ? { title, artist } : null;
}

/** The extids a row's may be stored under in the library (TIDAL's online library may say wimp:). @param {string} ext */
function extids(ext) {
  const m = /^(tidal|wimp):album:(.+)$/i.exec(ext);
  return m ? [`tidal:album:${m[2]}`, `wimp:album:${m[2]}`] : [ext];
}

/**
 * The library album a Listening History row is: an album entry (`playlist`) or a release (`link` with two lines).
 * @param {{ records: () => any[], findRecordByName: (title: string, artist: string) => any }} deps
 * @returns {(tag: string, item: any) => any} the album's index record, or null
 */
function albumFinder(deps) {
  return (tag, item) => {
    if (tag !== "listeninghistory" || !item || (item.type !== "playlist" && item.type !== "link")) return null;
    const n = twoLines(item.text || item.name);
    if (!n) return null;   // a folder ("By artist", "Albums (12)") has one line
    const ext = item.extid ? String(item.extid) : "";
    if (/:album:./.test(ext)) {
      const want = extids(ext);
      const r = deps.records().find((x) => x.extid && want.includes(String(x.extid)));
      if (r) return r;
    }
    return deps.findRecordByName(n.title, n.artist) || null;
  };
}

/** Whether a list is releases: four in five of its rows are `link`s with two lines. @param {any[]} items */
function isReleases(items) {
  const rows = items.filter((it) => it && it.type !== "text");
  return rows.length > 0 && rows.filter((it) => it.type === "link" && twoLines(it.text || it.name)).length / rows.length >= 0.8;
}

/** Whether a list is what was played: it holds albums or tracks. @param {any[]} items */
const isEntries = (items) => items.some((it) => it && (it.type === "playlist" || it.type === "audio"));

/** The plugin's own icon, which it gives what it has no cover for (Sources.pm ICON), left out: the app's blank instead. */
const PLUGIN_ICON = /plugins\/ListeningHistory\/html\/images\/ListeningHistoryIcon/i;
/** @param {any} it */
function noOwnCover(it) {
  if (!it || (it.type !== "playlist" && it.type !== "audio") || !PLUGIN_ICON.test(String(it.image || it.icon || ""))) return it;
  const out = { ...it }; delete out.image; delete out.icon; delete out["icon-id"];
  return out;
}

/** A release as an album tile: its two lines, and no plugin icon where it has no cover. @param {any} it */
function asAlbum(it) {
  const n = twoLines(it && (it.text || it.name));
  if (!n) return it;
  const out = { ...it, mpp_title: n.title, mpp_subtitle: n.artist };
  if (OWN_ICON.test(String(it.image || it.icon || ""))) { delete out.image; delete out.icon; delete out["icon-id"]; }
  return out;
}

/**
 * The MPP's layouts for Listening History's lists (lib/apps.js reshape): asked as the client asks, its answer redrawn.
 * @param {string} tag @param {any} act @param {number} start @param {number} count
 * @returns {{ send: any, start: number, count: number, after: (r: any) => any }|null}
 */
function lists(tag, act, start, count) {
  if (tag !== "listeninghistory" || !act || act.cmd[act.cmd.length - 1] !== "items" || act.menu) return null;
  if (!act.params || !("item_id" in act.params)) return null;   // the top menu: the generic engine draws it (brass icons)
  return { send: act, start, count, after: (r) => {
    const items = (r && r.item_loop) || [];
    if (isEntries(items)) return { ...r, item_loop: items.map(noOwnCover), mpp_layout: "list" };
    if (isReleases(items)) return { ...r, item_loop: items.map(asAlbum), mpp_layout: "albums" };
    return r;
  } };
}

module.exports = { albumFinder, lists, appFromRadio, twoLines, extids, isReleases, isEntries, asAlbum, noOwnCover };
