// @ts-check
"use strict";
/*
 * tags.js — Mallard's own TAGS on albums (owner, 2 Dec, bug-list item 83: Roon's — Lyrion has none): any number of
 * named tags on an album, added and taken off from its ⋯ menu or a selection, listed with their counts, and a Tag group
 * in the Library's Focus (so Dynamic Playlists and bookmarks can use them). An album is known by the favourites' key
 * (lib/favourites.js keyFor(title, artist): survives rescans), its title and artist kept beside it. A tag's spelling is
 * the first one used; the same name in other letters is the same tag. ARTISTS AND TRACKS TOO (item 156, Roon's): an
 * artist known by search.artistKey(name), a track by its album's key, its title and which of that title it is on the
 * album (trackKeys); the document is { albums, artists, tracks }, a tag's spelling one across the three.
 * Kept in data/tags.json (backup.js STATE,
 * pluginstore.js DOCS "tags"); the plugin's copy is lms-plugin/MallardHelper/Tags.pm (lib/plugin-parity.test.js holds
 * the two).
 */
const fs = require("fs");
const path = require("path");
const search = require("./search");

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

/** A kind's rows ({ key, ...[fields], tags }), made sane on READ; rows with no tags dropped. @param {any} list @param {string[]} fields */
function kindRows(list, fields) {
  const out = [], seen = new Set();
  for (const r of Array.isArray(list) ? list : []) {
    if (!r || typeof r !== "object" || typeof r.key !== "string" || !r.key || seen.has(r.key)) continue;
    const tags = nameList(r.tags);
    if (!tags.length) continue;
    seen.add(r.key);
    /** @type {any} */ const row = { key: r.key };
    for (const f of fields) row[f] = String(r[f] == null ? "" : r[f]);
    row.tags = tags;
    out.push(row);
    if (out.length >= ROWS_MAX) break;
  }
  return out;
}
/** The document's album rows ({ albums: [{ key, title, artist, tags }] }). @param {any} j */
function rowsOf(j) {
  return kindRows(Array.isArray(j) ? j : (j && Array.isArray(j.albums) ? j.albums : []), ["title", "artist"]);
}
/** The whole document made sane: { albums, artists: [{ key, name, tags }], tracks: [{ key, title, artist, album, albumArtist, tags }] }. @param {any} j */
function docOf(j) {
  const o = j && typeof j === "object" && !Array.isArray(j) ? j : {};
  return { albums: rowsOf(j), artists: kindRows(o.artists, ARTIST_F), tracks: kindRows(o.tracks, TRACK_F) };
}
const ARTIST_F = ["name"], TRACK_F = ["title", "artist", "album", "albumArtist"];

/** The spelling a name already has anywhere in [rows], else its own. @param {any[]} rows @param {string} name */
function spelled(rows, name) {
  for (const r of rows) for (const t of r.tags) if (fold(t) === fold(name)) return t;
  return name;
}

/**
 * Tags [add] put on and [remove] taken off each of [items] (key and the row's [fields]); a row left with none is
 * dropped. A name is spelled as anywhere in [all] already spells it (every kind's rows; [rows] by default).
 * @param {any[]} rows @param {any[]} items @param {any} add @param {any} remove @param {string[]} fields @param {any[]} [all]
 */
function setOn(rows, items, add, remove, fields, all) {
  const out = rows.map((r) => ({ ...r, tags: r.tags.slice() }));
  const adds = nameList(add).map((n) => spelled(all || rows, n)), offs = new Set(nameList(remove).map(fold));
  /** @type {Map<string, any>} */ const at = new Map();   // by key, the first of each: a whole wall of artists at once (item 163)
  for (const r of out) if (!at.has(r.key)) at.set(r.key, r);
  for (const it of items || []) {
    if (!it || typeof it.key !== "string" || !it.key) continue;
    let r = at.get(it.key);
    if (!r) {
      r = { key: it.key };
      for (const f of fields) r[f] = String(it[f] || "");
      r.tags = [];
      out.push(r);
      at.set(it.key, r);
    }
    r.tags = r.tags.filter((/** @type {string} */ t) => !offs.has(fold(t)));
    for (const n of adds) if (!r.tags.some((/** @type {string} */ t) => fold(t) === fold(n)) && r.tags.length < PER_ALBUM) r.tags.push(n);
  }
  return out.filter((r) => r.tags.length).slice(0, ROWS_MAX);
}
const ALBUM = ["title", "artist"], ARTIST = ARTIST_F, TRACK = TRACK_F;
/** Tags set on albums ({ key, title, artist }). @param {any[]} rows @param {any[]} items @param {any} add @param {any} remove @param {any[]} [all] */
const setTags = (rows, items, add, remove, all) => setOn(rows, items, add, remove, ALBUM, all);
/** Tags set on artists ({ key, name }). @param {any[]} rows @param {any[]} items @param {any} add @param {any} remove @param {any[]} [all] */
const setArtists = (rows, items, add, remove, all) => setOn(rows, items, add, remove, ARTIST, all);
/** Tags set on tracks ({ key, title, artist, album, albumArtist }). @param {any[]} rows @param {any[]} items @param {any} add @param {any} remove @param {any[]} [all] */
const setTracks = (rows, items, add, remove, all) => setOn(rows, items, add, remove, TRACK, all);

/** Tag [from] renamed [to] on every row (into [to]'s own spelling when that tag exists in [all]: two tags become one). @param {any[]} rows @param {any} from @param {any} to @param {any[]} [all] */
function renameTag(rows, from, to, all) {
  const f = clean(from), t = clean(to);
  if (!f || !t) return rows;
  const name = fold(f) === fold(t) ? t : spelled((all || rows).filter((r) => !r.tags.some((/** @type {string} */ x) => fold(x) === fold(f)) || r.tags.some((/** @type {string} */ x) => fold(x) === fold(t))), t);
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

/** Every kind's rows in one list (a name's spelling is one across them). @param {{ albums: any[], artists: any[], tracks: any[] }} d */
const allRows = (d) => d.albums.concat(d.artists, d.tracks);
/** Tag [from] renamed [to] everywhere. @param {any} d @param {any} from @param {any} to */
function renameAll(d, from, to) {
  const all = allRows(d);
  return { albums: renameTag(d.albums, from, to, all), artists: renameTag(d.artists, from, to, all), tracks: renameTag(d.tracks, from, to, all) };
}
/** Tag [name] taken off everything. @param {any} d @param {any} name */
function removeAll(d, name) {
  return { albums: removeTag(d.albums, name), artists: removeTag(d.artists, name), tracks: removeTag(d.tracks, name) };
}
/**
 * Every tag with how many albums ([count]), artists and tracks wear it, by name; spelled as first met (albums, then
 * artists, then tracks). @param {any} d @returns {{ name: string, count: number, artists: number, tracks: number }[]}
 */
function listAll(d) {
  /** @type {Map<string, { name: string, count: number, artists: number, tracks: number }>} */ const m = new Map();
  /** @param {any[]} rows @param {"count"|"artists"|"tracks"} what */
  const add = (rows, what) => {
    for (const r of rows) for (const t of r.tags) {
      const e = m.get(fold(t)) || { name: t, count: 0, artists: 0, tracks: 0 };
      e[what]++; m.set(fold(t), e);
    }
  };
  add(d.albums, "count"); add(d.artists, "artists"); add(d.tracks, "tracks");
  return [...m.values()].sort((a, b) => cmp(fold(a.name), fold(b.name)) || cmp(a.name, b.name));
}
/** An artist's key: search's identity fold (P!nk is Pink), else the name's own letters. @param {any} name @returns {string} */
function artistKeyOf(name) {
  const n = String(name == null ? "" : name).replace(/\s+/g, " ").trim();
  return n ? (search.artistKey(n) || n.toLowerCase()) : "";
}
/**
 * Each track's key on the album keyed [albumKey], from its [titles] in the album's order: the album's key, the title
 * (its spaces tidied, in any letters) and, for a title met again, which time it is ("Interlude" twice). Survives a
 * rescan, a renumbering and a merge: nothing but the album and the titles goes in. @param {string|null} albumKey
 * @param {any[]} titles @returns {string[]}
 */
function trackKeys(albumKey, titles) {
  /** @type {Map<string, number>} */ const met = new Map();
  return (titles || []).map((t) => {
    const n = String(t == null ? "" : t).replace(/\s+/g, " ").trim().toLowerCase();
    const k = (met.get(n) || 0) + 1;
    met.set(n, k);
    return albumKey ? albumKey + "\u0001" + n + (k > 1 ? "\u0001" + k : "") : "";
  });
}

/**
 * The store in data/tags.json; [rev] moves with every change (the Library's kept views are keyed by it). The file is
 * read again when it changes under us (lib/pluginstore.js writes Lyrion's copy into it): checked once per rev()/list().
 * @param {{ dataDir: string }} opts
 */
function makeTags(opts) {
  const file = path.join(opts.dataDir, "tags.json");
  let doc = /** @type {{ albums: any[], artists: any[], tracks: any[] }|null} */ (null), rev = 0, stamp = -1;
  /** @type {Map<string, string[]>|null} */ let byKey = null;
  const mtime = () => { try { return fs.statSync(file).mtimeMs; } catch (e) { return 0; } };
  const fresh = () => {
    const m = mtime();
    if (doc && m === stamp) return doc;
    try { doc = docOf(JSON.parse(fs.readFileSync(file, "utf8"))); } catch (e) { doc = docOf(null); }
    if (stamp !== -1) rev++;
    stamp = m; byKey = null;
    return doc;
  };
  const load = () => doc || fresh();
  /** @param {{ albums: any[], artists: any[], tracks: any[] }} next */
  const save = (next) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify(next, null, 2));
    fs.renameSync(file + ".tmp", file);
    doc = next; byKey = null; rev++; stamp = mtime();
  };
  return {
    rows: () => fresh().albums,
    doc: fresh,
    rev: () => { fresh(); return rev; },
    list: () => listAll(fresh()),
    /** An album's tags, by its key. @param {string|null} key */
    of(key) {
      if (!byKey) { byKey = new Map(); for (const r of load().albums) byKey.set(r.key, r.tags); }
      return key ? (byKey.get(key) || []) : [];
    },
    /** Tags set on albums, artists or tracks ([kind]). @param {"albums"|"artists"|"tracks"} kind @param {any[]} items @param {any} add @param {any} remove */
    set(items, add, remove, kind = "albums") {
      const d = fresh(), fn = kind === "artists" ? setArtists : kind === "tracks" ? setTracks : setTags;
      save({ ...d, [kind]: fn(d[kind], items, add, remove, allRows(d)) });
    },
    /** @param {any} from @param {any} to */
    rename(from, to) { save(renameAll(fresh(), from, to)); },
    /** @param {any} name */
    remove(name) { save(removeAll(fresh(), name)); },
  };
}

module.exports = Object.assign(makeTags, { clean, nameList, rowsOf, docOf, setTags, setArtists, setTracks, renameTag, removeTag, listTags, tagsOf,
  renameAll, removeAll, listAll, artistKeyOf, trackKeys, NAME_MAX, PER_ALBUM });
