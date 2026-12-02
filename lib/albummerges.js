"use strict";

/* Album merges — LMS splits a multi-disc release into one album row per disc.
 * This collapses chosen rows into a single album everywhere in the app.
 *
 * WHY THIS IS NOT THE LABEL MERGE. Labels are a derived projection: merging two
 * of them re-points a lookup and nothing else cares. Albums are the PRIMARY
 * index — `offset` is the client's album identity and `id` is what LMS plays —
 * so a merge has to survive at both levels:
 *   * the collapsed row takes ONE offset (the primary part's), and
 *   * it keeps EVERY part's LMS album id, in order, because playback and track
 *     listing are per-album-id and must cover all discs.
 *
 * IDENTITY. Parts are keyed on the ORIGINAL LMS title+artist — never the
 * displayed one — the same durable key album edits and rescued artwork use, so
 * a merge survives a rescan renumbering every id and offset AND survives the
 * owner renaming any part or the merged album itself. Keying on the displayed
 * title was the v1.0.50 bug: the edit layer runs BEFORE this collapse, so a
 * rename changed the very string the key was derived from and the part fell
 * out of its own merge. Rows carry `origTitle`/`origArtist` (set by
 * albumedits.applyToRow) precisely so both stages can agree on one identity.
 * A merge stored before v1.0.51 holds display-derived keys, so `apply` matches
 * a row on EITHER its original or its current key.
 *
 * RENAMING A MERGED ALBUM writes to the merge record (`rename`), never to an
 * album edit. An edit would have to key on some raw row, and renaming that row
 * is exactly what breaks the merge.
 *
 * ORDER IS THE USER'S. There is no disc number on an LMS album row (only on
 * tracks), so nothing here guesses disc order — parts stay in the order they
 * were selected, and that order drives both the track list and playback.
 *
 * Plain JSON under DATA_DIR, following lib/plays.js and lib/favourites.js.
 */

const fs = require("fs");
const path = require("path");

// The pure part (keys, disc markers, mergeRows/renameRow/resolveItems) is lib/mergerows.js: the plugin ports it.
const { norm, stripDiscSuffix, partKey, rowKeys, mergeRows, renameRow, resolveItems } = require("./mergerows");
const { discSets } = require("./discsets");

function factory(opts) {
  const FILE = path.join(opts.dataDir, "album-merges.json");
  const debug = !!opts.debug;
  /** The disc sets the last apply() joined by themselves (lib/discsets.js): listed with the owner's merges. @type {any[]} */
  let auto = [];

  /** The disc sets the owner unmerged (the document's `refused`): never joined again. @returns {string[]} */
  function refused() {
    try { const j = JSON.parse(fs.readFileSync(FILE, "utf8")); return j && Array.isArray(j.refused) ? j.refused.map(String) : []; } catch (e) { return []; }
  }

  function load() {
    try {
      const j = JSON.parse(fs.readFileSync(FILE, "utf8"));
      const rows = Array.isArray(j) ? j : (j && Array.isArray(j.entries) ? j.entries : []);
      // A merge needs an id and at least two parts to mean anything.
      return rows.filter(r => r && r.id && Array.isArray(r.parts) && r.parts.length >= 2);
    } catch (e) {
      return [];
    }
  }

  /** @param {any[]} rows @param {string[]} [refusedNext] */
  function save(rows, refusedNext) {
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      const tmp = FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify({ entries: rows, refused: refusedNext || refused() }, null, 2));
      fs.renameSync(tmp, FILE);
    } catch (e) { if (debug) console.error("[albummerges] save:", e.message); }
  }

  function list() { return [...load(), ...auto].sort((a, b) => (b.at || 0) - (a.at || 0)); }
  function count() { return load().length; }

  /** Create a merge from albums in the order given (mergeRows, below): items[0] is the PRIMARY. */
  function merge(items, opts) {
    const r = mergeRows(load(), items, opts, Date.now(), "m_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
    if (r.ok) save(r.rows);
    return r.ok ? { ok: true, merge: r.merge } : r;
  }

  /** Rename the merged album (renameRow, below). */
  function rename(id, title, artist) {
    const rows = load();
    const a = auto.find((m) => m.id === id);
    if (a) { a.id = "m_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); delete a.auto; a.at = Date.now(); rows.push(a); id = a.id; }   // renamed: the owner's own merge now
    const r = renameRow(rows, id, title, artist);
    if (r.ok) save(rows);
    return r;
  }

  function byId(id) { return load().find(r => r.id === id) || auto.find(r => r.id === id) || null; }

  /** Write back parts that had to be recovered by id or title after a rescan
   *  moved their artist string, so the next rebuild is an exact key match.
   *  Called from apply(); a no-op when nothing moved. */
  function healParts(repairs) {
    if (!Array.isArray(repairs) || !repairs.length) return 0;
    const rows = load();
    let changed = 0;
    for (const r of repairs) {
      const rec = rows.find(x => x.id === r.mergeId);
      if (!rec) continue;
      const p = rec.parts.find(x => x.key === r.oldKey);
      if (!p) continue;
      // Never collapse two parts onto one key — that would lose a disc.
      if (r.key !== p.key && rec.parts.some(x => x !== p && x.key === r.key)) continue;
      p.key = r.key; p.origTitle = r.origTitle; p.origArtist = r.origArtist;
      if (r.id) p.id = r.id;
      changed++;
    }
    if (changed) { save(rows); if (debug) console.error("[albummerges] re-keyed", changed, "part(s) after a rescan"); }
    return changed;
  }

  /** The disc sets an owner's merge [m] makes, so unmerging it doesn't join them again by themselves. @param {any} m @returns {string[]} */
  function setsOf(m) {
    const rows = (m.parts || []).map((/** @type {any} */ p) => ({ title: p.origTitle || p.title, subtitle: p.origArtist || p.artist, id: p.id }));
    return discSets(rows, new Set(), []).map((s) => s.id.slice(5));
  }

  function unmerge(id) {
    if (String(id).startsWith("auto:")) {   // a disc set joined by itself: refused for good (lib/discsets.js)
      if (!auto.some((m) => m.id === id)) return { ok: false, error: "Unknown merge" };
      save(load(), [...new Set([...refused(), String(id).slice(5)])]);
      return { ok: true };
    }
    const rows = load();
    const next = rows.filter(r => r.id !== id);
    if (next.length === rows.length) return { ok: false, error: "Unknown merge" };
    save(next, [...new Set([...refused(), ...setsOf(rows.find(r => r.id === id))])]);
    return { ok: true };
  }


  /** Collapse raw LMS album rows.
   *
   *  Returns a NEW array in which every merged group is one row, positioned
   *  where its primary part was, carrying:
   *    mergeId   — so the UI can offer "unmerge"
   *    partIds   — every LMS album id, in the merge's order; playback and the
   *                track list walk these, since LMS only understands one
   *                album_id at a time
   *    partCount — for display ("3 discs")
   *  Rows in no merge pass through untouched.
   *
   *  A merge whose parts aren't all present (a disc removed from the library)
   *  still collapses whatever IS present — a half-present set should read as
   *  one album, not silently split back apart. */
  function apply(rows) {
    const merges = load();
    auto = discSets(rows, new Set(merges.flatMap((m) => m.parts.map((/** @type {any} */ p) => p.key))), refused());
    merges.push(...auto);
    if (!merges.length) return rows;

    const keyToMerge = new Map();
    const keyToPart  = new Map();
    for (const m of merges) for (const p of m.parts) { keyToMerge.set(p.key, m); keyToPart.set(p.key, p); }
    // Original key first: it is the durable one. Falling back to the current
    // key keeps merges written before v1.0.51 (which stored display-derived
    // keys) matching, and costs nothing when the two are the same string.
    const matchOf = (row) => {
      const { cur, orig } = rowKeys(row);
      if (orig && keyToMerge.has(orig)) return { key: orig, merge: keyToMerge.get(orig) };
      if (cur  && keyToMerge.has(cur))  return { key: cur,  merge: keyToMerge.get(cur)  };
      return null;
    };

    // ---- rescan repair ----------------------------------------------------
    // The part key is title+artist, and the ARTIST half is scan-derived: LMS
    // re-runs various-artist detection and re-reads ALBUMARTIST/ARTIST on every
    // rescan, so a disc can come back as "Various Artists" (or lose its artist
    // and fall back to albumartist) without a single byte of the title moving.
    // The key then matches nothing and the set silently splits — the reported
    // bug. Two cheaper handles are tried before giving up, and anything
    // recovered is written back so the next scan is an exact match again.
    const byId = new Map();
    for (const row of rows) if (row.id != null) byId.set(String(row.id), row);
    const titleIndex = new Map();     // normalised title -> rows
    for (const row of rows) {
      for (const t of new Set([norm(row.title), norm(row.origTitle || row.title)])) {
        if (!t) continue;
        const l = titleIndex.get(t);
        if (l) l.push(row); else titleIndex.set(t, [row]);
      }
    }

    // Bucket the rows that belong to a merge, keeping the merge's own part
    // order rather than the library's. A key holds an ARRAY: if the library
    // genuinely has two rows under one name they are BOTH absorbed, in library
    // order. Keeping only the first used to drop the second from the output
    // entirely — an album vanishing from the library, tracks and all.
    const buckets = new Map();   // mergeId -> { merge, byKey: Map<key, row[]> }
    const rowMatch = new Map();  // row -> match
    const claim = (row, hit) => {
      rowMatch.set(row, hit);
      let b = buckets.get(hit.merge.id);
      if (!b) { b = { merge: hit.merge, byKey: new Map() }; buckets.set(hit.merge.id, b); }
      const list = b.byKey.get(hit.key);
      if (list) list.push(row); else b.byKey.set(hit.key, [row]);
    };
    for (const row of rows) {
      const hit = matchOf(row);
      if (hit) claim(row, hit);
    }

    // Second pass: parts that matched nothing. Try the stored LMS id, then an
    // unambiguous title match. Both are deliberately conservative — a wrong
    // absorb hides an album, which is worse than leaving a set split.
    const repairs = [];
    for (const m of merges) {
      const b = buckets.get(m.id);
      const missing = m.parts.filter(p => !(b && b.byKey.has(p.key)));
      if (!missing.length) continue;
      // A repair may only ever move the ARTIST half of a key. The TITLE is the
      // durable half — it comes from the file's ALBUM tag, not from anything
      // LMS re-derives — so a candidate whose title differs is a different
      // record and must never be absorbed. Without this, a full rescan (which
      // renumbers ids AND re-detects artists, i.e. exactly when repair runs)
      // could hand a part the album that happens to hold its OLD id now, and
      // that album would vanish from the library into someone else's merge.
      const titleOf = (o) => norm((o && (o.origTitle || o.title)) || "");
      const sameTitle = (row, part) => titleOf(row) === titleOf(part);
      // Did any part of this merge match exactly? If so the set is live and we
      // are repairing a part that moved, which is a much safer position than
      // repairing a merge where nothing matched at all.
      const anyStrong = m.parts.some(p => b && b.byKey.has(p.key));
      // Resolve every missing part to at most one candidate BEFORE committing
      // to anything, because whether an artist change is believable depends on
      // how much of the set moved with it.
      const cand = new Map();
      for (const p of missing) {
        let row = p.id != null ? byId.get(String(p.id)) : null;
        if (row && (rowMatch.has(row) || !sameTitle(row, p))) row = null;
        if (!row) {
          // Title match, and ONLY when exactly one album in the whole library
          // carries that title. Two albums sharing a title (a "Greatest Hits"
          // by different artists) is precisely when this must not guess.
          const hits = (titleIndex.get(titleOf(p)) || []).filter(r => !rowMatch.has(r));
          if (hits.length === 1) row = hits[0];
        }
        if (row) cand.set(p, row);
      }
      // Nothing in this merge matched exactly, so the only evidence that these
      // candidates really are the set is that ALL of them line up. A partial
      // hit means an unrelated album merely shares a title with one disc.
      const wholeSet = cand.size === m.parts.length;
      for (const p of missing) {
        const row = cand.get(p);
        if (!row) continue;
        const artistMoved = norm(row.origArtist || row.subtitle) !== norm(p.origArtist || p.artist);
        // A matching artist is unambiguous on its own. A moved artist needs
        // corroboration: either the rest of the set still matches exactly, or
        // the entire set moved together (a rescan flipping it to VA).
        if (artistMoved && !anyStrong && !wholeSet) continue;
        claim(row, { key: p.key, merge: m });
        // Re-key the part to what the library says now, so this repair happens
        // once rather than on every rebuild.
        const nk = partKey(row.origTitle || row.title, row.origArtist || row.subtitle);
        repairs.push({ mergeId: m.id, oldKey: p.key, key: nk || p.key,
                       origTitle: row.origTitle || row.title,
                       origArtist: row.origArtist || row.subtitle,
                       id: row.id != null ? String(row.id) : null });
      }
    }
    if (repairs.length) healParts(repairs);

    if (!buckets.size) return rows;

    // The primary is the first part that's actually present.
    const primaryRow = new Map();     // mergeId -> row
    for (const [id, b] of buckets) {
      for (const p of b.merge.parts) {
        const list = b.byKey.get(p.key);
        if (list && list.length) { primaryRow.set(id, list[0]); break; }
      }
    }

    const out = [];
    for (const row of rows) {
      const hit = rowMatch.get(row);
      if (!hit) { out.push(row); continue; }
      const m = hit.merge;
      const b = buckets.get(m.id);
      if (!b || primaryRow.get(m.id) !== row) continue;   // a non-primary part: absorbed
      const ordered = [];
      for (const p of m.parts) for (const r of (b.byKey.get(p.key) || [])) ordered.push(r);
      out.push({
        ...row,
        title:  m.title || row.title,
        subtitle: m.artist || row.subtitle,
        // The primary part's LMS identity, NOT the merged title — artwork and
        // year edits key on this, and search.indexRecord would otherwise
        // default origTitle to the synthesised merged name, which matches no
        // real album row.
        origTitle:  row.origTitle  || row.title,
        origArtist: row.origArtist || row.subtitle,
        mergeId: m.id,
        partIds: ordered.map(r => String(r.id)),
        partCount: ordered.length,
      });
    }
    return out;
  }

  return { merge, unmerge, rename, byId, healParts, list, count, apply, partKey, stripDiscSuffix, _load: load };
}

module.exports = factory;
module.exports.partKey = partKey;
module.exports.rowKeys = rowKeys;
module.exports.norm = norm;
module.exports.stripDiscSuffix = stripDiscSuffix;
module.exports.mergeRows = mergeRows;
module.exports.renameRow = renameRow;
module.exports.resolveItems = resolveItems;
