"use strict";

/* Favourites — THIS APP'S OWN collection, stored in its own database.
 *
 * Deliberately separate from the Qobuz heart. That one calls the Qobuz plugin
 * and shows up in the Qobuz app; this one never leaves the remote, and can hold
 * albums from anywhere: local files, Qobuz, Tidal, or a service added later.
 *
 * IDENTITY. The obvious key — the LMS album id, or the library `offset` — is
 * wrong here for two reasons:
 *   * ids/offsets move on a library rescan, so favourites would silently point
 *     at the wrong album (album-edits and rescued artwork hit this first and
 *     solved it the same way);
 *   * a Qobuz catalogue album that isn't in the library has neither.
 * So the key is normalised TITLE + ARTIST, exactly like lib/albumedits.js. The
 * service id (qobuz_id / extid) is stored alongside when known — useful for
 * playback and for matching, but never the identity.
 *
 * Plain JSON under DATA_DIR, following lib/plays.js and lib/homepicks.js.
 */

const fs = require("fs");
const path = require("path");

// Generous, but bounded — this is an array in memory and a file on disk, and a
// runaway writer shouldn't grow it forever.
const MAX_ENTRIES = 5000;

// Same folding as the search index's normalize(): case, accents and
// punctuation all collapse, so "Björk" == "Bjork" and "Vol. 1" == "Vol 1".
function norm(s) {
  return String(s || "").toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* A fold that KEEPS punctuation and symbols, for titles that have nothing else.
 *
 * `norm()` strips everything outside [a-z0-9], which is right for matching
 * words — but a title made ENTIRELY of symbols folds to the empty string.
 * Real albums do this: Caravan Palace's "<|°_°|>", Ed Sheeran's "+", anything
 * by "!!!". keyFor() returned null for them, and null meant the album could
 * never be favourited at all: has() answered false so the heart painted hollow
 * forever, and toggle() bailed with `return false`, which the client read as
 * the NEW state and reported as "Removed from Favourites" — a failure wearing
 * the wording of the opposite success.
 */
function symFold(s) {
  return String(s || "").toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* NB the fallback is on the TITLE ONLY, deliberately. The title is what gated
 * null, so applying it there can only rescue albums that previously had no key
 * and therefore no stored row — nothing existing can be orphaned. Doing the
 * same on the artist WOULD move the key of an already-stored favourite by a
 * symbol-named artist (a favourite of anything by "!!!" is filed under
 * "title|" today), stranding it. Residual, and accepted: two symbol-titled
 * albums by two symbol-named artists collide. That is strictly better than
 * neither being favouritable.
 */
function keyFor(title, artist) {
  const t = norm(title) || symFold(title), a = norm(artist);
  if (!t) return null;             // an album with no title can't be identified
  return t + "|" + a;
}

/* The rows as stored (favourites.json: { entries } or, older, a bare list), each with a key. */
function rowsOf(j) {
  const rows = Array.isArray(j) ? j : (j && Array.isArray(j.entries) ? j.entries : []);
  return rows.filter(r => r && r.key);
}

/* The Favourites screen (GET /api/favourites): newest first, each with its CURRENT offset in the library by title+artist
 * (null: not in the library right now) and the live record's art when it has some (a cover rescued since favouriting).
 * [records] null when the library can't be read. */
function listOut(rows, records) {
  let byKey = null;
  if (records) {
    byKey = new Map();
    for (const rec of records) {
      const k = keyFor(rec.title, rec.subtitle);
      if (k && !byKey.has(k)) byKey.set(k, rec);
    }
  }
  const sorted = rows.slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  return {
    total: sorted.length,
    albums: sorted.map(r => {
      const live = byKey && byKey.get(r.key);
      return { key: r.key, title: r.title, subtitle: r.artist || "", image_key: (live && live.image_key) || r.image_key || null,
        source: r.source || (live && live.source) || null, qobuz_id: r.qobuz_id || null, offset: live ? live.offset : null, at: r.at };
    }),
  };
}

const str = (/** @type {any} */ v) => String(v || "").trim();

/* An album ADDED over the stored [rows] (or refreshed in place, keeping when it was first favourited): pure, the plugin
 * ports it. { rows, rec } — rec null for an album with no title. The cap trims the OLDEST. */
function addRow(rows, album, now) {
  const title = str(album && album.title);
  const artist = str(album && (album.artist || album.subtitle));
  const k = keyFor(title, artist);
  if (!k) return { rows, rec: null };
  const out = rows.slice();
  const at = out.findIndex(r => r.key === k);
  const rec = {
    key: k, title, artist,
    source: (album && album.source) || null,          // "qobuz" | "tidal" | "spotify" | "yousee" | "telmore" | null (local)
    image_key: (album && album.image_key) || null,
    qobuz_id: (album && album.qobuz_id) || null,
    extid: (album && album.extid) || null,
    // the URL it was filed under in Lyrion's OWN Favorites when the mirror took it: Lyrion matches by exact url
    lms_url: (album && album.lms_url) || null,
    at: at === -1 ? now : (out[at].at || now),
  };
  if (at === -1) {
    out.push(rec);
    while (out.length > MAX_ENTRIES) {
      let oldest = 0;
      for (let i = 1; i < out.length; i++) if ((out[i].at || 0) < (out[oldest].at || 0)) oldest = i;
      out.splice(oldest, 1);
    }
  } else out[at] = rec;
  return { rows: out, rec };
}

/* [title, artist] taken out of [rows]: { rows, had }. */
function removeRow(rows, title, artist) {
  const k = keyFor(title, artist);
  if (!k) return { rows, had: false };
  const out = rows.filter(r => r.key !== k);
  return { rows: out, had: out.length !== rows.length };
}

/* One album's state flipped ([want] forces a direction): { rows, on } — on the RESULTING state. */
function toggleRows(rows, album, want, now) {
  const title = str(album && album.title);
  const artist = str(album && (album.artist || album.subtitle));
  const k = keyFor(title, artist);
  if (!k) return { rows, on: false };
  const on = rows.some(r => r.key === k);
  const target = (want === undefined || want === null) ? !on : !!want;
  if (target === on) return { rows, on };
  return { rows: target ? addRow(rows, album, now).rows : removeRow(rows, title, artist).rows, on: target };
}

/* The address [album] is filed under in Lyrion's OWN Favorites: the library record's (by OFFSET when sent — the name
 * fold answers nothing for a symbol-only title — else by name), from its ORIGINAL Lyrion name; else, for a catalogue
 * album, its extid. null: nothing to point at yet. [find]: lib/browse.js findRecordByName over the same index. */
function lmsUrlFor(index, album, find, favouriteUrl) {
  let rec = null;
  // no offset is NONE: Number(null) and Number("") are 0, which filed a catalogue album under the library's first album
  const raw = album ? album.offset : undefined;
  const off = raw == null || raw === "" || typeof raw === "boolean" ? NaN : Number(raw);
  if (Number.isFinite(off)) rec = index.byOffset.get(off) || null;
  if (!rec && album && album.title) rec = find(album.title, album.artist);
  if (rec) return favouriteUrl({ favUrl: rec.favUrl, extid: rec.extid, title: rec.origTitle || rec.title, artist: rec.origArtist || rec.subtitle });
  return (album && album.extid) || (album && album.qobuz_id ? "qobuz:album:" + album.qobuz_id : null) || null;
}

function factory(opts) {
  const FILE = path.join(opts.dataDir, "favourites.json");

  function load() {
    try {
      return rowsOf(JSON.parse(fs.readFileSync(FILE, "utf8")));
    } catch (e) {
      return [];   // absent/corrupt → empty, never throws
    }
  }

  function save(rows) {
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      const tmp = FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify({ entries: rows }, null, 2));
      fs.renameSync(tmp, FILE);
    } catch (e) {
      // Best-effort; a failed write loses this one change, nothing else.
    }
  }

  function list() {
    // Newest first — a favourites screen should lead with what was just added.
    return load().sort((a, b) => (b.at || 0) - (a.at || 0));
  }

  function keys() { return new Set(load().map(r => r.key)); }

  function has(title, artist) {
    const k = keyFor(title, artist);
    if (!k) return false;
    return load().some(r => r.key === k);
  }

  /** Add (or refresh) one album. Returns the stored record, or null if it has
   *  no usable title. Re-adding an existing favourite refreshes its metadata
   *  (art, ids) without duplicating it or changing when it was added. */
  function add(album) { const r = addRow(load(), album, Date.now()); if (r.rec) save(r.rows); return r.rec; }

  function remove(title, artist) { const r = removeRow(load(), title, artist); if (r.had) save(r.rows); return r.had; }

  /** Flip one album's state. `want` forces a direction; omit it to toggle. Returns the resulting boolean. */
  function toggle(album, want) {
    const rows = load();
    const r = toggleRows(rows, album, want, Date.now());
    if (r.rows !== rows) save(r.rows);
    return r.on;
  }

  function count() { return load().length; }
  function clear() { save([]); }

  return { list, keys, has, add, remove, toggle, count, clear, keyFor };
}

module.exports = factory;
module.exports.keyFor = keyFor;
module.exports.norm = norm;
module.exports.symFold = symFold;
module.exports.rowsOf = rowsOf;
module.exports.listOut = listOut;
module.exports.addRow = addRow;
module.exports.removeRow = removeRow;
module.exports.toggleRows = toggleRows;
module.exports.lmsUrlFor = lmsUrlFor;
