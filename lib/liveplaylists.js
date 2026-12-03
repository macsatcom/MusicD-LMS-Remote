// @ts-check
"use strict";

/* Live Playlists — rule-based playlists that are re-evaluated every time they
 * are opened, rather than a stored list of tracks.
 *
 * A Live Playlist stores a saved LIBRARY VIEW (the same sort + focus query the
 * Library wall builds) and nothing else. Opening one runs that query against
 * the current index, so a playlist like "80s Jazz I've never played" gains and
 * loses albums on its own as the library and the play history change. This is
 * modelled on the sibling Roon build's smart playlists; the LMS port adds
 * GENRE as a rule, which Roon couldn't offer because it partitions genre into
 * a separate browse tree.
 *
 * Storage is a plain JSON file under DATA_DIR — same no-native-deps approach as
 * lib/plays.js and lib/albumedits.js.
 *
 * Shape per entry:
 *   { id, name, view, limit, order, at }
 * where `view` is { sort, dir, seed, decade[], source[], genre[], played }.
 *
 * `limit` and `order` live BESIDE the view, not inside it, because they are not
 * part of the query: two playlists can share a rule set and differ in how many
 * albums they deliver or what order they come out in. That is also why the
 * caller applies the limit by slicing rather than passing it into libraryView(),
 * whose memo is keyed on the query alone — folding it in would make two
 * playlists with the same rules share one cache entry and one limit.
 *
 * SANITISE ON LOAD: every record is re-validated against the current rule
 * vocabulary each time it is read, not just when written. A hand-edited or
 * corrupt file, or a view saved by an older build whose sort no longer exists,
 * degrades to a sane default instead of producing a broken query — the caller
 * supplies the vocabulary so this module never drifts from the Library's own.
 */

const fs = require("fs");
const path = require("path");

const MAX = 50;   // plenty for a person; stops a runaway writer growing the file

// How many albums a Live Playlist actually delivers. A rule can match the whole
// library — "never played" on a fresh install matches everything — but a
// playlist of thousands of albums is hundreds of hours and one LMS
// playlistcontrol call per album to queue. Nobody listens to that. The limit
// makes the number the user is SHOWN equal the number they GET, which is the
// part that was misleading.
const LIMIT_DEFAULT = 100;
const LIMIT_MAX     = 400;
const LIMIT_OPTIONS = [25, 50, 100, 200, 400];

// What order the playlist comes out in — a separate axis from the view's sort.
//   "album"  — the view's own sort, albums queued the way it ranked them.
//   "random" — the albums shuffled, SEEDED off the view's own seed so the order
//              stays put while the user scrolls instead of reshuffling under
//              them (the listing is paged; a fresh shuffle per request would
//              repeat some albums and skip others).
const ORDERS       = ["album", "random"];
const ORDER_DEFAULT = "album";

/* The rules, over the Library's vocabulary ([sorts], [playeds]: injected, so a saved rule can never name a sort the
 * Library doesn't have). Pure: the plugin ports them (lms-plugin/MallardHelper/LivePlaylists.pm). */
function makeRules(sorts, playeds) {
  sorts = new Set(sorts || ["album"]);
  playeds = new Set(playeds || ["any"]);
  const str = (v) => String(v == null ? "" : v);
  const list = (v) => Array.isArray(v) ? [...new Set(v.map(str).filter(Boolean))] : [];

  // Every facet the Library engine offers. Values are STRINGS end to end, and a
  // leading "!" means EXCLUDE — so validation must look at the value AFTER the
  // prefix and put it back, never parse the whole string. Parsing the decade to
  // an int (as this used to) silently destroyed "!1990".
  const FACET_IDS = ["genre", "tag", "source", "decade", "year", "label", "type", "format",
                     "rate", "bits", "chan", "letter", "added"];   // chan: channels (item 84), tag: Mallard's tags (item 83)
  const splitNot = (v) => (v.charAt(0) === "!" ? { not: true, val: v.slice(1) } : { not: false, val: v });
  const keepDecade = (val) => {
    const d = parseInt(val, 10);
    return Number.isFinite(d) && d % 10 === 0 && d >= 1000 && d <= 3000 ? String(d) : null;
  };
  const keepYear = (val) => { const y = parseInt(val, 10); return Number.isFinite(y) && y >= 1000 && y <= 3000 ? String(y) : null; };   // item 132
  function facetList(id, raw) {
    const out = [];
    for (const item of list(raw)) {
      const { not, val } = splitNot(item);
      // Decades are decade-START years; anything else is dropped rather than
      // silently matching nothing at query time.
      const keep = id === "decade" ? keepDecade(val) : id === "year" ? keepYear(val) : (val || null);
      if (keep) out.push(not ? "!" + keep : keep);
    }
    return [...new Set(out)];
  }

  function sanitizeView(v) {
    v = v && typeof v === "object" ? v : {};
    const seed = parseInt(v.seed, 10);
    const out = {
      sort:   sorts.has(str(v.sort)) ? str(v.sort) : "album",
      dir:    str(v.dir) === "desc" ? "desc" : "asc",
      seed:   Number.isFinite(seed) && seed > 0 ? seed : 1,
      played: playeds.has(str(v.played)) ? str(v.played) : "any",
    };
    for (const id of FACET_IDS) out[id] = facetList(id, v[id]);
    return out;
  }

  // [newId]/[now] make a missing id and time: injected, so the plugin's copy answers the same.
  function sanitizeRecord(r, newId, now) {
    if (!r || typeof r !== "object") return null;
    const name = str(r.name).trim().slice(0, 120);
    if (!name) return null;                       // unnamed → not a playlist
    // Absent on every playlist saved before these shipped, which is the safe
    // direction: they take the default rather than staying uncapped. There is
    // deliberately no "unlimited" — a zero or a garbage value falls back to the
    // default, not to unbounded.
    const lim = parseInt(r.limit, 10);
    return {
      id:   str(r.id) || newId(),
      name,
      view: sanitizeView(r.view),
      limit: Number.isFinite(lim) && lim > 0 ? Math.min(lim, LIMIT_MAX) : LIMIT_DEFAULT,
      // Must be an exact member: the endpoints branch on this string, and an
      // unrecognised value passed through would take whichever branch its
      // comparison happened to miss.
      order: ORDERS.includes(str(r.order)) ? str(r.order) : ORDER_DEFAULT,
      at:   Number.isFinite(r.at) ? r.at : now,
    };
  }

  /* The stored document's playlists, each sanitised ON READ (an old or hand-edited file degrades, never breaks). */
  function rowsOf(j, newId, now) {
    const rows = Array.isArray(j) ? j : (j && j.playlists) || [];
    return rows.map((r) => sanitizeRecord(r, newId, now)).filter(Boolean).slice(0, MAX);
  }

  /* Create, or update in place when an id is supplied (a rename doesn't fork a twin). Saving under a NAME that exists
   * is a save-over; the cap applies only to genuinely new records. { rows, rec } (rec null: unnamed, or the list full). */
  function putRows(rows, { id, name, view, limit, order }, newId, now) {
    const out = rows.slice();
    const rec = sanitizeRecord({ id: id || newId(), name, view, limit, order, at: now }, newId, now);
    if (!rec) return { rows, rec: null };
    const at = id ? out.findIndex(r => r.id === id) : -1;
    if (at >= 0) out[at] = rec;
    else {
      const byName = out.findIndex(r => r.name.toLowerCase() === rec.name.toLowerCase());
      if (byName >= 0) { rec.id = out[byName].id; out[byName] = rec; }
      else {
        if (out.length >= MAX) return { rows, rec: null };      // caller surfaces "list is full"
        out.push(rec);
      }
    }
    return { rows: out, rec };
  }

  return { sanitizeView, sanitizeRecord, rowsOf, putRows };
}

function factory(opts) {
  const FILE = path.join(opts.dataDir, "live-playlists.json");
  const rules = makeRules(opts.sorts, opts.playeds);
  const newId = () => "lp_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function load() {
    try { return rules.rowsOf(JSON.parse(fs.readFileSync(FILE, "utf8")), newId, Date.now()); }
    catch (e) { return []; }   // first run / unreadable → empty, never throws
  }

  function save(rows) {
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(rows.slice(0, MAX), null, 2));
    } catch (e) {
      // Best-effort: a failed write loses this edit, nothing else.
    }
    return rows;
  }

  function list_() { return load(); }

  function put(input) {
    const r = rules.putRows(load(), input, newId, Date.now());
    if (r.rec) save(r.rows);
    return r.rec;
  }

  function remove(id) {
    const rows = load();
    const kept = rows.filter(r => r.id !== String(id));
    if (kept.length === rows.length) return false;
    save(kept);
    return true;
  }

  function get(id) { return load().find(r => r.id === String(id)) || null; }

  return { list: list_, get, put, remove, sanitizeView: rules.sanitizeView, MAX };
}

/* A playlist's albums in its own order: the Library view's, or (order "random") SEEDED off the view's own seed — never
 * Math.random(): the listing is paged, and a fresh shuffle per request would repeat some albums and skip others. Shuffled
 * BEFORE the limit's slice: a random playlist of 100 is 100 drawn from the whole match. */
function ordered(albums, rec, seededRank) {
  if ((rec.order || "album") !== "random") return albums;
  const seed = (rec.view && rec.view.seed) || 1;
  return albums.slice().sort((a, b) => seededRank(a.nTitle + a.nArtist, seed) - seededRank(b.nTitle + b.nArtist, seed));
}

/* A playlist's row: up to four DISTINCT covers in its own order (what Play Now starts with), what it DELIVERS (total, its
 * limit) and what the rule found (matched). */
function summaryOf(rec, albums) {
  const art = [];
  for (const a of albums) {
    if (a.image_key && !art.includes(a.image_key)) art.push(a.image_key);
    if (art.length === 4) break;
  }
  return { id: rec.id, name: rec.name, view: rec.view, limit: rec.limit, order: rec.order, total: Math.min(albums.length, rec.limit), matched: albums.length, art };
}

module.exports = Object.assign(factory, { makeRules, ordered, summaryOf, MAX, LIMIT_DEFAULT, LIMIT_MAX });
