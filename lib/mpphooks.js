// @ts-check
"use strict";
/*
 * mpphooks.js — the MPP's per-plugin hooks gathered for the generic engine (lib/apps.js makeApps): which library album
 * a plugin's row is (Listen Later, Listening History, then any streaming service's album by its favourites url or its
 * names), a plugin's own reshaping of a browse (Listen Later's folders, Listening History's layouts), and which plugins
 * LMS files under Radio are apps (Listening History).
 */
const listenLater = require("./listenlater");
const listeningHistory = require("./listeninghistory");
const { serviceAlbumFinder } = require("./appalbums");

/**
 * @param {{ records: () => any[], findRecordByName: (title: string, artist: string) => any }} deps
 * @returns {{ albumFor: (tag: string, item: any) => any, reshape: (tag: string, act: any, start: number, count: number) => any,
 *   appFromRadio: (tag: string) => boolean }}
 */
function mppHooks(deps) {
  const finders = [listenLater.albumFinder(deps), listeningHistory.albumFinder(deps), serviceAlbumFinder(deps)];
  return {
    albumFor: (tag, item) => { for (const f of finders) { const r = f(tag, item); if (r) return r; } return null; },
    reshape: (tag, act, start, count) => listenLater.folders(tag, act) || listeningHistory.lists(tag, act, start, count),
    appFromRadio: listeningHistory.appFromRadio,   // an app LMS files under Radio, listed with the apps
  };
}

module.exports = { mppHooks };
