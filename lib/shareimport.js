// @ts-check
"use strict";
/*
 * shareimport.js — what a playlist share DECIDES against this library, apart from Lyrion (moved out of index.js for the
 * plugin's port, bug-list item 70): a stored playlist's tracks as a share's entries, a decoded share's entries resolved
 * to albums (ALBUM-level, in memory: the track is matched by title only when the playlist is saved, the one point its
 * url is needed), and the tracks a save picks. lms-plugin/MallardHelper/Share.pm is the plugin's copy, held to this one
 * by lib/plugin-parity.test.js. Change one, change both.
 */
const search = require("./search");
const share = require("./share");
const { findRecordByName } = require("./browse");

/**
 * A stored playlist's tracks (lib/lms.js trackRecord's) as a share's entries: the album's own track number, else the
 * place in the playlist; JSPF durations are milliseconds, Lyrion's seconds.
 * @param {any[]} tracks
 */
function playlistEntries(tracks) {
  return tracks.map((t, i) => ({
    title: t.title, artist: t.artist || "", album: t.album || "",
    track_no: t.trackNum || (i + 1),
    duration_ms: Number.isFinite(t.duration) ? Math.round(t.duration * 1000) : null,
    year: t.year || null,
  }));
}

/**
 * One shared entry's album in this library, or null. findRecordByName refuses a coin toss (one title match, or an exact
 * artist); a credit listing several artists ("A & B") where the share names one is matched by its parts — a wrong album
 * would put someone else's track in the playlist under the right name, which is worse than a reported miss.
 * @param {any} index @param {any} entry
 */
function resolveEntry(index, entry) {
  const title = share.shareText(entry && entry.title, share.TEXT_MAX);
  if (!title) return null;
  const album = share.shareText(entry && entry.album, share.TEXT_MAX);
  const artist = share.shareText(entry && entry.creator, share.TEXT_MAX);
  if (!album) return null;   // nothing to open on this server
  let rec = findRecordByName(index, album, artist);
  // (each credited artist's key is its `k`: the old code keyed the whole {name, n, k}, so this never matched; and a
  // name of symbols alone has no key, which would match every other one)
  const key = artist ? search.artistKey(artist) : "";
  if (!rec && key) {
    const byCredit = index.records.filter((/** @type {any} */ r) => r.nTitle === search.normalize(album)
      && search.splitArtistNames(r.subtitle || "").some((a) => a.k === key));
    if (byCredit.length === 1) rec = byCredit[0];
  }
  if (!rec) return null;
  return {
    offset: rec.offset, title, artist, album_title: rec.title, album_subtitle: rec.subtitle,
    image_key: rec.image_key || null, track_no: share.shareInt(entry && entry.trackNum, 1, 999),
  };
}

/**
 * POST /api/share/import's answer for a decoded share: what was found, and what wasn't (reported, never dropped:
 * "38 of 45" is the honest outcome and the missing 7 are the interesting part). @param {any} index @param {any} doc
 */
function importAnswer(index, doc) {
  const resolved = [], missing = [];
  for (const e of doc.playlist.track.slice(0, share.TRACK_MAX)) {
    const hit = resolveEntry(index, e);
    if (hit) resolved.push(hit);
    else missing.push({ title: share.shareText(e && e.title, 200), artist: share.shareText(e && e.creator, 200), album: share.shareText(e && e.album, 200) });
  }
  return {
    ok: true, name: share.shareText(doc.playlist.title, 200) || "Shared playlist", total: doc.playlist.track.length,
    truncated: doc.playlist.track.length > share.TRACK_MAX, resolved, missing,
  };
}

/** The albums a save reads, each once, in order (its first 500 items). @param {any[]} items @param {(o: any) => any} recOf */
function saveAlbums(items, recOf) {
  const out = [];
  for (const it of items.slice(0, 500)) { const rec = recOf(it && it.offset); if (rec && !out.includes(rec)) out.push(rec); }
  return out;
}

/**
 * The tracks a save adds, each by its url, matched on its album by title; what can't be is counted.
 * @param {any[]} items @param {(o: any) => any} recOf @param {(rec: any) => any[]} tracksOf the album's tracks, read
 */
function pickTracks(items, recOf, tracksOf) {
  const picked = [];
  let skipped = 0;
  for (const it of items.slice(0, 500)) {
    const rec = recOf(it && it.offset);
    if (!rec) { skipped++; continue; }
    const want = search.normalize(String(it.title || ""));
    const hit = tracksOf(rec).find((t) => search.normalize(t.title || "") === want);
    if (hit && hit.url) picked.push({ title: hit.title, url: hit.url });
    else skipped++;
  }
  return { picked, skipped };
}

module.exports = { playlistEntries, resolveEntry, importAnswer, saveAlbums, pickTracks };
