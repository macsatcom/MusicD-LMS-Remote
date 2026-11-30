// @ts-check
"use strict";
/*
 * qobuzlibrary.js — what the library knows of an album in the Qobuz browser (owner, 2026-11-30, bug-list item 26: the
 * Qobuz screen's album opens the album page, the library's own when the library has it). A browse row is labelled
 * "Album" over "Artist (Year)" (lib/lms.js qobuzTitleArtist keeps the whole second line): the year is read off the end,
 * and the album is found by its names through the index's findRecordByName, which refuses a coin toss.
 */

const YEAR_AT_END = /\s*\((\d{4})\)\s*$/;

/**
 * A Qobuz row's album title without the plugin's own marks (Plugin.pm _albumItem): "* " (not streamable), " (Hi-Res)"
 * (its labelHiResAlbums setting), " [E]" (parental warning), " [AI]". The library knows the album without them (owner,
 * bug-list item 54: TOOL's "10,000 Days (Hi-Res)" in Qobuz is "10,000 Days" in the library, and read as not in Qobuz).
 * @param {any} title @returns {string}
 */
function bareTitle(title) {
  return String(title || "").replace(/^\*\s+/, "").replace(/\s*\(hi-?res\)/gi, "").replace(/\s*\[(?:e|ai)\]/gi, "").trim();
}

/**
 * The row's year and, when the library has the album, its offset and the library album (as the Apps rows carry them).
 * @param {string} title @param {string} artistLine the row's second line, "Artist (Year)"
 * @param {(title: string, artist: string) => any} findRecordByName
 * @returns {{ year: number|null, album_offset?: number, album?: { offset: number, title: string, subtitle: string, image_key: string|null } }}
 */
function inLibrary(title, artistLine, findRecordByName) {
  const line = String(artistLine || "");
  const y = YEAR_AT_END.exec(line);
  const out = { year: y ? Number(y[1]) : null };
  const rec = title ? findRecordByName(bareTitle(title), line.replace(YEAR_AT_END, "").trim()) : null;
  if (!rec || !Number.isInteger(rec.offset)) return out;
  return { ...out, album_offset: rec.offset, album: { offset: rec.offset, title: rec.title || "", subtitle: rec.subtitle || "", image_key: rec.image_key || null } };
}

module.exports = { inLibrary, bareTitle };
