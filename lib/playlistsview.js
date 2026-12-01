// @ts-check
"use strict";
/*
 * playlistsview.js — what the stored-playlist answers DECIDE, apart from asking Lyrion (moved out of lib/lms.js and
 * index.js for the plugin's port, bug-list item 70): a `playlists` row as the app's playlist, a tile's cover mosaic from
 * its first tracks, the playlist's track rows. lms-plugin/MallardHelper/Playlists.pm is the plugin's copy, held to this
 * one by lib/plugin-parity.test.js. Change one, change both.
 */

/**
 * A `playlists … tags:uEx` row: url, extid and remote say whose it is (isOwnPlaylist: only the owner's own FILE can be
 * deleted). @param {any} row
 */
function playlistRow(row) {
  return { id: String(row.id), title: row.playlist || row.title || "", url: row.url || null, extid: row.extid || null, remote: row.remote ? 1 : 0 };
}

/**
 * A tile's mosaic probe over a playlist's first rows (`playlists tracks … tags:clKJ`): each DISTINCT album (album+artist,
 * a row with no album skipped) with its cover when it has one, stopping at [want] covers once there are [want]×3 albums —
 * spare candidates the caller fills from the library. [coverKey] is lib/lms.js's.
 * @param {any[]} loop @param {(row: any) => string|null} coverKey @param {number} [want]
 */
function artProbe(loop, coverKey, want = 4) {
  const seen = new Set(), art = [], albums = [];
  for (const row of loop) {
    const album = String(row.album || "").trim();
    const artist = String(row.albumartist || row.artist || "").trim();
    const cover = coverKey(row);
    if (!album) continue;
    const key = album.toLowerCase() + "\u0000" + artist.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    albums.push({ album, artist, cover: cover || null });
    if (cover) art.push(cover);
    if (art.length >= want && albums.length >= want * 3) break;
  }
  return { art, albums };
}

/**
 * The tile's four covers: each probed album's own, else the library's for that album ([find]: lib/browse.js
 * findRecordByName), the first four that HAVE one; Lyrion's own covers when none does.
 * @param {{ art: string[], albums: Array<{ album: string, artist: string, cover: string|null }> }} probe
 * @param {(title: string, artist: string) => any} find
 */
function mosaic(probe, find) {
  const filled = probe.albums.map((a) => {
    if (a.cover) return a.cover;
    const rec = a.album ? find(a.album, a.artist) : null;
    return rec && rec.image_key ? rec.image_key : null;
  });
  const covers = filled.filter(Boolean).slice(0, 4);
  return covers.length ? covers : probe.art.slice(0, 4);
}

/** A playlist's track rows (GET /api/playlist/tracks): its PLACE is each row's identity. @param {any[]} tracks lms.js trackRecord's */
function trackRows(tracks) {
  return tracks.map((t, i) => ({ index: i, title: t.title, subtitle: t.artist || "", album: t.album || "", duration: t.duration, image_key: t.coverId || null }));
}

module.exports = { playlistRow, artProbe, mosaic, trackRows };
