// @ts-check
"use strict";
/*
 * DISC SETS MERGED BY THEMSELVES (owner, 2 Dec, bug-list item 79: "If it shows disc 1, disc 2 then auto merge with
 * option to manually unmerge"). Lyrion shows a set as one album per disc when the files' ALBUM tag carries the disc —
 * "Crossroads (Disc 1)" … "(Disc 4)", "The End (1)" … "(3)", "The End (Disc 1) (YMXA-10718)" — so Mallard joins them as
 * if the owner had merged them: albums by one artist whose titles differ only by that marker, each disc number once,
 * in disc order. They are merges like any other (lib/albummerges.js apply), with an id "auto:<set>"; Unmerge writes the
 * set to the merges document's `refused`, and it is never joined again. A disc already in a merge the owner made is
 * left to it. lms-plugin/MallardHelper/DiscSets.pm is the plugin's copy (lib/plugin-parity.test.js holds the two).
 */
const { norm, partKey } = require("./mergerows");
const { artistKey } = require("./search");

/** "Title (Disc 2)", "[CD 2]", "{Disc 2}", optionally a catalogue bracket after it. */
const DISC = /^(.*?)[\s\-–—]*[([{]\s*(?:disc|disk|cd)\s*\.?\s*(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|[a-h])\s*[)\]}](\s*[([][^()[\]]*[)\]])?\s*$/i;
/** "Title - Disc 2", "Title CD2" with no brackets. */
const BARE_DISC = /^(.*?)[\s\-–—]+(?:disc|disk|cd)\s*\.?\s*(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)$/i;
/** A disc's number as its marker says it: 2, "Two", "B" (item 112: Blur's "13 (Disc One)", Depeche Mode's "101 [Disc A]"). */
const WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const discNumber = (/** @type {string} */ s) => { const w = s.toLowerCase(); return /^\d+$/.test(w) ? Number(w) : WORDS.includes(w) ? WORDS.indexOf(w) + 1 : w.charCodeAt(0) - 96; };
/** "Title (2)": a bare number, counted only in a set that has its 1 and 2. */
const NUMBER = /^(.*?)\s*\((\d{1,2})\)\s*$/;

/**
 * A title's disc marker: { base, n, style } or null. style tells sets apart that share a title ("The End (1)" vs "The
 * End (Disc 1) (YMXA-10718)": two editions of the set). @param {string} title
 */
function discOf(title) {
  const t = String(title || "").trim();
  let m = DISC.exec(t);
  if (m && m[1].trim()) return { base: m[1].trim(), n: discNumber(m[2]), style: m[3] ? "disc+cat" : "disc" };
  m = BARE_DISC.exec(t);
  if (m && m[1].trim()) return { base: m[1].trim(), n: discNumber(m[2]), style: "disc" };
  m = NUMBER.exec(t);
  if (m && m[1].trim()) return { base: m[1].trim(), n: Number(m[2]), style: "number" };
  return null;
}

/**
 * The library's disc sets as merges: [rows] the library's album rows (title, subtitle, origTitle/origArtist, id);
 * [taken] the part keys the owner's merges hold; [refused] the sets the owner unmerged. Returns merge records
 * { id: "auto:<set>", auto: true, title, artist, at: 0, parts: [{ key, title, artist, origTitle, origArtist, id }] }.
 * @param {any[]} rows @param {Set<string>} taken @param {string[]} refused
 */
function discSets(rows, taken, refused) {
  const no = new Set(refused || []);
  /** @type {Map<string, { base: string, artist: string, parts: { n: number, row: any }[] }>} */ const sets = new Map();
  for (const row of rows || []) {
    const title = String(row.origTitle || row.title || ""), artist = String(row.origArtist || row.subtitle || "");
    const d = discOf(title);
    if (!d || !artist.trim()) continue;
    const key = partKey(title, artist);
    if (!key || taken.has(key)) continue;
    const set = d.style + "|" + artistKey(artist) + "|" + norm(d.base);
    if (no.has(set)) continue;
    const s = sets.get(set) || { base: d.base, artist, parts: [] };
    s.parts.push({ n: d.n, row });
    sets.set(set, s);
  }
  const out = [];
  for (const [set, s] of sets) {
    const ns = s.parts.map((p) => p.n);
    if (s.parts.length < 2 || new Set(ns).size !== ns.length) continue;   // a disc twice: two copies, not one set
    if (set.startsWith("number|") && !(ns.includes(1) && ns.includes(2))) continue;
    const parts = s.parts.slice().sort((a, b) => a.n - b.n).map(({ row }) => {
      const origTitle = String(row.origTitle || row.title || ""), origArtist = String(row.origArtist || row.subtitle || "");
      return { key: /** @type {string} */ (partKey(origTitle, origArtist)), title: String(row.title || ""), artist: String(row.subtitle || ""),
        origTitle, origArtist, id: row.id != null ? String(row.id) : null };
    });
    out.push({ id: "auto:" + set, auto: true, title: s.base, artist: s.artist, at: 0, parts });
  }
  return out;
}

module.exports = { discOf, discSets };
