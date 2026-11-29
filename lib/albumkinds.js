// @ts-check
"use strict";
/*
 * albumkinds.js — what kind of release an album is, for the Shelf's Types tab (owner request, after a user's: "album
 * type, so you could select main, compilation, live… and negative options, so excluding Compilations and Live").
 * Rouen's vocabulary (its lib/release-facts.js TYPES, the same ids, names and order), read from what Lyrion keeps.
 *
 * Lyrion (8.4 and later) keeps ONE release type per album (`albums` tag W, `release_type`, upper-cased): the FIRST
 * value of the file's RELEASETYPE / MusicBrainz album type that isn't "compilation" (Slim/Schema.pm
 * _createOrUpdateAlbum). So "album; live", as Picard tags a live album, is stored as ALBUM and its "live" is lost;
 * only an album tagged live first, or alone, is LIVE. It keeps the compilation flag apart (tag w, `compilation`
 * 1/0), from the tag or from its own various-artists detection. Qobuz and TIDAL albums in the online library carry
 * their service's type (album, EP, single). Before 8.4, or with Lyrion's "ignore release types" setting, there is no
 * type (or every album says ALBUM). Any type Lyrion doesn't name for itself (BOXSET, DEMO, BOOTLEG…) is Other.
 */

/** The kinds, in the order the tiles are drawn: id, one, many (Rouen's TYPES). */
const KINDS = [
  { id: "album", one: "Album", many: "Albums" },
  { id: "ep", one: "EP", many: "EPs" },
  { id: "single", one: "Single", many: "Singles" },
  { id: "compilation", one: "Compilation", many: "Compilations" },
  { id: "live", one: "Live", many: "Live" },
  { id: "soundtrack", one: "Soundtrack", many: "Soundtracks" },
  { id: "remix", one: "Remix", many: "Remixes" },
  { id: "other", one: "Other", many: "Other" },
];

/** Lyrion's release types (upper-cased, punctuation as spaces) → a kind. */
const TYPE_KIND = {
  ALBUM: "album", LP: "album",
  EP: "ep", EPMINI: "ep",
  SINGLE: "single",
  COMPILATION: "compilation", BESTOF: "compilation", "BEST OF": "compilation", COLLECTION: "compilation",
  LIVE: "live",
  SOUNDTRACK: "soundtrack",
  REMIX: "remix", MIXTAPE: "remix", "DJ MIX": "remix",
};

/**
 * An album's kinds from its `albums` row: a list (a live compilation is both), or null when Lyrion says nothing.
 * A compilation Lyrion calls ALBUM is a Compilation, not an Album (as Material groups it), so "Albums" are the main
 * ones and "Albums, but not Compilations or Live" needs no more than the tiles say.
 * @param {any} releaseType  the row's `release_type` (absent before Lyrion 8.4)
 * @param {any} compilation  the row's `compilation` (1, 0 or absent)
 * @returns {string[]|null}
 */
function kindsOf(releaseType, compilation) {
  const t = String(releaseType == null ? "" : releaseType).trim().toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  let kind = t ? (TYPE_KIND[/** @type {keyof typeof TYPE_KIND} */ (t)] || "other") : null;
  const comp = compilation === 1 || compilation === "1" || compilation === true;
  if (comp && (kind === null || kind === "album")) kind = "compilation";
  const out = kind ? [kind] : [];
  if (comp && !out.includes("compilation")) out.push("compilation");
  return out.length ? out : null;
}

module.exports = { KINDS, kindsOf };
