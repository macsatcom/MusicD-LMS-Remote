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
 * QOBUZ IS THE SECOND SOURCE (owner, 2 Dec): an album MusicBrainz gives no date (no release id, or none there) is looked
 * for on Qobuz through Mallard helper's own search (`mallard search`, its `released` = Qobuz's release_date_original), one
 * album a second after the MusicBrainz pass: the library's own Qobuz import by its id, else the same title by the same
 * artist (search.normalize, artistKey), the earliest day among them. Kept by the album's favourites key in `qobuz`
 * ("" = Qobuz has none); a search that fails, or a helper too old to say `released`, is not kept.
 * THE RELEASE GROUP TOO (item 121, Mandarin's Library.Versions.cs): the same answer names the album's MusicBrainz release
 * group; it is kept by release id in `groups` ("" = none) and stamped as `mbGroup`, which lib/albumversions.js reads
 * first, as Mandarin does: one release group is one album, two are two. A release asked before this is asked again once.
 * lms-plugin/MallardHelper/ReleaseDates.pm is the plugin's copy (lib/plugin-parity-apps.test.js holds the two).
 */
const fs = require("fs");
const path = require("path");
const { mbWait, MB_UA } = require("./musicbrainz");
const keyFor = /** @type {(title: any, artist: any) => string|null} */ (/** @type {any} */ (require("./favourites")).keyFor);   // its key (exported beside the factory)
const search = require("./search");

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

/** The release group a MusicBrainz release answer names: its id, "" when none. @param {any} json @returns {string} */
function groupOf(json) {
  const rg = json && json["release-group"];
  const id = rg && (typeof rg.id === "string" || typeof rg.id === "number") ? String(rg.id) : "";
  return /^[0-9a-f-]{36}$/i.test(id) ? id.toLowerCase() : "";
}

/** An album's key for Qobuz's answers (the favourites' key: survives rescans). @param {any} rec @returns {string} */
const qobuzKey = (rec) => keyFor(rec.title, rec.subtitle) || "";

/** Whether MusicBrainz has had its say on [rec] and gave no date (so Qobuz is asked). @param {any} rec @param {Record<string, string>} dates */
function needsQobuz(rec, dates) { return !!rec && (!rec.mbid || dates[String(rec.mbid)] === ""); }

/**
 * The day Qobuz gives [rec] among the search answer [albums] ({ id, title, artist, released }): the library's own
 * Qobuz import by its id, else every album of the same title by the same artist, the earliest; "" when none.
 * @param {any} rec @param {any[]} albums @returns {string}
 */
function qobuzDateOf(rec, albums) {
  const text = (/** @type {any} */ v) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
  const dated = (albums || []).filter((a) => a && DATE.test(text(a.released)));
  const m = /^qobuz:album:(.+)$/.exec(text(rec && rec.extid));
  const own = m ? dated.find((a) => text(a.id) === m[1]) : null;
  if (own) return text(own.released);
  const t = search.normalize(text(rec && rec.title)), ar = search.artistKey(text(rec && rec.subtitle));
  if (!t || !ar) return "";
  const days = dated.filter((a) => search.normalize(text(a.title)) === t && search.artistKey(text(a.artist)) === ar).map((a) => text(a.released)).sort();
  return days[0] || "";
}

/**
 * Stamps [records] with what [dates] (release id → date) knows, else [qobuz] (album key → date): `released` set where
 * known, taken off where not; and `mbGroup` from [groups] (release id → release group). Returns how many records changed
 * and how many of those were groups (the versions are grouped again on those).
 * @param {any[]} records @param {Record<string, string>} dates @param {Record<string, string>} [qobuz] @param {Record<string, string>} [groups]
 * @returns {{ changed: number, groups: number }}
 */
function stamp(records, dates, qobuz, groups) {
  let changed = 0, moved = 0;
  for (const rec of records || []) {
    const d = (rec && rec.mbid ? dates[String(rec.mbid)] : "") || (rec && qobuz ? qobuz[qobuzKey(rec)] : "");
    const want = d || undefined;
    if (rec.released !== want) { if (want) rec.released = want; else delete rec.released; changed++; }
    const g = (rec && rec.mbid && groups ? groups[String(rec.mbid)] : "") || undefined;
    if (rec.mbGroup !== g) { if (g) rec.mbGroup = g; else delete rec.mbGroup; changed++; moved++; }
  }
  return { changed, groups: moved };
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
 * records were stamped (the Library's views are dropped; with `true` when release groups moved: the versions regrouped).
 * [qobuz]: Mallard helper's Qobuz search (term → albums, or null when it can't say); [pause]: between two of its asks.
 * @param {{ dataDir: string, log?: any, records: () => any[], changed: (regroup?: boolean) => void, fetchJson?: (url: string) => Promise<{ status: number, json?: any }>,
 *   qobuz?: (term: string) => Promise<any[]|null>, pause?: number }} deps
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
  /** @type {Record<string, string>} */ let fromQobuz = {};
  /** @type {Record<string, string>} */ let groups = {};
  let running = false, again = false;
  const pause = deps.pause == null ? 1000 : deps.pause;

  function load() {
    if (dates) return dates;
    try {
      const j = JSON.parse(fs.readFileSync(file, "utf8"));
      dates = j && j.dates && typeof j.dates === "object" ? j.dates : {};
      fromQobuz = j && j.qobuz && typeof j.qobuz === "object" ? j.qobuz : {};
      groups = j && j.groups && typeof j.groups === "object" ? j.groups : {};
    } catch (e) { dates = {}; }
    return /** @type {Record<string, string>} */ (dates);
  }
  function save() {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + ".tmp", JSON.stringify({ dates: load(), qobuz: fromQobuz, groups }));
      fs.renameSync(file + ".tmp", file);
    } catch (e) { log.warn("couldn't keep the release dates: " + /** @type {Error} */ (e).message); }
  }
  function apply() { const s = stamp(deps.records(), load(), fromQobuz, groups); if (s.changed) deps.changed(s.groups > 0); }

  /** The albums MusicBrainz gave no date, asked of Qobuz one at a time; stops when the helper can't say. */
  async function askQobuz() {
    if (!deps.qobuz) return;
    const d = load(), seen = new Set();
    const todo = deps.records().filter((r) => {
      if (!needsQobuz(r, d)) return false;
      const k = qobuzKey(r);
      if (!k || k in fromQobuz || seen.has(k)) return false;
      seen.add(k); return true;
    });
    if (!todo.length) return;
    log.info(todo.length + " albums' release dates to find on Qobuz");
    let n = 0;
    for (const rec of todo) {
      if (n) await new Promise((r) => setTimeout(r, pause));
      const q = /** @type {(term: string) => Promise<any[]|null>} */ (deps.qobuz), term = String(rec.subtitle || "") + " " + String(rec.title || "");
      const albums = await Promise.resolve().then(() => q(term)).catch(() => null);
      // no answer, or a helper from before `released` (every row without it): not kept, asked on a later pass
      if (!albums || (albums.length && !albums.some((a) => a && "released" in a))) { log.info("Qobuz can't say now: the rest wait for the next pass"); break; }
      fromQobuz[qobuzKey(rec)] = qobuzDateOf(rec, albums);
      if (++n % SAVE_EVERY === 0) { save(); apply(); }
    }
    save(); apply();
  }

  /** One pass over the release ids not asked yet. */
  async function sweep() {
    if (running) { again = true; return; }
    running = true;
    try {
      do {
        again = false;
        const d = load();
        const todo = [...new Set(deps.records().map((r) => (r && r.mbid ? String(r.mbid) : "")).filter((m) => m && (!(m in d) || !(m in groups))))];
        if (!todo.length) continue;
        log.info(todo.length + " albums' release dates to find on MusicBrainz");
        let fails = 0, n = 0;
        for (const mbid of todo) {
          await mbWait();
          let r = null;
          try { r = await fetchJson(base + "/" + encodeURIComponent(mbid) + "?inc=release-groups&fmt=json"); } catch (e) { r = null; }
          if (r && r.status === 200) { d[mbid] = releasedOf(r.json); groups[mbid] = groupOf(r.json); fails = 0; }
          else if (r && (r.status === 404 || r.status === 400)) { d[mbid] = ""; groups[mbid] = ""; fails = 0; }   // MusicBrainz has no such release
          else if (++fails >= MAX_FAILS) { log.info("MusicBrainz isn't answering: the release dates wait for the next pass"); break; }
          if (++n % SAVE_EVERY === 0) { save(); apply(); }
        }
        save(); apply();
      } while (again);
      await askQobuz();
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

module.exports = { releasedOf, groupOf, stamp, sortKey, qobuzDateOf, needsQobuz, qobuzKey, makeReleaseDates, shared };
