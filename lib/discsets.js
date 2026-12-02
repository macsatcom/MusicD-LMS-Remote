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

/** "Title (Disc 2)", "[CD 2]", "{Discs 2}", "(Disc 2 of 3)" — up to disc 240 (item 121) —, optionally a catalogue bracket after it. */
const DISC = /^(.*?)[\s\-–—:,]*[([{]\s*(?:discs?|disks?|cd)\s*\.?\s*(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|[a-h])(?:\s*(?:of|\/)\s*\d{1,3})?\s*[)\]}](\s*[([{][^()[\]{}]*[)\]}])?\s*$/i;
/** "Title - Disc 2", "Title: CD2", "Title cd 12" with no brackets (Mandarin's Scanner.Discs.cs separators). */
const BARE_DISC = /^(.*?)[\s\-–—:,]+(?:discs?|disks?|cd)\s*\.?\s*(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s*(?:of|\/)\s*\d{1,3})?$/i;
/** A disc's number as its marker says it: 2, "Two", "B" (item 112: Blur's "13 (Disc One)", Depeche Mode's "101 [Disc A]"). */
const WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const discNumber = (/** @type {string} */ s) => { const w = s.toLowerCase(); return /^\d+$/.test(w) ? Number(w) : WORDS.includes(w) ? WORDS.indexOf(w) + 1 : w.charCodeAt(0) - 96; };
/** "Title (2)": a bare number, counted only in a set that has its 1 and 2. */
const NUMBER = /^(.*?)\s*\((\d{1,3})\)\s*$/;
/**
 * "Title 2" with no brackets (item 121, owner: Bon Jovi's "100,000,000 Bon Jovi Fans Can't Be Wrong 1" … "4"): a set
 * only with its 1 and 2, every part the same year, and never after a word that numbers RECORDS ("Vol 2", "Part 2") or
 * on an artist's own name ("Peter Gabriel 2" is an album of its own).
 */
const TRAILING = /^(.*?\S)\s+(\d{1,3})$/;
const SERIES = /(?:^|\s)(?:vol|vols|volume|volumes|part|pt|no|nr|number|chapter|chap|book|act|episode|ep|series|season|op|opus|#)\.?$/i;
const MAX_DISC = 240;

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
  m = TRAILING.exec(t);
  if (m && m[1].trim() && !SERIES.test(m[1].trim()) && /[^\d\s.,]/.test(m[1])) return { base: m[1].trim(), n: Number(m[2]), style: "bare" };
  return null;
}

/** A bracket's words that name a disc, or a bare number ("Disc 2", "CD 12", "2"): never an edition (lib/discography.js baseOf). */
const DISC_WORDS = /^(?:(?:discs?|disks?|cd)\s*\.?\s*(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|[a-h])(?:\s*(?:of|\/)\s*\d{1,3})?|\d{1,3})$/i;
const isDiscMark = (/** @type {string} */ inner) => DISC_WORDS.test(String(inner || "").trim());

/** A disc's marker as discOf reads it, only when its number is a disc's: 1 to 240. @param {string} title */
function discMark(title) {
  const d = discOf(title);
  return d && d.n >= 1 && d.n <= MAX_DISC ? d : null;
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
    const d = discMark(title);
    if (!d || !artist.trim()) continue;
    if (d.style === "bare" && artistKey(d.base) === artistKey(artist)) continue;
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
    if (/^(number|bare)\|/.test(set) && !(ns.includes(1) && ns.includes(2))) continue;
    const years = new Set(s.parts.map((p) => Number(p.row.year) || 0).filter(Boolean));
    if (set.startsWith("bare|") && years.size > 1) continue;   // "Now 1" and "Now 2", years apart: two records
    const parts = s.parts.slice().sort((a, b) => a.n - b.n).map(({ row }) => {
      const origTitle = String(row.origTitle || row.title || ""), origArtist = String(row.origArtist || row.subtitle || "");
      return { key: /** @type {string} */ (partKey(origTitle, origArtist)), title: String(row.title || ""), artist: String(row.subtitle || ""),
        origTitle, origArtist, id: row.id != null ? String(row.id) : null };
    });
    out.push({ id: "auto:" + set, auto: true, title: s.base, artist: s.artist, at: 0, parts });
  }
  return out;
}

module.exports = { discOf, discSets, isDiscMark };
