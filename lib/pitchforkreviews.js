// @ts-check
"use strict";
/*
 * pitchforkreviews.js — the MPP for SimonArnold002's Pitchfork Reviews (LMS-Pitchfork-Reviews; the owner's order of
 * plugins, 2026-11-30), the plugin untouched (only its own `pitchforkreviews items` menus). Its lists (Best New Music,
 * High Scoring Albums, Latest Reviews, a year's best, Browse.pm _reviewRow) carry each review as a row labelled
 * "Artist - Album" (a year's list "N. Artist - Album") over a SECOND LINE that is "Score 8.4/10 · date · genre - the
 * review's capsule" (_line2). A row matched to a streaming album is that service's album (`playlist`, its cover, extid
 * "<svc>:album:<id>", favorites_url with &a= artist, &al= title); an unmatched one opens the plugin's own detail page.
 *
 * PITCHFORK REVIEW TEXT NEVER REACHES A CLIENT (UK-law rule, CLAUDE.md): the engine already withholds every subtitle
 * and text row of this plugin (REVIEW_TEXT_TAGS). Here, before the engine sees a row, its label is cut to its FIRST
 * line, and the only thing read from the second is the score at its very start ("Score 8.4/10", a word the plugin
 * translates, then the number): anchored, so no capsule prose can match. Each review is the Library's album tile: its
 * title (a year's rank before it) over its artist and score ("Massive Attack · 9.0"); the list is the album grid, its
 * Refresh and "View: … (tap to change)" rows lines above it (lib/appalbums.js markLines). A review of an album the
 * library has opens the app's own album page.
 */
const { extids } = require("./listeninghistory");

/** How many rows of a list are read in one go: the whole of it. */
const WHOLE = 500;

/** The score at the very start of a review's second line: ONE word ("Score", translated), the number, "/10"
 *  (_scoreLabel: cstring + sprintf " %.1f/10"). Only the number is ever kept. */
const SCORE = /^\s*\p{L}{2,20} (\d{1,2}\.\d)\/10(?=\s*(?:·|-|$))/u;

/** @param {any} it @returns {string} */
const favUrl = (it) => String((it && ((it.presetParams && it.presetParams.favorites_url) || it.favorites_url)) || "");

/**
 * The &a= (artist) and &al= (title) a matched review's favorites_url carries (Browse.pm _attachFavUrl).
 * @param {string} url @returns {{ artist: string, title: string }|null}
 */
function favNames(url) {
  const q = url.indexOf("?");
  if (q < 0) return null;
  const p = new URLSearchParams(url.slice(q + 1));
  const artist = (p.get("a") || "").trim(), title = (p.get("al") || "").trim();
  return artist && title ? { artist, title } : null;
}

/**
 * A review's names from its first line ("N. Artist - Album"), its artist known (&a=) where the url carries it, so an
 * artist with " - " in their name still splits right.
 * @param {string} first @param {string} [artist] @returns {{ rank: string|null, artist: string, album: string }|null}
 */
function reviewNames(first, artist) {
  const m = /^(\d{1,3})\.\s+(.*)$/.exec(first);
  const rank = m ? m[1] : null, rest = m ? m[2] : first;
  if (artist && rest.startsWith(artist + " - ")) return { rank, artist, album: rest.slice(artist.length + 3).trim() };
  const at = rest.indexOf(" - ");
  return at > 0 ? { rank, artist: rest.slice(0, at).trim(), album: rest.slice(at + 3).trim() } : null;
}

/**
 * A review row as the app's own album tile: its label cut to the first line, its title, artist and score; nothing of
 * the second line kept. Any other row is left as it is (the engine withholds its text).
 * @param {any} it @returns {any}
 */
function asReview(it) {
  if (!it || (it.type !== "playlist" && it.type !== "link")) return it;
  const [first, second] = String(it.text || it.name || "").split("\n");
  const n = reviewNames(first || "", (favNames(favUrl(it)) || { artist: "" }).artist);
  if (!n || second === undefined) return it;   // a folder, a toggle: one line
  const score = SCORE.exec(second);
  const out = { ...it, text: first, mpp_title: (n.rank ? n.rank + ". " : "") + n.album, mpp_subtitle: n.artist + (score ? " · " + score[1] : "") };
  delete out.name; delete out.line1; delete out.line2; delete out.title;
  return out;
}

/**
 * The MPP's reshaping of Pitchfork Reviews' pages (lib/apps.js reshape): asked as the client asks; every review row
 * made a tile (asReview), and a page of reviews drawn as the album grid.
 * @param {string} tag @param {any} act @param {number} start @param {number} count (the whole list is read)
 * @returns {{ send: any, start: number, count: number, after: (r: any) => any }|null}
 */
function pages(tag, act, start, count) {
  if (tag !== "pitchforkreviews" || !act || act.cmd[act.cmd.length - 1] !== "items" || act.menu) return null;
  // Read WHOLE (its lists are a few hundred at most): the engine withholds this plugin's text rows (its "Options" header,
  // its genre and week dividers), so LMS's count would promise rows that never come — "More (3 of 5)" re-reading what
  // is on screen. Left out here, the count is what is shown.
  void start; void count;
  return { send: act, start: 0, count: WHOLE, after: (r) => {
    const items = ((r && r.item_loop) || []).filter((it) => it && it.type !== "text" && it.style !== "itemNoAction").map(asReview);
    const reviews = items.filter((it) => it.mpp_title).length;
    return { ...r, item_loop: items, count: items.length, offset: 0, ...(reviews >= 2 ? { mpp_layout: "albums" } : {}) };
  } };
}

/**
 * The library album a review is: by its extid (TIDAL's both spellings), else by the names its url carries, else by its
 * label's. Never by its second line (cut away by then, and review text besides).
 * @param {{ records: () => any[], findRecordByName: (title: string, artist: string) => any }} deps
 * @returns {(tag: string, item: any) => any}
 */
function albumFinder(deps) {
  return (tag, item) => {
    if (tag !== "pitchforkreviews" || !item || (item.type !== "playlist" && item.type !== "link")) return null;
    const ext = item.extid ? String(item.extid) : "";
    if (/:album:./.test(ext)) { const want = extids(ext); const r = deps.records().find((x) => x.extid && want.includes(String(x.extid))); if (r) return r; }
    const fav = favNames(favUrl(item));
    if (fav) { const r = deps.findRecordByName(fav.title, fav.artist); if (r) return r; }
    const n = reviewNames(String(item.text || "").split("\n")[0], fav ? fav.artist : "");
    return n ? deps.findRecordByName(n.album, n.artist) || null : null;
  };
}

module.exports = { pages, albumFinder, asReview, reviewNames, favNames, SCORE };
