// @ts-check
"use strict";
/*
 * reviewmatch.js — a Pitchfork review card's album in the library (moved out of index.js for the plugin's port, bug-list
 * item 70). COMPLIANCE (UK law): the written review is never served — /api/pitchfork/review answers `review: null` and
 * the client links to pitchfork.com. The plugin's copy is lms-plugin/MallardHelper/ApiReviews.pm, held to this one by
 * lib/plugin-parity-apps.test.js.
 */
const search = require("./search");

/**
 * A confident library match for a review's album and artist, or null: the search box's own search, its top three hits,
 * the first whose title matches closely (normalised equal, or one a prefix of the other), so a "Play" button never points
 * at the wrong album. @param {any} index @param {string} album @param {string} artist
 */
function matchLibraryAlbum(index, album, artist) {
  if (!album || !index || !index.records.length) return null;
  const want = search.normalize(album);
  if (!want) return null;
  for (const h of search.searchAlbums(index, (artist ? artist + " " : "") + album, 3)) {
    const got = search.normalize(h.title);
    if (!got) continue;
    if (got === want || got.startsWith(want) || want.startsWith(got)) return { offset: h.offset, title: h.title, subtitle: h.subtitle, image_key: h.image_key };
  }
  return null;
}

/** Why [url] isn't a Pitchfork album review's address ("Invalid url", …), or null when it is. @param {any} url */
function reviewUrlProblem(url) {
  let u;
  try { u = new URL(String(url || "")); } catch (e) { return "Invalid url"; }
  return u.hostname !== "pitchfork.com" || !u.pathname.startsWith("/reviews/albums/") ? "Not a Pitchfork album-review URL" : null;
}

module.exports = { matchLibraryAlbum, reviewUrlProblem };
