// @ts-check
"use strict";
/*
 * albumversions.js — ONE TILE PER ALBUM, as Mandarin's Versions (owner, bug-list item 64): the copies of one album in
 * the library — your files, the Qobuz/TIDAL copies Lyrion's Online Music Library imported, another edition
 * (remastered, deluxe…) — are one album everywhere the library is LISTED, shown by its MAIN version; the others are
 * on that album's page under Versions. Nothing is merged or hidden for good: every record keeps its offset (it opens,
 * plays, edits as before), only the lists (`index.shown`) leave the non-main copies out.
 *
 * MANDARIN'S RULES (server/Mandarin.Server/Library.Versions.cs): the same act and the same title with its edition
 * words off (lib/discography.js baseOf: lib/album-version.js's words, a bracketed year, a service's marks), and then
 * two join only when they are the same year, or either carries an edition word, or they come from different sources a
 * year apart at most — so the same title in another year with no edition word is ANOTHER album (Peter Gabriel's four).
 * A compilation groups only with its copies: the same title (not a generic one) and the same year (item 112, owner: two
 * copies of Avril Lavigne's "12\" Masters" were two tiles; Queen's two 1981 "Greatest Hits" stay two). THE MAIN: the one the owner chose ("Make this the main version"), else the best copy
 * — lossless, then the highest sample rate, then bit depth — then your own files over a service's, then the newest
 * year, the latest added, the lowest offset. (Mandarin puts its default service first; there is no such setting here.)
 * THE RELEASE GROUP FIRST (item 121, as Mandarin): where MusicBrainz names both copies' release group (lib/releasedates.js
 * `mbGroup`, from Lyrion's release id), one group is one album whatever its year, title words or kind, and two groups are
 * two albums whatever else says they are one; the rules above decide only where a group isn't known.
 * The choice is kept in data/album-versions.json keyed by the group (artist + bare title) → the chosen copy (its extid,
 * else its original title, artist and year), so it survives rescans as album edits do.
 */
const fs = require("fs");
const path = require("path");

const LOSSY = /^(mp3|aac|ogg|vorbis|opus|wma|m4a|mp4|mpc)$/i;
const { GENERIC } = require("./album-version");
/** favourites' fold that keeps a title's own letters and symbols (it is added to that module's exports after the fact) */
const symFold = /** @type {(s: string) => string} */ (/** @type {any} */ (require("./favourites")).symFold);

/**
 * @param {{ dataDir: string, artistKey: (s: string) => string, normalize: (s: string) => string,
 *   baseOf: (t: string) => { base: string, edition: string }, log: any }} deps
 */
function makeAlbumVersions(deps) {
  const FILE = path.join(deps.dataDir, "album-versions.json");
  /** @type {Record<string, string>|null} group key → chosen copy's key */ let mains = null;
  const load = () => {
    if (mains) return mains;
    try { mains = JSON.parse(fs.readFileSync(FILE, "utf8")).mains || {}; } catch { mains = {}; }
    return /** @type {Record<string, string>} */ (mains);
  };
  const save = () => {
    try { fs.mkdirSync(deps.dataDir, { recursive: true }); fs.writeFileSync(FILE + ".tmp", JSON.stringify({ mains: load() }, null, 1)); fs.renameSync(FILE + ".tmp", FILE); }
    catch (e) { deps.log.warn("album versions: couldn't save:", /** @type {Error} */ (e).message); }
  };

  const titleOf = (/** @type {any} */ r) => String(r.origTitle || r.title || "");
  const artistOf = (/** @type {any} */ r) => String(r.origArtist || r.subtitle || "");
  /**
   * A title with its edition words off, folded; one with no letter or digit a-z/0-9 ("懐かしい名曲", Sigur Rós's "( )")
   * keeps its own (favourites' symFold), or it would group with nothing (item 112). @param {any} r
   */
  const titleKey = (r) => { const b = deps.baseOf(titleOf(r)).base; return deps.normalize(b) || symFold(b); };
  /** The group an album belongs to: its act and its title with the edition words off. @param {any} r */
  const groupKey = (r) => deps.artistKey(artistOf(r)) + "|" + titleKey(r);
  /** One copy, durably: an import by its service id, else your files' copy by its original names and year. @param {any} r */
  const copyKey = (r) => r.extid ? String(r.extid) : "local|" + deps.normalize(titleOf(r)) + "||" + deps.normalize(artistOf(r)) + "|" + (Number(r.origYear || r.year) || "");
  const edition = (/** @type {any} */ r) => !!deps.baseOf(titleOf(r)).edition;
  /** Its MusicBrainz release group, where known (lib/releasedates.js). @param {any} r @returns {string} */
  const groupOf = (r) => (r.mbGroup ? String(r.mbGroup) : "");
  const compilation = (/** @type {any} */ r) => Array.isArray(r.kinds) && r.kinds.includes("compilation");
  /**
   * A title one artist can give several records: their own name (Peter Gabriel's four "Peter Gabriel"s) or a generic one.
   * @param {any} r
   */
  const ambiguous = (r) => { const t = titleKey(r); return GENERIC.has(t) || deps.artistKey(t) === deps.artistKey(artistOf(r)); };
  /**
   * Mandarin's pair rule, widened (owner, 2 Dec: "Tyr" 1990 and the 2024 box's "TYR" are one album): the same year, an
   * edition word, a service's copy a year apart — or any year, unless the title is ambiguous. @param {any} a @param {any} b
   */
  const joins = (a, b) => {
    const ga = groupOf(a), gb = groupOf(b);
    if (ga && gb) return ga === gb;   // MusicBrainz says (Mandarin): one release group, one album; two, two
    const ya = Number(a.year) || 0, yb = Number(b.year) || 0;
    if (compilation(a) || compilation(b)) return (ya === yb || !ya || !yb) && !GENERIC.has(titleKey(a));   // a compilation's copies only
    return ya === yb || edition(a) || edition(b) || ((a.source || "") !== (b.source || "") && !!ya && !!yb && Math.abs(ya - yb) <= 1) || !ambiguous(a);
  };
  /** How good a copy is, best first. @param {any} a @param {any} b */
  const better = (a, b) => {
    const lossless = (/** @type {any} */ r) => (r.fmtType ? !LOSSY.test(String(r.fmtType)) : r.quality ? !/kbps|mp3|aac|ogg|opus/i.test(String(r.quality)) : false);
    return Number(lossless(b)) - Number(lossless(a)) || (Number(b.fmtRate) || 0) - (Number(a.fmtRate) || 0) || (Number(b.fmtBits) || 0) - (Number(a.fmtBits) || 0)
      || Number(!b.source) - Number(!a.source) || (Number(b.year) || 0) - (Number(a.year) || 0) || (Number(b.addedAt) || 0) - (Number(a.addedAt) || 0) || a.offset - b.offset;
  };

  /**
   * Group [index.records]: each copy's `versionOf` (its main's offset, on the others), the main's `versionCount`, and
   * `index.shown` (the records the lists show). Run after the index is built and again when the formats land.
   * @param {{ records: any[], shown?: any[] }} index
   */
  function apply(index) {
    const chosen = load();
    /** @type {Map<string, any[]>} */ const byKey = new Map();
    for (const r of index.records) {
      delete r.versionOf; delete r.versionCount;
      if (!artistOf(r).trim()) continue;
      const k = groupKey(r);
      if (!k.split("|")[1]) continue;
      const list = byKey.get(k) || []; list.push(r); byKey.set(k, list);
    }
    for (const [k, list] of byKey) {
      if (list.length < 2) continue;
      // union by Mandarin's pair rule: the plain copies first; an edition then joins the one album its title can mean —
      // with several (Peter Gabriel's four) it can't say which, and stays its own (an edition word must not chain them)
      const parent = list.map((_, i) => i);
      const find = (/** @type {number} */ i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
      // a compilation's edition is matched as a plain copy is (the pair rule), never joined to the one album unasked
      const plain = list.map((r, i) => (edition(r) && !compilation(r) ? -1 : i)).filter((i) => i >= 0), eds = list.map((r, i) => (edition(r) && !compilation(r) ? i : -1)).filter((i) => i >= 0);
      list.forEach((a, i) => list.forEach((b, j) => { if (i < j && groupOf(a) && groupOf(a) === groupOf(b)) parent[find(i)] = find(j); }));   // one release group
      for (const i of plain) for (const j of plain) if (i < j && joins(list[i], list[j])) parent[find(i)] = find(j);
      const albums = new Set(plain.map(find));
      /** Whether [i] and the album [to] is in name different release groups. @param {number} i @param {number} to */
      const clash = (i, to) => !!groupOf(list[i]) && list.some((r, j) => find(j) === find(to) && !!groupOf(r) && groupOf(r) !== groupOf(list[i]));
      if (albums.size <= 1) for (const i of eds) { const to = plain.length ? plain[0] : eds[0]; if (!clash(i, to)) parent[find(i)] = find(to); }
      /** @type {Map<number, any[]>} */ const sets = new Map();
      list.forEach((r, i) => { const s = sets.get(find(i)) || []; s.push(r); sets.set(find(i), s); });
      for (const set of sets.values()) {
        if (set.length < 2) continue;
        const main = set.find((r) => chosen[k] === copyKey(r)) || [...set].sort(better)[0];
        for (const r of set) if (r !== main) r.versionOf = main.offset;
        main.versionCount = set.length;
      }
    }
    index.shown = index.records.filter((r) => r.versionOf === undefined);
    return index;
  }

  /** The copies grouped with [rec] (itself included), the main first; [rec] alone when it has none. @param {{ records: any[], byOffset: Map<number, any> }} index @param {any} rec */
  function copies(index, rec) {
    const main = rec.versionOf !== undefined ? index.byOffset.get(rec.versionOf) : rec;
    if (!main || !main.versionCount) return [rec];
    return [main, ...index.records.filter((r) => r.versionOf === main.offset)];
  }

  /** Make [rec] its album's main version (it stays so across rescans). @param {any} rec */
  function choose(rec) { load()[groupKey(rec)] = copyKey(rec); save(); }

  return { apply, copies, choose, groupKey, copyKey, file: () => FILE };
}

/**
 * POST /api/album/main { offset } — make that copy its album's main version: the lists show it from now on.
 * @param {any} app @param {ReturnType<typeof makeAlbumVersions>} av
 * @param {{ connected: (res: any) => boolean, index: () => any, changed: () => void }} deps changed: the lists' caches dropped
 */
function mountAlbumVersions(app, av, deps) {
  app.post("/api/album/main", (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.connected(res)) return;
    const index = deps.index(), rec = index.byOffset.get(Number((req.body || {}).offset));
    if (!rec) return res.status(404).json({ error: "That album isn't in the library any more" });
    if (av.copies(index, rec).length < 2) return res.status(409).json({ error: "That album has no other versions" });
    av.choose(rec);
    av.apply(index);
    deps.changed();
    res.json({ ok: true, main: rec.offset });
  });
}

module.exports = { makeAlbumVersions, mountAlbumVersions };
