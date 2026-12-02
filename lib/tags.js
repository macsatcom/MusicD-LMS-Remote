// @ts-check
"use strict";
/*
 * tags.js — Mallard's own TAGS on albums (owner, 2 Dec, bug-list item 83: Roon's — Lyrion has none): any number of
 * named tags on an album, added and taken off from its ⋯ menu or a selection, listed with their counts, and a Tag group
 * in the Library's Focus (so Dynamic Playlists and bookmarks can use them). An album is known by the favourites' key
 * (lib/favourites.js keyFor(title, artist): survives rescans), its title and artist kept beside it. A tag's spelling is
 * the first one used; the same name in other letters is the same tag. Kept in data/tags.json (backup.js STATE,
 * pluginstore.js DOCS "tags"); the plugin's copy is lms-plugin/MallardHelper/Tags.pm (lib/plugin-parity.test.js holds
 * the two).
 */
const fs = require("fs");
const path = require("path");

const NAME_MAX = 40, PER_ALBUM = 20, ROWS_MAX = 5000;

/** A tag's name as kept: its spaces tidied, at most 40 characters; "" when it has none. @param {any} v @returns {string} */
function clean(v) {
  return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
}
const fold = (/** @type {string} */ s) => s.toLowerCase();
const cmp = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** A name list made sane: cleaned, each once (in any letters), at most PER_ALBUM. @param {any} v @returns {string[]} */
function nameList(v) {
  const out = [], seen = new Set();
  for (const x of Array.isArray(v) ? v : []) {
    const n = clean(x);
    if (!n || seen.has(fold(n))) continue;
    seen.add(fold(n)); out.push(n);
    if (out.length >= PER_ALBUM) break;
  }
  return out;
}

/** The document's rows ({ albums: [{ key, title, artist, tags }] }), made sane on READ; rows with no tags dropped. @param {any} j */
function rowsOf(j) {
  const rows = Array.isArray(j) ? j : (j && Array.isArray(j.albums) ? j.albums : []);
  const out = [], seen = new Set();
  for (const r of rows) {
    if (!r || typeof r !== "object" || typeof r.key !== "string" || !r.key || seen.has(r.key)) continue;
    const tags = nameList(r.tags);
    if (!tags.length) continue;
    seen.add(r.key);
    out.push({ key: r.key, title: String(r.title == null ? "" : r.title), artist: String(r.artist == null ? "" : r.artist), tags });
    if (out.length >= ROWS_MAX) break;
  }
  return out;
}

/** The spelling a name already has anywhere in [rows], else its own. @param {any[]} rows @param {string} name */
function spelled(rows, name) {
  for (const r of rows) for (const t of r.tags) if (fold(t) === fold(name)) return t;
  return name;
}

/**
 * Tags [add] put on and [remove] taken off each of [items] ({ key, title, artist }); an album left with none is dropped.
 * @param {any[]} rows @param {{ key: string, title?: string, artist?: string }[]} items @param {any} add @param {any} remove
 */
function setTags(rows, items, add, remove) {
  const out = rows.map((r) => ({ ...r, tags: r.tags.slice() }));
  const adds = nameList(add).map((n) => spelled(rows, n)), offs = new Set(nameList(remove).map(fold));
  for (const it of items || []) {
    if (!it || typeof it.key !== "string" || !it.key) continue;
    let r = out.find((x) => x.key === it.key);
    if (!r) { r = { key: it.key, title: String(it.title || ""), artist: String(it.artist || ""), tags: [] }; out.push(r); }
    r.tags = r.tags.filter((t) => !offs.has(fold(t)));
    for (const n of adds) if (!r.tags.some((t) => fold(t) === fold(n)) && r.tags.length < PER_ALBUM) r.tags.push(n);
  }
  return out.filter((r) => r.tags.length).slice(0, ROWS_MAX);
}

/** Tag [from] renamed [to] on every album (into [to]'s own spelling when that tag exists: two tags become one). @param {any[]} rows @param {any} from @param {any} to */
function renameTag(rows, from, to) {
  const f = clean(from), t = clean(to);
  if (!f || !t) return rows;
  const name = fold(f) === fold(t) ? t : spelled(rows.filter((r) => !r.tags.some((x) => fold(x) === fold(f)) || r.tags.some((x) => fold(x) === fold(t))), t);
  return rows.map((r) => {
    if (!r.tags.some((x) => fold(x) === fold(f))) return r;
    const tags = [];
    for (const x of r.tags) { const n = fold(x) === fold(f) ? name : x; if (!tags.some((y) => fold(y) === fold(n))) tags.push(n); }
    return { ...r, tags };
  });
}

/** Tag [name] taken off every album. @param {any[]} rows @param {any} name */
function removeTag(rows, name) {
  const n = fold(clean(name));
  return rows.map((r) => ({ ...r, tags: r.tags.filter((t) => fold(t) !== n) })).filter((r) => r.tags.length);
}

/** Every tag with how many albums wear it, by name. @param {any[]} rows @returns {{ name: string, count: number }[]} */
function listTags(rows) {
  /** @type {Map<string, { name: string, count: number }>} */ const m = new Map();
  for (const r of rows) for (const t of r.tags) { const e = m.get(fold(t)) || { name: t, count: 0 }; e.count++; m.set(fold(t), e); }
  return [...m.values()].sort((a, b) => cmp(fold(a.name), fold(b.name)) || cmp(a.name, b.name));
}

/** The tags of the album keyed [key]. @param {any[]} rows @param {string|null} key @returns {string[]} */
function tagsOf(rows, key) {
  if (!key) return [];
  const r = rows.find((x) => x.key === key);
  return r ? r.tags.slice() : [];
}

/**
 * The store in data/tags.json; [rev] moves with every change (the Library's kept views are keyed by it). The file is
 * read again when it changes under us (lib/pluginstore.js writes Lyrion's copy into it): checked once per rev()/list().
 * @param {{ dataDir: string }} opts
 */
function makeTags(opts) {
  const file = path.join(opts.dataDir, "tags.json");
  let rows = /** @type {any[]|null} */ (null), rev = 0, stamp = -1;
  /** @type {Map<string, string[]>|null} */ let byKey = null;
  const mtime = () => { try { return fs.statSync(file).mtimeMs; } catch (e) { return 0; } };
  const fresh = () => {
    const m = mtime();
    if (rows && m === stamp) return rows;
    try { rows = rowsOf(JSON.parse(fs.readFileSync(file, "utf8"))); } catch (e) { rows = []; }
    if (stamp !== -1) rev++;
    stamp = m; byKey = null;
    return rows;
  };
  const load = () => rows || fresh();
  /** @param {any[]} next */
  const save = (next) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify({ albums: next }, null, 2));
    fs.renameSync(file + ".tmp", file);
    rows = next; byKey = null; rev++; stamp = mtime();
  };
  return {
    rows: fresh,
    rev: () => { fresh(); return rev; },
    list: () => listTags(fresh()),
    /** @param {string|null} key */
    of(key) {
      if (!byKey) { byKey = new Map(); for (const r of load()) byKey.set(r.key, r.tags); }
      return key ? (byKey.get(key) || []) : [];
    },
    /** @param {{ key: string, title?: string, artist?: string }[]} items @param {any} add @param {any} remove */
    set(items, add, remove) { save(setTags(fresh(), items, add, remove)); },
    /** @param {any} from @param {any} to */
    rename(from, to) { save(renameTag(fresh(), from, to)); },
    /** @param {any} name */
    remove(name) { save(removeTag(fresh(), name)); },
  };
}

module.exports = Object.assign(makeTags, { clean, nameList, rowsOf, setTags, renameTag, removeTag, listTags, tagsOf, NAME_MAX, PER_ALBUM });
