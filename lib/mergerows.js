// @ts-check
"use strict";
/*
 * mergerows.js — what an album merge DECIDES, apart from keeping it (moved out of lib/albummerges.js for the plugin's port,
 * bug-list item 70): each part's key (its ORIGINAL Lyrion name, folded), a disc marker taken off a title, a merge made /
 * renamed over the stored rows, the owner's picks resolved to parts. lms-plugin/MallardHelper/Layers.pm (keys, disc
 * markers) and Writes.pm (the rest) are the plugin's copies, held to this one by lib/plugin-parity.test.js.
 */

const MAX_MERGES = 2000;

function norm(s) {
  return String(s || "").toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Strip a trailing disc marker so merging "Foo (Disc 1)" with "Foo (Disc 2)"
// yields "Foo" rather than borrowing either disc's literal title. Handles the
// common shapes: bracketed or bare, "Disc"/"Disk"/"CD"/"Volume"/"Vol", with or
// without a separating dash. Nothing else in the app parses these, so this is
// the one place that knowledge lives.
//
// Deliberately conservative: it only strips when a NUMBER follows the word, so
// a real title like "Fear of a Blank Planet" or the album "Disintegration" is
// never truncated. A title that is ONLY a disc marker keeps its own name.
const DISC_SUFFIX_RE =
  /[\s\-–—]*[([{]?\s*(?:disc|disk|cd|volume|vol\.?)\s*\.?\s*\d+\s*[)\]}]?\s*$/i;
function stripDiscSuffix(title) {
  const t = String(title || "").trim();
  // Tidy the separator the marker left behind too ("Foo, Vol. 2" -> "Foo").
  const out = t.replace(DISC_SUFFIX_RE, "").replace(/[\s,;:\-–—]+$/, "").trim();
  return out || t;
}

function partKey(title, artist) {
  const t = norm(title);
  if (!t) return null;
  return t + "|" + norm(artist);
}

// The two keys a raw library row can be matched by: the durable one (its
// pre-edit LMS name) and the one it currently displays under. `origTitle` is
// only set when an edit renamed the row, so for an untouched album the two are
// identical — which is why merges written before v1.0.51 keep working.
function rowKeys(row) {
  const cur  = partKey(row.title, row.subtitle);
  const orig = partKey(row.origTitle || row.title, row.origArtist || row.subtitle);
  return { cur, orig };
}

/** Create a merge from albums in the order given, over the stored [rows] (pure: the plugin ports it). items[0] is the
 *  PRIMARY — it supplies the merged album's title (disc marker off), artist, year and cover. `opts.title`/`.artist`
 *  override the derived name, which is how growing an existing merge keeps the name the owner gave it. Each part keys on
 *  its ORIGINAL LMS name; a part can belong to one merge only, so it leaves any earlier one, and a merge left with fewer
 *  than two parts is dropped. Returns { ok, merge, rows } or { ok: false, error }. */
function mergeRows(rows, items, opts, now, id) {
  opts = opts || {};
  if (!Array.isArray(items) || items.length < 2) return { ok: false, error: "Pick at least two albums to merge" };
  const parts = [];
  const seen = new Set();
  for (const it of items) {
    if (!it) continue;
    const disp   = String(it.title || "").trim();
    const dispA  = String(it.artist || it.subtitle || "").trim();
    const origT  = String(it.origTitle  || disp).trim();
    const origA  = String(it.origArtist || dispA).trim();
    const key = partKey(origT, origA);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    // the LMS album id, a SECOND handle: it survives a "new and changed" scan, which recovers a part whose artist moved
    parts.push({ key, title: disp, artist: dispA, origTitle: origT, origArtist: origA, id: it.id != null ? String(it.id) : null });
  }
  if (parts.length < 2) return { ok: false, error: "Those albums look like the same record" };
  const keys = new Set(parts.map(p => p.key));
  const kept = [];
  for (const r of rows) {
    const remaining = r.parts.filter(p => !keys.has(p.key));
    if (remaining.length === r.parts.length) { kept.push(r); continue; }
    if (remaining.length >= 2) kept.push({ ...r, parts: remaining });
  }
  const rec = {
    id, parts,
    title: (opts.title && String(opts.title).trim()) || stripDiscSuffix(parts[0].title),
    artist: (opts.artist && String(opts.artist).trim()) || parts[0].artist,
    at: now,
  };
  kept.push(rec);
  while (kept.length > MAX_MERGES) kept.shift();
  return { ok: true, merge: rec, rows: kept };
}

/** Rename merge [id] in [rows] (in place): its title/artist live on the merge, never in an album edit. null/"" falls
 *  back to the primary part's. */
function renameRow(rows, id, title, artist) {
  const rec = rows.find(r => r.id === id);
  if (!rec) return { ok: false, error: "Unknown merge" };
  const t = title == null ? null : String(title).trim();
  const a = artist == null ? null : String(artist).trim();
  rec.title  = t || stripDiscSuffix(rec.parts[0].title);
  rec.artist = a || rec.parts[0].artist;
  return { ok: true, merge: rec };
}

/** The albums the owner picked ([items]: { offset } or { title, subtitle }) as merge parts, through the [index]: a
 *  picked album that is itself a merge brings every part AND its name (whichever selected item it is); a stale offset
 *  falls back to what was sent. [rows]: the stored merges. */
function resolveItems(index, rows, items) {
  const out = [];
  let title = null, artist = null;
  for (const it of items || []) {
    const rec = it && Number.isFinite(it.offset) ? index.byOffset.get(it.offset) : null;
    if (rec && rec.mergeId) {
      const m = rows.find(r => r.id === rec.mergeId);
      if (m && Array.isArray(m.parts) && m.parts.length) {
        if (title == null) { title = m.title || null; artist = m.artist || null; }
        for (const p of m.parts) out.push({ title: p.title, artist: p.artist, id: p.id || null, origTitle: p.origTitle || p.title, origArtist: p.origArtist || p.artist });
        continue;
      }
    }
    if (rec) {
      out.push({ title: rec.title, artist: rec.subtitle, id: (rec.partIds && rec.partIds[0]) || rec.id || null,
        origTitle: rec.origTitle || rec.title, origArtist: rec.origArtist || rec.subtitle });
      continue;
    }
    if (it && it.title) out.push({ title: it.title, artist: it.subtitle || it.artist || "" });
  }
  return { items: out, title, artist };
}

module.exports = { MAX_MERGES, norm, stripDiscSuffix, partKey, rowKeys, mergeRows, renameRow, resolveItems };
