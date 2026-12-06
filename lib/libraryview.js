// @ts-check
"use strict";
/*
 * libraryview.js — the Library wall's ordered, paginated, faceted browse, out of index.js (bug-list item 70: so the
 * Mallard plugin's port can be held to it — lib/plugin-parity.test.js runs both over one library). Unchanged in what it
 * does: everything else samples the library at random (/api/random-albums); this is the one DETERMINISTIC view, so the
 * same query always gives the same order, page after page. Semantics mirror the sibling Roon build: values OR within a
 * facet group, groups AND together; `dir` literally reverses the comparator for every sort; ties break on sortTitle.
 *
 * Focus facets come from ONE table (libFacetDefs): counting (/api/library/facets) and filtering (libraryView) call the
 * SAME values() per facet. VALUES ARE STRINGS end to end, and a leading "!" EXCLUDES (facetMatch) — Live Playlists
 * persist the same strings. `addedAt` is epoch SECONDS. A sorted view is memoised per parameter combination, keyed
 * partly on index.builtAt, so scrolling re-slices one array and a reindex invalidates it.
 */
const search = require("./search");
const { QUALITY_TYPE_LABELS, rateShort, channelsLabel } = require("./nowquality");
const { KINDS } = require("./albumkinds");

const LIB_SORTS = new Set(["album", "artist", "year", "released", "genre", "added", "plays", "lastplayed", "random"]);   // released: item 85
const { sortKey: releasedKey } = require("./releasedates");
const LIB_ADDED_WINDOWS = [
  { value: "7", label: "Week", days: 7 },
  { value: "30", label: "Month", days: 30 },
  { value: "90", label: "3 months", days: 90 },
  { value: "365", label: "Year", days: 365 },
];
const SRC_LABEL = /** @type {Record<string, string>} */ ({ local: "Local files", qobuz: "Qobuz", tidal: "TIDAL", spotify: "Spotify", yousee: "YouSee", telmore: "Telmore" });
const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
const CACHE_MAX = 8;
const CHIP_MAX = 40;

/** Deterministic shuffle: a pure function of (album, seed), so paging never reshuffles. @param {string} str @param {number} seed */
function seededRank(str, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

/** Does an album's values satisfy a selection? OR within a facet; "!value" EXCLUDES and always wins. @param {string[]} selected @param {string[]} values */
function facetMatch(selected, values) {
  if (!selected || !selected.length) return true;
  let wanted = false, sawInclude = false;
  for (const sel of selected) {
    if (sel.charAt(0) === "!") { if (values.includes(sel.slice(1))) return false; }
    else { sawInclude = true; if (values.includes(sel)) wanted = true; }
  }
  return sawInclude ? wanted : true;
}

/**
 * @typedef {{ id: string, label: string, values: (r: any) => string[], sort?: string, order?: string[], labels?: (v: string) => string, all?: boolean }} FacetDef
 * [tags]: an album's own tags (lib/tags.js, item 83), [tagsRev] their revision (a kept view is kept by it).
 * @param {{ index: () => any, plays: () => any, labelName: (r: any) => string|null, now?: () => number, tags?: (r: any) => string[], tagsRev?: () => number }} deps
 */
function makeLibraryView(deps) {
  const now = deps.now || Date.now;
  /** @type {Map<string, any[]>} */ const cache = new Map();
  const shownOf = () => { const i = deps.index(); return i.shown || i.records; };

  /** @returns {FacetDef[]} */
  function libFacetDefs() {
    return [
      { id: "genre", label: "Genre", values: (r) => require("./albumgenres").genresOf(r), sort: "count" },   // every genre (items 74/78)
      { id: "tag", label: "Tags", values: (r) => (deps.tags ? deps.tags(r) : []), sort: "count" },   // Mallard's own tags (item 83)
      { id: "source", label: "Source", values: (r) => [String(r.source || "local")], order: ["local", "qobuz", "tidal", "spotify", "yousee", "telmore"], labels: (v) => SRC_LABEL[v] || v },
      { id: "decade", label: "Decade", values: (r) => (r.year != null && r.year >= 1000 ? [String(Math.floor(r.year / 10) * 10)] : []),
        sort: "numeric-desc", labels: (v) => v + "s" },
      // each year on its own (owner, 3 Dec, item 132: the Shelf has years, the Library only decades); every year shown
      { id: "year", label: "Year", values: (r) => (r.year != null && r.year >= 1000 ? [String(Math.floor(Number(r.year)))] : []),
        sort: "numeric-desc", all: true },
      { id: "label", label: "Record label", values: (r) => { const n = deps.labelName(r); return n ? [n] : []; }, sort: "count" },
      // the kinds of release, as the Shelf's Types (owner, 3 Dec, item 151); an album can be two (a live compilation)
      { id: "type", label: "Types", values: (r) => (Array.isArray(r.kinds) ? r.kinds.map(String) : []), order: KINDS.map((k) => k.id),
        labels: (v) => (KINDS.find((k) => k.id === v) || { many: v }).many },
      { id: "format", label: "Format", values: (r) => (r.fmtType ? [String(r.fmtType)] : []), sort: "count",
        labels: (v) => QUALITY_TYPE_LABELS[v] || v.toUpperCase() },
      { id: "rate", label: "Sample rate", values: (r) => (r.fmtRate ? [String(r.fmtRate)] : []), sort: "numeric-desc", labels: (v) => rateShort(Number(v)) + " kHz" },
      { id: "bits", label: "Bit depth", values: (r) => (r.fmtBits ? [String(r.fmtBits)] : []), sort: "numeric-desc", labels: (v) => v + "-bit" },
      { id: "chan", label: "Channels", values: (r) => (r.fmtChans ? [String(r.fmtChans)] : []), sort: "numeric-desc", labels: (v) => channelsLabel(Number(v)) },   // item 84
      { id: "letter", label: "Starts with", values: (r) => {
        const c = String(r.sortTitle || "").charAt(0).toUpperCase();
        return c ? [/[A-Z]/.test(c) ? c : "#"] : [];
      }, sort: "alpha" },
      { id: "added", label: "Added in the last", values: (r) => {
        if (r.addedAt == null) return [];
        const ms = r.addedAt < 1e11 ? r.addedAt * 1000 : r.addedAt;   // LMS tag D is epoch SECONDS
        const age = now() - ms;
        return LIB_ADDED_WINDOWS.filter((w) => age >= 0 && age <= w.days * 86400000).map((w) => w.value);
      }, order: LIB_ADDED_WINDOWS.map((w) => w.value), labels: (v) => (LIB_ADDED_WINDOWS.find((w) => w.value === v) || { label: v }).label },
    ];
  }

  /** The wall for query [q] (sort, dir, seed, played, prefix, and a value list per facet id). @param {any} q @returns {any[]} */
  function libraryView(q) {
    const index = deps.index(), plays = deps.plays();
    const sort = LIB_SORTS.has(String(q.sort || "")) ? String(q.sort) : "album";
    const desc = String(q.dir || "asc") === "desc";
    const seed = parseInt(q.seed, 10) || 1;
    const asList = (/** @type {any} */ v) => (v === undefined ? [] : (Array.isArray(v) ? v : [v])).map(String).filter(Boolean);
    const defs = libFacetDefs();
    const picked = defs.map((d) => ({ def: d, sel: asList(q[d.id]) })).filter((x) => x.sel.length);
    const played = String(q.played || "any");
    const prefix = search.sortKey(String(q.prefix || "").trim());
    const sig = [index.builtAt, deps.tagsRev ? deps.tagsRev() : 0, sort, desc, seed, played, "p:" + prefix, ...defs.map((d) => d.id + ":" + asList(q[d.id]).join(","))].join("|");
    const hit = cache.get(sig);
    if (hit) return hit;

    let list = shownOf();   // one tile per album (item 64)
    for (const { def, sel } of picked) list = list.filter((/** @type {any} */ r) => facetMatch(sel, def.values(r)));
    if (prefix) list = list.filter((/** @type {any} */ r) => String(r.sortTitle || "").startsWith(prefix) || String(r.sortArtist || "").startsWith(prefix));
    if (played !== "any") {
      const months = parseInt(played, 10);
      const seen = played === "never" ? plays.getPlayedTitlesSince(0)
        : plays.getPlayedTitlesSince(now() - (Number.isFinite(months) && months > 0 ? months : 6) * MONTH_MS);
      list = list.filter((/** @type {any} */ r) => !seen.has(String(r.title || "").toLowerCase().trim()));
    }
    const stats = sort === "plays" || sort === "lastplayed" ? plays.getPlayStats() : null;
    const statOf = (/** @type {any} */ r) => stats.get(String(r.title || "").toLowerCase().trim());
    const byTitle = (/** @type {any} */ a, /** @type {any} */ b) => a.sortTitle.localeCompare(b.sortTitle);
    /** @type {Record<string, (a: any, b: any) => number>} */
    const cmps = {
      album: (a, b) => byTitle(a, b) || a.sortArtist.localeCompare(b.sortArtist),
      artist: (a, b) => a.sortArtist.localeCompare(b.sortArtist) || byTitle(a, b),
      genre: (a, b) => String(a.genre || "").toLowerCase().localeCompare(String(b.genre || "").toLowerCase()) || byTitle(a, b),
      year: (a, b) => (a.year - b.year) || byTitle(a, b),
      // the day it came out (lib/releasedates.js: MusicBrainz's, else its year): compared as text, as Perl's cmp
      released: (a, b) => { const x = /** @type {string} */ (releasedKey(a)), y = /** @type {string} */ (releasedKey(b)); return (x < y ? -1 : x > y ? 1 : 0) || byTitle(a, b); },
      added: (a, b) => (a.addedAt - b.addedAt) || byTitle(a, b),
      plays: (a, b) => ((statOf(a) || {}).count || 0) - ((statOf(b) || {}).count || 0) || byTitle(a, b),
      lastplayed: (a, b) => ((statOf(a) || {}).lastTs || 0) - ((statOf(b) || {}).lastTs || 0) || byTitle(a, b),
      random: (a, b) => seededRank(a.nTitle + a.nArtist, seed) - seededRank(b.nTitle + b.nArtist, seed),
    };
    const cmp = cmps[sort];
    let out;
    if (sort === "year" || sort === "added" || sort === "released") {
      // An undated album is UNKNOWN, not year zero: held out and appended, so newest-first can't float them all up.
      const known = [], unknown = [];
      const missing = sort === "year" ? (/** @type {any} */ r) => r.year == null : sort === "released" ? (/** @type {any} */ r) => releasedKey(r) == null : (/** @type {any} */ r) => r.addedAt == null;
      for (const r of list) (missing(r) ? unknown : known).push(r);
      known.sort(cmp);
      if (desc) known.reverse();
      unknown.sort(byTitle);
      out = known.concat(unknown);
    } else {
      out = list.slice().sort(cmp);
      if (desc) out.reverse();
    }
    if (cache.size >= CACHE_MAX) cache.delete(/** @type {string} */ (cache.keys().next().value));   // FIFO evict
    cache.set(sig, out);
    return out;
  }

  /** The Focus sheet's lists: counts of the WHOLE library, never scoped to the active filters. */
  function facets() {
    const defs = libFacetDefs(), plays = deps.plays();
    const counts = defs.map(() => /** @type {Map<string, number>} */ (new Map()));
    const covered = defs.map(() => 0);
    for (const r of shownOf()) {
      defs.forEach((d, i) => {
        const vals = d.values(r);
        if (vals.length) covered[i]++;
        for (const v of vals) counts[i].set(v, (counts[i].get(v) || 0) + 1);
      });
    }
    const list = defs.map((d, i) => {
      let rows = [...counts[i].entries()].map(([value, count]) => ({ value, label: d.labels ? d.labels(value) : value, count }));
      if (d.order) {
        const rank = new Map(d.order.map((v, n) => [v, n]));
        rows.sort((a, b) => (rank.has(a.value) ? /** @type {number} */ (rank.get(a.value)) : 999) - (rank.has(b.value) ? /** @type {number} */ (rank.get(b.value)) : 999));
      } else if (d.sort === "numeric-desc") rows.sort((a, b) => Number(b.value) - Number(a.value));
      else if (d.sort === "alpha") rows.sort((a, b) => String(a.value).localeCompare(String(b.value)));
      else rows.sort((a, b) => b.count - a.count || String(a.value).localeCompare(String(b.value)));
      const total_values = rows.length;
      if (!d.all && rows.length > CHIP_MAX) rows = rows.slice(0, CHIP_MAX);   // the client makes a chip for anything selected beyond
      return { id: d.id, label: d.label, total_values, values: rows, covered: covered[i] };
    });
    const by = (/** @type {string} */ id) => list.find((f) => f.id === id);
    return {
      total: shownOf().length, facets: list, hasPlays: plays.getPlayedTitlesSince(0).size > 0,
      // the pre-v1.0.55 keys, as a PROJECTION of the same table (a client a version behind)
      dated: (by("decade") || { covered: 0 }).covered || 0, genred: (by("genre") || { covered: 0 }).covered || 0,
      decades: (by("decade") || { values: [] }).values.map((v) => ({ value: Number(v.value), label: v.label, count: v.count })),
      sources: (by("source") || { values: [] }).values, genres: (by("genre") || { values: [] }).values,
    };
  }

  return { libFacetDefs, libraryView, facets, clear: () => cache.clear() };
}

/**
 * The tile the apps draw. The quality badge is omitted when unknown (never a guess), and always sent when known: the
 * client hides it with one class, so a toggle never leaves tiles on screen in an old state. "N versions" (item 64).
 * Its year when known, for "Under album tiles" (item 77).
 * @param {any} rec
 */
function albumOut(rec) {
  /** @type {any} */
  const o = { offset: rec.offset, title: rec.title || "", subtitle: rec.subtitle || "", image_key: rec.image_key || null, source: rec.source || null, qobuz_id: search.qobuzIdFromExtid(rec.extid),
    merge_id: rec.mergeId || null, part_count: rec.partCount || null };
  if (rec.year) o.year = Number(rec.year);   // the line under the tile can say it (Settings → Appearance, item 77)
  if (rec.quality) { o.quality = rec.quality; if (rec.hires) o.hires = true; }
  if (rec.versionCount > 1) o.versions = rec.versionCount;
  return o;
}

/**
 * The album page's answer (GET /api/album). [tracks] are tracksForRecord's (lms.js trackRecord), in that order: a
 * track's identity is (offset, its PLACE here), so track_id is the place and no Lyrion id leaves the server;
 * length/tracknum/disc are left out when Lyrion doesn't know them; a merged set's disc is its part's place (`_disc`). [versions]: how many copies (item 64).
 * @param {any} rec @param {any[]} tracks @param {number} versions
 */
function albumDetail(rec, tracks, versions) {
  return require("./works").dress({
    album: { offset: rec.offset, title: rec.title, subtitle: rec.subtitle, image_key: rec.image_key, year: rec.year,
      merge_id: rec.mergeId || null, part_count: rec.partCount || null, main: rec.versionOf === undefined, versions,
      quality: rec.quality || null, hires: !!rec.hires, edited: !!rec.edited, source: rec.source || null,   // source: qobuz/tidal, its service's ⊕ (lib/streaminglib.js)
      genre: rec.genre || null, genres: require("./albumgenres").genresOf(rec), released: rec.released || null },   // released: the day it came out (item 85)   // main first: the facts line shows it, About lists them all
    tracks: tracks.map((t, i) => {
      /** @type {any} */ const o = { track_id: i, title: t.title, subtitle: t.artist || "" };
      if (Number.isFinite(t.duration) && t.duration > 0) o.length = t.duration;
      if (Number.isFinite(t.trackNum)) o.tracknum = t.trackNum;
      const disc = Number.isFinite(t._disc) ? t._disc : t.disc;   // a merged set: its part's place (Discs tab, item 91)
      if (Number.isFinite(disc)) o.disc = disc;
      return o;
    }),
    actions: [{ kind: "play_now", title: "Play Now" }, { kind: "queue", title: "Queue" }, { kind: "play_next", title: "Next" }],
  }, tracks, rec.subtitle || "", require("./albumgenres").genresOf(rec));   // a classical album's works and head (item 131)
}

/**
 * GET /api/library/albums and /api/library/facets.
 * @param {any} app @param {ReturnType<typeof makeLibraryView>} lv
 * @param {{ connected: () => boolean, notConnected: (res: any) => any, ensureIndex: () => any, albumOut: (r: any) => any }} deps
 */
function mountLibraryView(app, lv, deps) {
  app.get("/api/library/albums", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.connected()) return deps.notConnected(res);
    try {
      await deps.ensureIndex();
      const view = lv.libraryView(req.query);
      const total = view.length;
      // Clamp to `total`, not total-1: past the end is an empty page, which is how infinite scroll detects the end.
      const offset = Math.max(0, Math.min(total, parseInt(req.query.offset || "0", 10) || 0));
      const count = Math.max(1, Math.min(200, parseInt(req.query.count || "60", 10) || 60));
      res.json({ albums: view.slice(offset, offset + count).map(deps.albumOut), offset, total });
    } catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });
  app.get("/api/library/facets", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.connected()) return deps.notConnected(res);
    try { await deps.ensureIndex(); res.json(lv.facets()); } catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });
}

module.exports = { makeLibraryView, mountLibraryView, albumOut, albumDetail, facetMatch, seededRank, LIB_SORTS, LIB_ADDED_WINDOWS };
