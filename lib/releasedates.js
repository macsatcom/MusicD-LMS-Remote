// @ts-check
"use strict";
/*
 * releasedates.js — each album's RELEASE DATE, the day it came out (owner, 2 Dec, bug-list item 85: "Sort by release
 * date, the exact date (day/month/year), newest or oldest first"). Lyrion keeps a year only and Music & Artist
 * Information has no date, so it is asked of MusicBrainz by the album's release id (Lyrion's tag M, `mbid`), in the
 * background, one album at a time through the app's ONE MusicBrainz gate (lib/musicbrainz.js), never all at once (the
 * gate is shared with what a screen asks). The answer is the release group's FIRST release date (the album's own day, not
 * a reissue's), else the release's own; kept for good in data/cache/release-dates.json by release id ("" = MusicBrainz
 * has none), so it survives rescans, edits and merges, and a version sharing a release id costs nothing. A failure (no
 * answer, 503) is not kept: it is asked again on a later pass; five in a row end the pass. Records carry `released`
 * ("YYYY-MM-DD", "YYYY-MM" or "YYYY") only when known; the Library's "released" sort reads sortKey (lib/libraryview.js).
 * lms-plugin/MallardHelper/ReleaseDates.pm is the plugin's copy (lib/plugin-parity-apps.test.js holds the two).
 */
const fs = require("fs");
const path = require("path");
const { mbWait, MB_UA } = require("./musicbrainz");

const DATE = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;
const SAVE_EVERY = 50;
const MAX_FAILS = 5;

/**
 * The date a MusicBrainz release answer gives: its release group's first release date, else its own; "" when neither.
 * @param {any} json @returns {string}
 */
function releasedOf(json) {
  const text = (/** @type {any} */ v) => (typeof v === "string" || typeof v === "number" ? String(v) : "");   // as Perl reads it
  const rg = json && json["release-group"];
  const first = rg ? text(rg["first-release-date"]) : "";
  if (DATE.test(first)) return first;
  const own = json ? text(json.date) : "";
  return DATE.test(own) ? own : "";
}

/**
 * Stamps [records] with what [dates] (release id → date) knows: `released` set where known, taken off where not.
 * Returns how many records changed. @param {any[]} records @param {Record<string, string>} dates @returns {number}
 */
function stamp(records, dates) {
  let changed = 0;
  for (const rec of records || []) {
    const d = rec && rec.mbid ? dates[String(rec.mbid)] : "";
    const want = d || undefined;
    if (rec.released !== want) { if (want) rec.released = want; else delete rec.released; changed++; }
  }
  return changed;
}

/**
 * What the "released" sort orders by: the date when known, else the year (the start of it), else nothing (held out).
 * @param {any} rec @returns {string|null}
 */
function sortKey(rec) {
  if (rec && rec.released) return String(rec.released);
  const y = rec ? Number(rec.year) : 0;
  return Number.isInteger(y) && y > 0 ? String(y).padStart(4, "0") : null;
}

/**
 * The background finder. [records]: the index's records now (a rebuild replaces the array); [changed]: called after
 * records were stamped (the Library's views are dropped).
 * @param {{ dataDir: string, log?: any, records: () => any[], changed: () => void, fetchJson?: (url: string) => Promise<{ status: number, json?: any }> }} deps
 */
function makeReleaseDates(deps) {
  const file = path.join(deps.dataDir, "cache", "release-dates.json");
  const log = deps.log || { info() {}, warn() {}, debug() {} };
  const base = (process.env.MDR_MB_BASE || "https://musicbrainz.org/ws/2/artist").replace(/\/artist$/, "/release");
  const fetchJson = deps.fetchJson || (async (url) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    try {
      const res = await fetch(url, { headers: { "User-Agent": MB_UA, Accept: "application/json" }, signal: ctl.signal });
      return { status: res.status, json: res.ok ? await res.json() : undefined };
    } finally { clearTimeout(timer); }
  });
  /** @type {Record<string, string>|null} */ let dates = null;
  let running = false, again = false;

  function load() {
    if (dates) return dates;
    try { const j = JSON.parse(fs.readFileSync(file, "utf8")); dates = j && j.dates && typeof j.dates === "object" ? j.dates : {}; } catch (e) { dates = {}; }
    return /** @type {Record<string, string>} */ (dates);
  }
  function save() {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + ".tmp", JSON.stringify({ dates: load() }));
      fs.renameSync(file + ".tmp", file);
    } catch (e) { log.warn("couldn't keep the release dates: " + /** @type {Error} */ (e).message); }
  }
  function apply() { if (stamp(deps.records(), load())) deps.changed(); }

  /** One pass over the release ids not asked yet. */
  async function sweep() {
    if (running) { again = true; return; }
    running = true;
    try {
      do {
        again = false;
        const d = load();
        const todo = [...new Set(deps.records().map((r) => (r && r.mbid ? String(r.mbid) : "")).filter((m) => m && !(m in d)))];
        if (!todo.length) break;
        log.info(todo.length + " albums' release dates to find on MusicBrainz");
        let fails = 0, n = 0;
        for (const mbid of todo) {
          await mbWait();
          let r = null;
          try { r = await fetchJson(base + "/" + encodeURIComponent(mbid) + "?inc=release-groups&fmt=json"); } catch (e) { r = null; }
          if (r && r.status === 200) { d[mbid] = releasedOf(r.json); fails = 0; }
          else if (r && (r.status === 404 || r.status === 400)) { d[mbid] = ""; fails = 0; }   // MusicBrainz has no such release
          else if (++fails >= MAX_FAILS) { log.info("MusicBrainz isn't answering: the release dates wait for the next pass"); break; }
          if (++n % SAVE_EVERY === 0) { save(); apply(); }
        }
        save(); apply();
      } while (again);
    } finally { running = false; }
  }

  return {
    /** After an index build: the dates known stamped at once, the rest looked for behind. */
    onIndex() { apply(); sweep().catch((e) => log.warn("release dates: " + e.message)); },
    sweep,
    dates: load,
  };
}

/** @type {ReturnType<typeof makeReleaseDates>|null} */ let one = null;
/** The one finder (index.js builds the index in more than one place). @param {Parameters<typeof makeReleaseDates>[0]} deps */
function shared(deps) { if (!one) one = makeReleaseDates(deps); return one; }

module.exports = { releasedOf, stamp, sortKey, makeReleaseDates, shared };
