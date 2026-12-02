// @ts-check
// ---------------------------------------------------------------------------
// In-memory album search index — the whole-library instant search that powers
// the PWA's search box and artist rows. Lifted verbatim (algorithmically) from
// the proven Roon build's scorer so ranking behaviour is identical; the only
// change is that a record is built from an LMS album row ({id, offset, title,
// subtitle, year, coverId}) and carries `image_key` (= LMS coverId) plus the
// LMS album `id` used to play it.
//
// Pure functions + a small index object — no I/O, unit-testable in isolation.
// ---------------------------------------------------------------------------
"use strict";

// Numeric Qobuz album id from an LMS extid ("qobuz:album:123…") — lets the UI
// mark a library album that is a Qobuz favourite. null for anything else.
function qobuzIdFromExtid(extid) {
  const m = String(extid || "").match(/^qobuz:album:(\d+)/i);
  return m ? m[1] : null;
}

function normalize(s) {
  return String(s || "").toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Sort key for A-Z ordering. Distinct from normalize() (search matching) and
// artistKey() (identity folding): this one exists to make an alphabetical list
// read the way a record shelf does — case/accent folded, punctuation collapsed,
// and a leading English article dropped so "The Beatles" files under B and
// "A Love Supreme" under L. An album called just "The" keeps its own name
// rather than sorting as an empty string.
const LEADING_ARTICLE_RE = /^(?:the|a|an)\s+/;
function sortKey(s) {
  const n = normalize(s);
  return n.replace(LEADING_ARTICLE_RE, "").trim() || n;
}

// Identity key for an artist NAME: unlike normalize() (which turns punctuation
// into spaces, so "P!nk" → "p nk" ≠ "pink"), this folds common stylized
// characters into the letters they stand in for and then drops everything
// non-alphanumeric, so stylized spellings collapse onto one identity:
//   "P!nk" → "pink", "Ke$ha" → "kesha", "A$AP Rocky" → "asaprocky",
//   "Björk" → "bjork", "AC/DC" → "acdc".
// Used wherever two artist names must be compared as THE SAME ARTIST (artist
// page matching, search-chip dedupe) — never for display.
function artistKey(s) {
  return String(s || "").toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/(?<=[a-z0-9])!(?=[a-z0-9])/g, "i")   // in-word ! stands for i
    .replace(/\$/g, "s")                            // $ stands for s
    .replace(/[^a-z0-9]+/g, "");
}

// Multi-artist separators. The FEAT set marks featured/guest credits; the
// MAIN set separates co-billed album artists: " / " (Roon's and LMS's
// joiner), "; " and ", " (file-tag multi-value forms), " & " and " + "
// (duo billing — "Panda Bear & Sonic Boom"). OWNER DECISION (v1.0.5):
// " & " IS split — band names containing it ("Simon & Garfunkel") split
// too, knowingly; each part still lands on an artist page listing the
// band's albums, so navigation keeps working.
// All separators require surrounding spaces (except "; "/", ") so names
// like "AC/DC" stay whole.
const FEAT_SPLIT_RE = / feat\.? | featuring | ft\.? /i;
const MAIN_SPLIT_RE = / \/ |; |, | & | \+ /;
const ANY_SPLIT_RE  = / \/ |; |, | & | \+ | feat\.? | featuring | ft\.? /i;

// Split a multi-artist string into individual normalized names, once at
// index-build time (mirrors the v1.6.34 perf change on the Roon side).
function splitArtistNames(subtitle) {
  if (!subtitle) return [];
  return subtitle
    .split(ANY_SPLIT_RE)
    .map(s => s.trim())
    .filter(Boolean)
    .map(name => ({ name, n: normalize(name), k: artistKey(name) }));
}

// Only the MAIN (co-billed) artists of a subtitle — everything before a
// feat./featuring/ft. marker, split on the co-billing separators. These are
// the artists whose artist page should list the album under "Albums" (their
// own), as opposed to "Also appears on".
function mainArtistNames(subtitle) {
  if (!subtitle) return [];
  const head = subtitle.split(FEAT_SPLIT_RE)[0];
  return head
    .split(MAIN_SPLIT_RE)
    .map(s => s.trim())
    .filter(Boolean)
    .map(name => ({ name, n: normalize(name), k: artistKey(name) }));
}

// Build a search record from an LMS album row. Keeps `id` (LMS album id, for
// play) and `offset` (stable library position, for deep-links), and exposes
// `image_key` so the /api response shape matches the Roon build exactly.
function indexRecord(album) {
  const title    = album.title    || "";
  const subtitle = album.subtitle || "";
  const nTitle   = normalize(title);
  const nArtist  = normalize(subtitle);
  return {
    id:        album.id,
    offset:    album.offset,
    title, subtitle,
    // The original LMS title/artist when an owner edit renamed the album —
    // the artwork/edit stores key by this so they survive library rescans.
    origTitle:  album.origTitle  || title,
    origArtist: album.origArtist || subtitle,
    edited:     !!album.edited,
    year:      album.year != null ? album.year : null,
    image_key: album.coverId || null,
    // The LMS year/cover before any owner override — lets "Remove edits" fall
    // back to the real LMS values rather than the overrides.
    origYear:     album.origYear !== undefined ? album.origYear : (album.year != null ? album.year : null),
    origImageKey: album.origCoverId !== undefined ? album.origCoverId : (album.coverId || null),
    source:    album.source || null,
    // Online-library raw id ("qobuz:album:123…") and the album MusicBrainz id
    // from local file tags, when LMS has them — used by the review/bio lookups.
    extid:     album.extid || null,
    mbid:      album.mbid  || null,
    // Genre (first one, when LMS supplies it) — lets the Library genre facet
    // filter in memory instead of re-querying LMS per request.
    genre:     album.genre || null,
    // The URL LMS's own Favorites list files this album under, when the server
    // volunteered it (9.0 only). Carried through so a favourite can be mirrored
    // into LMS without reconstructing — and therefore re-escaping — the string.
    favUrl:    album.favUrl || null,
    kinds:     album.kinds || null,   // what kind of release (lib/albumkinds.js), for the Shelf's Types
    // Epoch seconds this album was added to the library, filled in by a
    // background sweep over the track table (LMS has no album-level tag for
    // it). Absent until that lands, and for albums LMS reports no time for —
    // the "Date added" sort holds those out rather than treating them as 0.
    addedAt:   album.addedAt != null ? album.addedAt : null,
    // Multi-disc merge (lib/albummerges.js). `partIds` holds EVERY constituent
    // LMS album id in disc order — playback and the track list must walk all of
    // them, because LMS only ever understands one album_id at a time.
    mergeId:   album.mergeId || null,
    partIds:   Array.isArray(album.partIds) ? album.partIds.slice() : null,
    partCount: album.partCount || null,
    nTitle, nArtist,
    // Alphabetical-sort keys ("The Beatles" → "beatles"); see sortKey().
    sortTitle:  sortKey(title),
    sortArtist: sortKey(subtitle),
    tTitle:  nTitle  ? nTitle.split(" ")  : [],
    tArtist: nArtist ? nArtist.split(" ") : [],
    jTitle:  nTitle.replace(/ /g, ""),
    jArtist: nArtist.replace(/ /g, ""),
    artistNames:  splitArtistNames(subtitle),
    // Co-billed (non-featured) artists only — the "this is their album" set.
    mainArtists:  mainArtistNames(subtitle)
  };
}

// Recompute a record's derived search fields in place after its title/subtitle
// changed (an owner edit). The byId/byOffset maps hold the same object, so no
// re-linking is needed — only the normalized/token/artist fields go stale.
function reindexRecord(index, rec) {
  const nTitle  = normalize(rec.title || "");
  const nArtist = normalize(rec.subtitle || "");
  rec.nTitle = nTitle;
  rec.nArtist = nArtist;
  rec.tTitle  = nTitle  ? nTitle.split(" ")  : [];
  rec.tArtist = nArtist ? nArtist.split(" ") : [];
  rec.jTitle  = nTitle.replace(/ /g, "");
  rec.jArtist = nArtist.replace(/ /g, "");
  // Sort keys are derived from title/subtitle too — an owner rename must
  // reorder the album in the Library's A-Z, not leave it filed under its old
  // name.
  rec.sortTitle  = sortKey(rec.title || "");
  rec.sortArtist = sortKey(rec.subtitle || "");
  rec.artistNames = splitArtistNames(rec.subtitle || "");
  rec.mainArtists = mainArtistNames(rec.subtitle || "");
  return rec;
}

function consecutivePrefixStart(tokens, qTokens) {
  const last = tokens.length - qTokens.length;
  for (let i = 0; i <= last; i++) {
    let ok = true;
    for (let k = 0; k < qTokens.length; k++) {
      if (!tokens[i + k].startsWith(qTokens[k])) { ok = false; break; }
    }
    if (ok) return i;
  }
  return -1;
}

function allTokensPrefixSomewhere(tokens, qTokens) {
  const used = new Array(tokens.length).fill(false);
  for (const qt of qTokens) {
    let found = false;
    for (let i = 0; i < tokens.length; i++) {
      if (!used[i] && tokens[i].startsWith(qt)) { used[i] = true; found = true; break; }
    }
    if (!found) return false;
  }
  return true;
}

function isSubsequence(q, s) {
  let i = 0;
  for (let j = 0; j < s.length && i < q.length; j++) {
    if (s[j] === q[i]) i++;
  }
  return i === q.length;
}

function scoreAlbum(al, q, qTokens, qJoined, singleChar) {
  let s = 0;

  if (al.nTitle === q) return 1000;
  if (al.nTitle.startsWith(q)) {
    s = Math.max(s, 920 - Math.min(al.nTitle.length - q.length, 60));
  }
  {
    const start = consecutivePrefixStart(al.tTitle, qTokens);
    if (start === 0)                   s = Math.max(s, 900 - Math.min(al.tTitle.length, 40));
    else if (start > 0 && !singleChar) s = Math.max(s, 820 - start * 4);
  }
  if (al.jTitle.startsWith(qJoined)) {
    s = Math.max(s, 870 - Math.min(al.jTitle.length - qJoined.length, 60));
  }
  if (!singleChar) {
    if (s < 760 && qTokens.length > 1 && allTokensPrefixSomewhere(al.tTitle, qTokens)) {
      s = Math.max(s, 760);
    }
    if (s < 650 && al.nTitle.includes(q)) {
      s = Math.max(s, 650 - Math.min(al.nTitle.indexOf(q), 40));
    }
  }

  if (al.nArtist) {
    if (al.nArtist === q)         s = Math.max(s, 770);
    if (al.nArtist.startsWith(q)) s = Math.max(s, 740 - Math.min(al.nArtist.length - q.length, 60));
    {
      const start = consecutivePrefixStart(al.tArtist, qTokens);
      if (start === 0)                   s = Math.max(s, 720 - Math.min(al.tArtist.length, 40));
      else if (start > 0 && !singleChar) s = Math.max(s, 660 - start * 4);
    }
    if (al.jArtist.startsWith(qJoined)) s = Math.max(s, 700 - Math.min(al.jArtist.length - qJoined.length, 60));
    if (!singleChar) {
      if (s < 600 && qTokens.length > 1 && allTokensPrefixSomewhere(al.tArtist, qTokens)) s = Math.max(s, 600);
      if (s < 520 && al.nArtist.includes(q)) s = Math.max(s, 520 - Math.min(al.nArtist.indexOf(q), 40));
    }
  }

  if (s === 0 && !singleChar && qJoined.length >= 4) {
    if (isSubsequence(qJoined, al.jTitle))       s = 300;
    else if (isSubsequence(qJoined, al.jArtist)) s = 260;
  }

  return s;
}

// A tiny index holder. `.records` is the array of indexRecord()s.
function makeIndex() {
  return {
    records: [],
    builtAt: 0,
    byId: new Map(),      // LMS album id → record
    byOffset: new Map()   // offset → record
  };
}

function loadRecords(index, albumRows) {
  index.records = albumRows.map(indexRecord);
  index.byId = new Map();
  index.byOffset = new Map();
  for (const r of index.records) {
    index.byId.set(String(r.id), r);
    index.byOffset.set(r.offset, r);
    // A merged album must be reachable by EVERY part's LMS id, not just its
    // primary's — the genre-facet remap and the album-of-the-day pick both
    // resolve albums through byId and would otherwise lose absorbed discs.
    if (r.partIds) for (const pid of r.partIds) index.byId.set(String(pid), r);
  }
  index.builtAt = Date.now();
  return index;
}

function searchAlbums(index, query, limit = 40) {
  const q = normalize(query);
  if (!q) return [];
  const qTokens    = q.split(" ").filter(Boolean);
  const qJoined    = q.replace(/ /g, "");
  const singleChar = qJoined.length <= 1;

  const out = [];
  for (const al of index.records) {
    const score = scoreAlbum(al, q, qTokens, qJoined, singleChar);
    if (score > 0) out.push({ al, score });
  }
  out.sort((a, b) =>
    b.score - a.score ||
    a.al.nTitle.localeCompare(b.al.nTitle) ||
    a.al.nArtist.localeCompare(b.al.nArtist)
  );
  return out.slice(0, limit).map(({ al, score }) => ({
    offset:    al.offset,
    title:     al.title,
    subtitle:  al.subtitle,
    image_key: al.image_key,
    source:    al.source || null,
    qobuz_id:  qobuzIdFromExtid(al.extid),
    score,
    ...(al.year ? { year: Number(al.year) } : {}),   // "Under album tiles" (item 77), as albumOut
    ...(al.quality ? { quality: al.quality, ...(al.hires ? { hires: true } : {}) } : {})
  }));
}

function searchArtists(index, query, limit = 8) {
  const q = normalize(query);
  if (!q || !index.records.length) return [];
  const qk = artistKey(query);
  const seen = new Map();
  for (const al of index.records) {
    const names = al.artistNames;
    if (!names || !names.length) continue;
    for (const { name, n, k } of names) {
      // Match on the normalized form (substring, as before) OR on the
      // stylization-folded identity key, so "pink" finds "P!nk". Dedupe by
      // identity key so "P!nk" and "Pink" collapse into ONE chip.
      if (!n.includes(q) && !(qk && k && k.includes(qk))) continue;
      const id = k || n;
      if (seen.has(id)) seen.get(id).count++;
      else seen.set(id, { name, n, count: 1 });
    }
  }
  return [...seen.values()]
    .sort((a, b) => {
      const aq = a.n.startsWith(q) ? 0 : 1;
      const bq = b.n.startsWith(q) ? 0 : 1;
      return aq - bq || b.count - a.count;
    })
    .slice(0, limit)
    .map(x => x.name);
}

module.exports = {
  normalize, artistKey, sortKey, splitArtistNames, mainArtistNames, indexRecord, reindexRecord, scoreAlbum,
  makeIndex, loadRecords, searchAlbums, searchArtists, qobuzIdFromExtid
};
