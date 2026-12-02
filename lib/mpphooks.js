// @ts-check
"use strict";
/*
 * mpphooks.js — the MPP's per-plugin hooks gathered for the generic engine (lib/apps.js makeApps): which library album
 * a plugin's row is (Listen Later, Listening History, Pitchfork Reviews, ListenBrainz Fresh Releases, then any streaming service's album by its favourites url or its
 * names), and a plugin's own reshaping of a browse (Listen Later's folders, Listening History's layouts,
 * Pitchfork Reviews' reviews as album tiles with their scores and never their text, ListenBrainz Fresh Releases' releases
 * as the album grid).
 */
const listenLater = require("./listenlater");
const listeningHistory = require("./listeninghistory");
const pitchforkReviews = require("./pitchforkreviews");
const lbFresh = require("./listenbrainzfresh");
const { serviceAlbumFinder } = require("./appalbums");
const llCovers = require("./listenlatercovers");

/**
 * @param {{ records: () => any[], findRecordByName: (title: string, artist: string) => any, cover?: (service: string, id: string) => Promise<string|null> }} deps
 *   [cover] a Qobuz or TIDAL album's cover by its id (Mallard helper), for Listen Later's albums saved with none (item 124)
 * @returns {{ albumFor: (tag: string, item: any) => any, reshape: (tag: string, act: any, start: number, count: number) => any}}
 */
function mppHooks(deps) {
  const lbMore = lbFresh.coversMore();   // Created for You's playlist covers, looked for after its page is read (item 75)
  const withMore = (/** @type {any} */ h) => (h ? { ...h, more: lbMore } : null);
  const llMore = deps.cover ? llCovers.coversMore({ cover: deps.cover }) : null;   // Listen Later's albums saved with no cover (item 124)
  const withCovers = (/** @type {any} */ h) => (h && llMore ? { ...h, more: llMore } : h);
  const finders = [listenLater.albumFinder(deps), listeningHistory.albumFinder(deps), pitchforkReviews.albumFinder(deps), lbFresh.albumFinder(deps), serviceAlbumFinder(deps)];
  return {
    albumFor: (tag, item) => { for (const f of finders) { const r = f(tag, item); if (r) return r; } return null; },
    reshape: (tag, act, start, count) => withCovers(listenLater.folders(tag, act)) || listeningHistory.lists(tag, act, start, count) || pitchforkReviews.pages(tag, act, start, count)
      || withMore(lbFresh.pages(tag, act, start, count)),
  };
}

module.exports = { mppHooks };
