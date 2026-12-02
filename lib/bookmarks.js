// @ts-check
"use strict";
/*
 * bookmarks.js — the Library's BOOKMARKS (owner, 2 Dec, bug-list item 82: Roon's own — a bookmark saves the Library's
 * Focus + sort under a name, reopened from the Library in one tap). A bookmark is a NAMED VIEW, nothing else: the same
 * view a Dynamic Playlist keeps (lib/liveplaylists.js makeRules().sanitizeView, so a saved view can never name a sort
 * the Library doesn't have), without its limit or order — a bookmark is a place to go back to, not a list to play.
 * Kept in data/bookmarks.json (backup.js STATE, pluginstore.js DOCS "bookmarks"); the plugin's copy is
 * lms-plugin/MallardHelper/Bookmarks.pm (lib/plugin-parity.test.js holds the two).
 */
const fs = require("fs");
const path = require("path");
const { makeRules } = require("./liveplaylists");

const MAX = 50;

/**
 * The rules over the Library's vocabulary ([sorts], [playeds]). Pure: [newId] and [now] are injected.
 * @param {string[]} sorts @param {string[]} playeds
 */
function bookmarkRules(sorts, playeds) {
  const sanitizeView = makeRules(sorts, playeds).sanitizeView;
  const str = (/** @type {any} */ v) => String(v == null ? "" : v);

  /** A stored bookmark made sane on READ, or null (unnamed). @param {any} r @param {() => string} newId @param {number} now */
  function sanitize(r, newId, now) {
    if (!r || typeof r !== "object") return null;
    const name = str(r.name).trim().slice(0, 120);
    if (!name) return null;
    return { id: str(r.id) || newId(), name, view: sanitizeView(r.view), at: Number.isFinite(r.at) ? r.at : now };
  }

  /** The document's bookmarks, in the order they were made. @param {any} j @param {() => string} newId @param {number} now */
  function rowsOf(j, newId, now) {
    const rows = Array.isArray(j) ? j : (j && j.bookmarks) || [];
    return rows.map((/** @type {any} */ r) => sanitize(r, newId, now)).filter(Boolean).slice(0, MAX);
  }

  /**
   * Made, or changed in place when [id] names one (a rename keeps its place); saving under a NAME that exists replaces
   * that one. { rows, rec } — rec null when unnamed or the list is full (MAX).
   * @param {any[]} rows @param {{ id?: string, name?: string, view?: any }} input @param {() => string} newId @param {number} now
   */
  function putRows(rows, input, newId, now) {
    const out = rows.slice();
    const id = input && input.id ? str(input.id) : "";
    const at = id ? out.findIndex((r) => r.id === id) : -1;
    const rec = sanitize({ id: id || newId(), name: input && input.name, view: input && input.view, at: at >= 0 ? out[at].at : now }, newId, now);
    if (!rec) return { rows, rec: null };
    if (at >= 0) { out[at] = rec; return { rows: out, rec }; }
    const byName = out.findIndex((r) => r.name.toLowerCase() === rec.name.toLowerCase());
    if (byName >= 0) { rec.id = out[byName].id; rec.at = out[byName].at; out[byName] = rec; return { rows: out, rec }; }
    if (out.length >= MAX) return { rows, rec: null };
    out.push(rec);
    return { rows: out, rec };
  }

  /** The rows without bookmark [id], or null when there is none. @param {any[]} rows @param {any} id */
  function removeRows(rows, id) {
    const kept = rows.filter((r) => r.id !== str(id));
    return kept.length === rows.length ? null : kept;
  }

  return { sanitize, rowsOf, putRows, removeRows };
}

/** The store in data/bookmarks.json. @param {{ dataDir: string, sorts: string[], playeds: string[] }} opts */
function makeBookmarks(opts) {
  const file = path.join(opts.dataDir, "bookmarks.json");
  const rules = bookmarkRules(opts.sorts, opts.playeds);
  const newId = () => "bm_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const load = () => { try { return rules.rowsOf(JSON.parse(fs.readFileSync(file, "utf8")), newId, Date.now()); } catch (e) { return []; } };
  /** @param {any[]} rows */
  const save = (rows) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify(rows, null, 2));
    fs.renameSync(file + ".tmp", file);
  };
  return {
    list: load,
    /** @param {{ id?: string, name?: string, view?: any }} input */
    put(input) { const r = rules.putRows(load(), input, newId, Date.now()); if (r.rec) save(r.rows); return r.rec; },
    /** @param {any} id */
    remove(id) { const kept = rules.removeRows(load(), id); if (!kept) return false; save(kept); return true; },
    MAX,
  };
}

module.exports = Object.assign(makeBookmarks, { bookmarkRules, MAX });
