// @ts-check
/*
 * Album reviews + artist biographies.
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License.
 *
 * Source: the LMS "Music and Artist Information" plugin (musicartistinfo) via
 * JSON-RPC, when it is installed — probed with a `can` query and cached.
 * Lookups are done by LMS album_id/artist_id where we have one, so the plugin
 * can use the MusicBrainz ids it stores for tagged local files; name-based
 * lookup is the fallback for streaming/unmatched albums. The plugin aggregates
 * reviews/bios/photos from allmusic, last.fm, Wikipedia, etc., so it covers
 * both local and online-library albums. (Earlier builds also had a direct
 * Qobuz-API fallback; that was removed — the LMS Qobuz plugin already brings
 * online albums into the library, and MAI supplies their metadata.)
 *
 * Pitchfork is deliberately NOT a text source here — Pitchfork reviews are
 * only ever surfaced as a score + a LINK to pitchfork.com (see
 * /api/album/extras), never copied text.
 *
 * Results are cached on disk (data/cache/albuminfo.json) following the
 * lib/labels.js plain-JSON-file convention: hits for 30 days, misses for
 * 1 day, plus an in-flight dedupe so a wall display polling every 2s can't
 * stampede the sources.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { mbWait, mbQuote, MB_UA } = require("./musicbrainz");
const { artistHit } = require("./discovery");   // the MusicBrainz artist that IS a name (held to the plugin's)
// Overridable so an end-to-end test can stub MusicBrainz — see lib/discovery.js.
const MB_ARTIST_BASE = process.env.MDR_MB_BASE || "https://musicbrainz.org/ws/2/artist";

const HIT_TTL_MS  = 30 * 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 24 * 60 * 60 * 1000;
const CAN_TTL_MS  = 10 * 60 * 1000;
const MAX_TEXT    = 6000;
const ATTRIBUTION = "Music & Artist Information (LMS)";   // the plugin that fetched the words; their own source is origin

// ---- tiny HTML → text (MAI descriptions/bios can be HTML-ish) --------------
const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  hellip: "...", mdash: "—", ndash: "–", copy: "©", reg: "®",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", eacute: "é"
};
function decodeEntities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ""; } })
    .replace(/&#(\d+);?/g,        (_, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch (e) { return ""; } })
    .replace(/&([a-z][a-z0-9]*);?/gi, (m, name) => {
      const v = NAMED_ENTITIES[name.toLowerCase()];
      return v !== undefined ? v : m;
    });
}
function stripHtml(html) {
  const s = String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/?(?:p|div|h\d|li)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(s)
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
/**
 * Text hard-wrapped at a fixed width (the MAI plugin's biographies come wrapped at ~80 characters, owner report: every
 * line broke mid-sentence in both apps) joined back into its paragraphs. Where the text marks paragraphs with blank
 * lines, every single line break inside one is a wrap; where it has none, a break after a sentence's end is kept as a
 * paragraph and the rest are wraps.
 */
function unwrapLines(s) {
  if (!s) return s;
  const t = String(s).replace(/\r\n?/g, "\n");
  const blankLines = /\n[ \t]*\n/.test(t);
  return t.split(/\n[ \t]*\n/).map((para) => para.replace(/([^\n]*)\n(?=[^\n])/g, (m, line) =>
    (!blankLines && /[.!?:"”)]\s*$/.test(line)) ? line + "\n" : line.replace(/\s+$/, "") + " ")).join("\n\n");
}
function clampText(s) {
  if (!s) return s;
  if (s.length <= MAX_TEXT) return s;
  const cut = s.slice(0, MAX_TEXT);
  const stop = cut.lastIndexOf(". ");
  return (stop > MAX_TEXT * 0.5 ? cut.slice(0, stop + 1) : cut) + " …";
}

// The MAI plugin's text for [field] ({ albumreview }, { biography }; read defensively across versions) as plain text, or
// null for a one-liner (not a review or biography).
function maiText(r, field) {
  if (!r) return null;
  const raw = r[field] || r.text || null;
  if (!raw) return null;
  const text = clampText(unwrapLines(stripHtml(raw)));
  return text && text.length >= 40 ? text : null;
}

// MAI artist photo(s). artistphoto answers flat { url, credits }; artistphotos an item_loop of { url, credits, size }.
// URLs are either absolute remote (last.fm/Discogs CDNs) or LMS-relative ("imageproxy/mai/artist/…", no leading slash)
// — relative ones are normalized to "/imageproxy/…" which the app reverse-proxies, so they load same-origin in the
// client. Anything that is neither http(s) nor a known LMS web path (e.g. a local FILE path from the plural verb's
// media-folder entries) is dropped.
function normalizePhotoUrl(u) {
  if (!u || typeof u !== "string") return null;
  if (/^https?:\/\//i.test(u)) return u;
  const rel = u.replace(/^\//, "");
  if (/^(imageproxy|plugins|music|html)\//i.test(rel)) return "/" + rel;
  return null;
}
function maiPhotoUrls(r) {
  const out = [];
  const push = (u) => { const n = normalizePhotoUrl(u); if (n && !out.includes(n)) out.push(n); };
  if (r) {
    push(r.url); push(r.artist_image); push(r.photo);
    for (const it of (r.item_loop || [])) { if (it) { push(it.url); push(it.image); } }
  }
  return out;
}

// MusicBrainz's artist search answer: the first artist it is sure of (score 90+), or undefined.
const memberHit = (q) => ((q && q.artists) || []).find(a => a && Number(a.score) >= 90);
// An artist's "member of band" relations: for a BAND its members (direction backward: the related artist is a MEMBER
// of this band), for a PERSON the bands they belong(ed) to (forward), each name once.
function membersOf(full) {
  const members = [], memberOf = [];
  const seen = new Set();
  for (const rel of ((full && full.relations) || [])) {
    if (!rel || rel.type !== "member of band" || !rel.artist || !rel.artist.name) continue;
    const nm = rel.artist.name;
    if (seen.has(nm)) continue;
    seen.add(nm);
    (rel.direction === "backward" ? members : memberOf).push(nm);
  }
  return { members, memberOf };
}

/*
 * deps:
 *   getLms()    → the live LMS adapter (or null when disconnected)
 *   dataDir     → the persistent data directory (/app/data)
 *   normalize   → search.normalize
 *   artistKey   → search.artistKey (stylization-folded artist identity)
 */
function makeAlbumInfo({ getLms, dataDir, normalize, artistKey, log, debug }) {
  log = log || require("./log").makeLogger("albuminfo");
  const CACHE_FILE = path.join(dataDir, "cache", "albuminfo.json");
  let cache = null;         // { reviews: {key:{at,v}}, bios: {key:{at,v}} }
  let saveTimer = null;
  const inflight = new Map();

  function loadCache() {
    if (cache) return cache;
    try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) || {}; }
    catch (e) { cache = {}; }
    if (!cache.reviews) cache.reviews = {};
    if (!cache.bios)    cache.bios = {};
    if (!cache.artists) cache.artists = {};   // photos + band membership
    return cache;
  }
  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
        fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
      } catch (e) { log.debug("cache save failed:", e.message); }
    }, 3000);
    if (saveTimer.unref) saveTimer.unref();
  }
  function cacheGet(kind, key) {
    const c = loadCache();
    const hit = c[kind][key];
    if (!hit) return undefined;
    const ttl = hit.v ? HIT_TTL_MS : MISS_TTL_MS;
    if (Date.now() - hit.at > ttl) return undefined;
    // A text kept before its source was read (item 200) is asked again; one kept before unwrapLines came in is unwrapped
    // as it is read (unwrapping twice changes nothing).
    if (hit.v && typeof hit.v.text === "string") return "origin" in hit.v ? { ...hit.v, text: unwrapLines(hit.v.text) } : undefined;
    return hit.v;   // may be null (a cached miss)
  }
  function cachePut(kind, key, v) {
    const c = loadCache();
    c[kind][key] = { at: Date.now(), v: v || null };
    scheduleSave();
  }

  // ---- LMS musicartistinfo plugin --------------------------------------------
  let canAt = 0, canVal = false;
  async function pluginAvailable() {
    const lms = getLms();
    if (!lms) return false;
    if (Date.now() - canAt < CAN_TTL_MS) return canVal;
    try {
      const r = await lms.request("", ["can", "musicartistinfo", "biography", "?"]);
      canVal = !!(r && (r._can === 1 || r._can === "1"));
    } catch (e) { canVal = false; }
    canAt = Date.now();
    return canVal;
  }

  async function maiAlbumReview({ albumId, title, artist }) {
    const lms = getLms();
    if (!lms || !(await pluginAvailable())) return null;
    // album_id first — the plugin then uses the ids/MBIDs LMS stores for the
    // local file, the most precise identification. Names are the fallback.
    const attempts = [];
    // html:1, as Material asks: only its web answer says where the words are from (item 200, lib/maisource.js)
    if (albumId) attempts.push(["musicartistinfo", "albumreview", "album_id:" + albumId, "html:1"]);
    if (title)   attempts.push(["musicartistinfo", "albumreview", "album:" + title, ...(artist ? ["artist:" + artist] : []), "html:1"]);
    for (const cmd of attempts) {
      try {
        const got = require("./maisource").maiRead(await lms.request("", cmd), "albumreview");
        if (got) return { text: got.text, source: "LMS", attribution: ATTRIBUTION, origin: got.origin, originUrl: got.originUrl };
      } catch (e) { log.debug("mai albumreview:", e.message); }
    }
    return null;
  }

  async function maiBiography(name) {
    const lms = getLms();
    if (!lms || !(await pluginAvailable())) return null;
    try {
      const got = require("./maisource").maiRead(await lms.request("", ["musicartistinfo", "biography", "artist:" + name, "html:1"]), "biography");
      if (got) return { name, text: got.text, attribution: ATTRIBUTION, origin: got.origin, originUrl: got.originUrl };
    } catch (e) { log.debug("mai biography:", e.message); }
    return null;
  }

  // ---- artist photos + band members --------------------------------------------

  // Deadlined JSON GET (MusicBrainz). Kept local — this module otherwise only
  // talks through the LMS adapter.
  async function httpJson(url, headers, timeoutMs = 15000) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers, signal: ctl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally { clearTimeout(timer); }
  }
  // MusicBrainz etiquette (1 req/second, identified) is enforced by the SHARED
  // gate in lib/musicbrainz.js, not here: this module used to hold its own
  // timestamp, as did albumart and labels, so three of them could each believe
  // they had waited and fire in the same second.

  async function maiArtistPhotos(name, wantMany) {
    const lms = getLms();
    if (!lms || !(await pluginAvailable())) return [];
    const cmds = wantMany
      ? [["musicartistinfo", "artistphotos", "artist:" + name], ["musicartistinfo", "artistphoto", "artist:" + name]]
      : [["musicartistinfo", "artistphoto", "artist:" + name]];
    for (const cmd of cmds) {
      try {
        const urls = maiPhotoUrls(await lms.request("", cmd));
        if (urls.length) return urls;
      } catch (e) { log.debug("mai " + cmd[1] + ":", e.message); }
    }
    return [];
  }

  // Band membership from MusicBrainz artist relations ("member of band"):
  // for a BAND → its members; for a PERSON → the bands they belong(ed) to.
  // An artist's MusicBrainz id, by name. Smart Picks needs one per seed artist
  // to ask ListenBrainz for neighbours, and it lives here because this module
  // already owns the MusicBrainz plumbing.
  //
  // MusicBrainz search is FUZZY and always returns something, so taking hit #1
  // blind hands back a different act entirely for short names (Low, Air, Ash,
  // Yes). The name has to actually match. artistKey folds stylisation, so
  // "P!nk" matches "Pink"; a name it canonicalises to nothing (a non-Latin
  // script) falls back to a raw comparison rather than rejecting every
  // candidate and losing the artist altogether.
  const artistMbidCache = new Map();
  async function artistMbid(name) {
    const nm = String(name || "").trim();
    if (!nm) return null;
    const key = artistKey(nm) || nm.toLowerCase();
    if (artistMbidCache.has(key)) return artistMbidCache.get(key);
    let mbid = null;
    try {
      await mbWait();
      const json = await httpJson(
        MB_ARTIST_BASE + "/?query=" +
          encodeURIComponent('artist:"' + mbQuote(nm) + '"') + "&fmt=json&limit=5",
        { "User-Agent": MB_UA }, 20000);
      const rows = (json && /** @type {any} */ (json).artists) || [];
      const hit = artistHit(rows, nm, artistKey);
      mbid = hit && hit.id ? String(hit.id) : null;
      if (!hit) log.debug("mb artist: no name match for", JSON.stringify(nm),
                          "(top hit:", JSON.stringify(rows[0] && rows[0].name) + ")");
    } catch (e) { log.debug("mb artist:", e.message); }
    artistMbidCache.set(key, mbid);
    return mbid;
  }

  async function mbArtistMembers(name) {
    const empty = { members: [], memberOf: [] };
    try {
      await mbWait();
      const q = await httpJson(
        MB_ARTIST_BASE + "/?query=artist:%22" + encodeURIComponent(mbQuote(name)) + "%22&fmt=json&limit=3",
        { "User-Agent": MB_UA }, 20000);
      const hit = memberHit(q);
      if (!hit || !hit.id) return empty;
      await mbWait();
      return membersOf(await httpJson(MB_ARTIST_BASE + "/" + encodeURIComponent(hit.id) + "?inc=artist-rels&fmt=json", { "User-Agent": MB_UA }, 20000));
    } catch (e) { log.debug("mb members:", e.message); }
    return empty;
  }


  // ---- public lookups (cached + deduped) --------------------------------------
  function dedupe(key, fn) {
    if (inflight.has(key)) return inflight.get(key);
    const p = (async () => {
      try { return await fn(); }
      finally { inflight.delete(key); }
    })();
    inflight.set(key, p);
    return p;
  }

  // → { text, source: "LMS", attribution, origin, originUrl } | null
  async function albumReview({ albumId, title, artist, extid, source }) {
    if (!title) return null;
    const key = normalize(artist || "") + "||" + normalize(title);
    const hit = cacheGet("reviews", key);
    if (hit !== undefined) return hit;
    return dedupe("r:" + key, async () => {
      const again = cacheGet("reviews", key);
      if (again !== undefined) return again;
      const v = await maiAlbumReview({ albumId, title, artist });
      cachePut("reviews", key, v);
      return v;
    });
  }

  // → { name, photo, photos: [urls], members: [names], memberOf: [names] }
  // Photo source: MAI plugin (artistphotos → artistphoto). Membership: MusicBrainz "member of band" relations — for a band,
  // its members; for a person, the bands they belong(ed) to. Cached like the
  // other lookups (bio text stays in its own cache via artistBio).
  async function artistInfo(name) {
    name = String(name || "").trim();
    if (!name) return null;
    const key = artistKey(name) || normalize(name);
    const hit = cacheGet("artists", key);
    if (hit !== undefined) return hit;
    return dedupe("a:" + key, async () => {
      const again = cacheGet("artists", key);
      if (again !== undefined) return again;
      const [maiPhotos, mb] = await Promise.all([
        maiArtistPhotos(name, true),
        mbArtistMembers(name)
      ]);
      const photos = maiPhotos.slice(0, 4);
      const v = {
        name,
        photo:    photos[0] || null,
        photos,
        members:  mb.members.slice(0, 12),
        memberOf: mb.memberOf.slice(0, 6)
      };
      // Only worth remembering as a HIT when something was found.
      cachePut("artists", key, (v.photo || v.members.length || v.memberOf.length) ? v : null);
      return (v.photo || v.members.length || v.memberOf.length) ? v : null;
    });
  }

  // → { name, text, attribution, origin, originUrl } | null
  async function artistBio(name) {
    name = String(name || "").trim();
    if (!name) return null;
    const key = artistKey(name) || normalize(name);
    const hit = cacheGet("bios", key);
    if (hit !== undefined) return hit;
    return dedupe("b:" + key, async () => {
      const again = cacheGet("bios", key);
      if (again !== undefined) return again;
      const v = await maiBiography(name);
      cachePut("bios", key, v);
      return v;
    });
  }

  return { albumReview, artistBio, artistInfo, pluginAvailable, artistMbid,
           _internal: { stripHtml, clampText, normalizePhotoUrl } };
}

module.exports = { makeAlbumInfo, unwrapLines, decodeEntities, stripHtml, clampText, maiText, normalizePhotoUrl, maiPhotoUrls, memberHit, membersOf };
