// @ts-check
"use strict";
// An album's version, as its title carries it (v1.9.68-t2, the owner: the Shelf's spine reads "artist, album name,
// album version (deluxe, limited edition etc)"): the trailing parts of a title that name an edition rather than the
// record — "(Deluxe Edition)", "[2011 Remaster]", " - Remastered 2019", "(Super Deluxe) [Live]" — taken off the end
// one by one while each names one. Anything else in brackets stays the title's: "(What's the Story) Morning Glory?" is
// a title.

// Words that make a trailing part an edition. Whole words, any case. "Live" is not here: it is a kind of release
// (the Roon build's release facts); nor "Mix", which is a record of its own as often as not — but a REMIX of an album
// is a version of it (owner, 2 Dec: "Wrote For Luck (Mella Dee Remix)" groups with "Wrote For Luck"), and so is a
// bracket that only repeats the title. A film's music says
// so the way an edition does (item 80: Qobuz's "Rush (Music from the Motion Picture Soundtrack)" is the library's "Rush").
// So does a FORMAT and an INSTRUMENTAL (item 109, owner: "Tarot (AC3 24/48)", "Tarot (DTS 24/48)" and "Dare!
// (Instrumental Mix)" are versions of "Tarot" and "Dare!"): a codec, surround, channels, a rate as 24/48 or 96kHz; and a
// pressing (item 112: Black Sabbath's "13 (Japan SHM-CD UICN-1034)", Van Halen's "1984 [HDCD RM 2000]").
const VERSION_WORDS = /\b(deluxe|edition|editions|remaster|remastered|remasters|remastering|expanded|anniversary|limited|special|collector'?s|bonus|reissue|reissued|version|mono|stereo|legacy|centenary|definitive|super|box\s+set|hi-?res|24[- ]?bit|bit|mqa|sacd|vinyl|soundtrack|motion\s+picture|original\s+score|ost|remix|remixes|remixed|instrumental|instrumentals|ac3|e-?ac-?3|dts|dts-hd|dolby|atmos|dsd\d*|dxd|flac|alac|l?pcm|surround|multi-?channel|quad|quadraphonic|\d+ch|[57]\.1|(?:16|24|32)[/-](?:44|48|88|96|176|192|352|384)(?:\.\d+)?|\d+(?:\.\d+)?\s?khz|shm-?cd|shm|hdcd|blu-?spec(?:[\s-]?cd2?)?|xrcd|uhqcd|k2hd|import|pressing)\b/i;

/**
 * An edition with no brackets at the very end (owner, 2 Dec: "Vol 4 Super Deluxe" is "Vol 4 (2021 Super Deluxe)"): only
 * these exact phrases, whole words — a deluxe, a remaster, an expanded or anniversary edition.
 */
const BARE = /\s+((?:\d{4}\s+)?(?:super\s+)?deluxe(?:\s+edition)?|(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?|expanded\s+edition|anniversary\s+edition)$/i;

/** Words, folded: lower case, split on anything not a-z or 0-9. @param {string} s @returns {string[]} */
const words = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * A bracket that only says again what the title says (item 80, owner: Qobuz's "Union Chapel (London, England) (Union
 * Chapel, London, England)" is the library's "Union Chapel (London, England)"): every word of it already in the title.
 * @param {string} inner @param {string} before the title before it
 */
function repeats(inner, before) {
  const had = new Set(words(before)), its = words(inner);
  return its.length > 0 && its.every((w) => had.has(w));
}

/**
 * A bracket that starts by saying the whole title again (item 112: Lacuna Coil's "The 119 Show (The 119 Show - Live in
 * London)" is "The 119 Show"): its first words are the title's, in order. @param {string} inner @param {string} before
 */
function leads(inner, before) {
  const t = words(before), its = words(inner);
  return t.length > 0 && its.length > t.length && t.every((w, i) => its[i] === w);
}

/**
 * The title without its version, and the version, when the title ends with one.
 * @param {string | null | undefined} title
 * @returns {{ base: string, version: string } | null}  null when the title names no version (or is only a version)
 */
function splitVersion(title) {
  let rest = String(title || "").trim();
  /** @type {string[]} */
  const parts = [];
  for (let k = 0; k < 4; k++) {
    // a trailing (…) or […], or " - …" after a spaced dash
    const m = /\s*(?:\(([^()]*)\)|\[([^[\]]*)\])\s*$/.exec(rest) || /\s+[-–—]\s+([^-–—]+)$/.exec(rest) || BARE.exec(rest);
    if (!m) break;
    const inner = (m[1] || m[2] || "").trim();
    if (!inner || !(VERSION_WORDS.test(inner) || repeats(inner, rest.slice(0, m.index)) || leads(inner, rest.slice(0, m.index)))) break;
    parts.unshift(inner);
    rest = rest.slice(0, m.index).trim();
  }
  if (!parts.length || !rest) return null;
  return { base: rest, version: parts.join(" · ") };
}

/** Titles (normalised) that name no one record: another year's is another album (lib/albumversions.js, lib/discography.js). */
const GENERIC = new Set(["greatest hits", "the greatest hits", "best of", "the best of", "hits", "the hits", "singles", "the singles", "live", "live album",
  "collection", "the collection", "anthology", "the anthology", "essential", "the essential", "unplugged", "demos", "b sides", "rarities", "untitled"]);

module.exports = { splitVersion, GENERIC };
