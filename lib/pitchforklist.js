// @ts-check
"use strict";
// Pitchfork review LISTINGS: the browsable "Latest" and "Best New Music" tabs, and the Pitchfork section of the outside
// search. Ported from the Roon build. The review-index pages' embedded __PRELOADED_STATE__ is read first; the RSS feed
// stands in for the Latest tab when the listing is blocked or can't be read.
//
// COMPLIANCE (UK law): only score, Best New Music flag, cover and link are surfaced, never the written review. These
// listing items carry no review text.
//
// The pure half (reading a page or the feed, the order, the search match) is held to the plugin's PitchforkList.pm by
// lib/plugin-parity-apps.test.js. Change one, change both. MDR_PF_BASE stands in for pitchfork.com in a test.

const { stripHtml, slugifyForPitchfork, normalize, httpText, pitchforkWait, BROWSER_UA } = require("./pitchfork");
const log = require("./log").makeLogger("pitchfork");

const PF_HEADERS = { "User-Agent": BROWSER_UA, "Accept-Language": "en-US,en;q=0.9" };
const PITCHFORK_LIST_TTL = 6 * 60 * 60 * 1000;
const PATHS = { latest: "/reviews/albums/", best: "/reviews/best/albums/" };
const base = () => process.env.MDR_PF_BASE || "https://pitchfork.com";
// Per-tab cache. Deliberately NOT a generic TTL memo: an EMPTY result (parse miss, blocked page) is never cached, or a
// recovery would be blocked for the whole TTL.
/** @type {Map<string, {at: number, items: any[]}>} */
const pitchforkLists = new Map();
/** @type {Map<string, Promise<any[]>>} */
const pitchforkListPending = new Map();

/** @param {any} s */
function unCdata(s) {
  return s == null ? s : String(s).replace(/^\s*<!\[CDATA\[/, "").replace(/\]\]>\s*$/, "").trim();
}

/**
 * Best-effort artist name from a review's address when the listing gave none: the slug is "<artist>-<album>", so the
 * album's slug comes off the end and what is left is title-cased. Fallback only.
 * @param {any} url @param {any} albumTitle @returns {string|null}
 */
function artistFromReviewUrl(url, albumTitle) {
  const m = /\/reviews\/albums\/([^/?#]+)/.exec(url || "");
  if (!m) return null;
  let artistSlug = m[1];
  const albumSlug = slugifyForPitchfork(albumTitle || "");
  if (albumSlug && artistSlug.endsWith("-" + albumSlug)) artistSlug = artistSlug.slice(0, artistSlug.length - albumSlug.length - 1);
  const words = artistSlug.split("-").filter(Boolean);
  if (!words.length) return null;
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/**
 * The album-reviews RSS feed: [{ url, album, cover, date }].
 * @param {string} xml
 */
function parseRss(xml) {
  const items = [];
  const itemRe = /<item\b[\s\S]*?<\/item>/gi;
  let im;
  while ((im = itemRe.exec(String(xml || ""))) !== null) {
    const block = im[0];
    const pick = (/** @type {RegExp} */ re) => { const x = re.exec(block); return x ? unCdata(x[1]) : null; };
    const link = pick(/<link>([\s\S]*?)<\/link>/i);
    if (!link || !/\/reviews\/albums\//.test(link)) continue;
    const album = stripHtml(pick(/<title>([\s\S]*?)<\/title>/i) || "").trim();
    const cover = (/<media:thumbnail[^>]*\burl=["']([^"']+)["']/i.exec(block) || [])[1] || null;
    const date = pick(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    if (album) items.push({ url: link.split(/[?#]/)[0], album, cover, date });
  }
  return items;
}

/**
 * window.__PRELOADED_STATE__ = {...} by matching braces (a greedy regex can't balance them on a ~2 MB page); null if none.
 * @param {string} html
 */
function extractPreloadedState(html) {
  const marker = html.indexOf("__PRELOADED_STATE__");
  if (marker === -1) return null;
  const start = html.indexOf("{", marker);
  if (start === -1) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") { if (--depth === 0) return html.slice(start, i + 1); }
  }
  return null;
}

/** A listing item's square cover from image.sources (lg first). @param {any} node */
function pfListingCover(node) {
  const s = node.image && node.image.sources;
  if (!s || typeof s !== "object") return null;
  return (s.lg && s.lg.url) || (s.xxl && s.xxl.url) || (s.md && s.md.url) || (s.sm && s.sm.url) || null;
}

/**
 * The review cards anywhere in the preloaded state: matched on contentType + ratingValue + url, not a fixed path, so a
 * reshuffled page still reads. One per address.
 * @param {any} state
 */
function collectReviewItems(state) {
  const out = [];
  const seen = new Set();
  const stack = [state];
  let guard = 0;
  while (stack.length && guard++ < 500000) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) { for (const x of node) if (x && typeof x === "object") stack.push(x); continue; }
    if (node.contentType === "review" && node.ratingValue && typeof node.url === "string") {
      const full = (node.url.startsWith("http") ? node.url : "https://pitchfork.com" + node.url).split(/[?#]/)[0];
      if (!seen.has(full)) {
        seen.add(full);
        let album = "";
        if (typeof node.dangerousHed === "string") album = stripHtml(node.dangerousHed).trim();
        if (!album && node.source && typeof node.source.hed === "string") album = node.source.hed.replace(/\*/g, "").trim();
        const artist = (node.subHed && typeof node.subHed.name === "string") ? node.subHed.name.trim() : null;
        const rv = node.ratingValue;
        const score = (rv.score != null && rv.score !== "") ? parseFloat(rv.score) : null;
        out.push({ url: full, album, artist, score: Number.isFinite(score) ? score : null,
          isBestNewMusic: !!(rv.isBestNewMusic || rv.isBestNewReissue), cover: pfListingCover(node), date: node.pubDate || null });
      }
    }
    for (const k in node) { const v = node[k]; if (v && typeof v === "object") stack.push(v); }
  }
  return out;
}

/** A listing page's review cards, or [] (no state, or it won't parse). @param {string} html */
function listingItems(html) {
  const raw = extractPreloadedState(String(html || ""));
  if (!raw) return [];
  try { return collectReviewItems(JSON.parse(raw)); } catch (e) { log.debug("state parse failed:", /** @type {Error} */ (e).message); return []; }
}

/** @param {any} x */
function pfItemOut(x) {
  return { url: x.url, album: x.album || "", artist: x.artist || null, cover: x.cover || null,
    score: x.score != null ? x.score : null, isBestNewMusic: !!x.isBestNewMusic, date: x.date || null };
}

/**
 * Newest first on the ISO pubDate (as text, code unit by code unit: right for ISO), then by address: the same order
 * however the page's cards were found.
 * @param {any[]} items
 */
function sortPfNewestFirst(items) {
  const cmp = (/** @type {string} */ x, /** @type {string} */ y) => (x < y ? -1 : x > y ? 1 : 0);
  return items.sort((a, b) => cmp(String(b.date || ""), String(a.date || "")) || cmp(String(a.url), String(b.url)));
}

/** The tab from a listing page's cards. @param {any[]} items */
function fromListing(items) { return sortPfNewestFirst(items.map(pfItemOut).filter((it) => it.album)); }
/** The Latest tab from the feed (no score; the artist from the address). @param {any[]} rss */
function fromRss(rss) {
  return rss.map((r) => pfItemOut({ url: r.url, album: r.album, artist: artistFromReviewUrl(r.url, r.album), cover: r.cover, date: r.date })).filter((it) => it.album);
}

/**
 * Both tabs' items matching [q] (album or artist contains it), each address once, at most [limit].
 * @param {any[]} latest @param {any[]} best @param {any} q @param {number} limit
 */
function matchReviews(latest, best, q, limit) {
  const nq = normalize(q);
  if (!nq) return [];
  const seen = new Set();
  const out = [];
  for (const it of [...latest, ...best]) {
    if (seen.has(it.url)) continue;
    seen.add(it.url);
    if (normalize(it.album).includes(nq) || normalize(it.artist || "").includes(nq)) {
      out.push(it);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/** @param {string} path */
async function fetchText(path) { await pitchforkWait(); return httpText(base() + path, PF_HEADERS, 15000); }

/** One tab built: the listing, else (Latest only) the feed. @param {"latest"|"best"} type */
async function buildPitchforkList(type) {
  if (type === "best") return fromListing(listingItems(await fetchText(PATHS.best)));
  let listErr = null, items = [];
  try { items = fromListing(listingItems(await fetchText(PATHS.latest))); } catch (e) { listErr = e; }
  if (items.length) return items;
  const out = fromRss(await fetchText("/feed/feed-album-reviews/rss").then(parseRss).catch(() => []));
  if (!out.length && listErr) throw listErr;
  return out;
}

/** One tab ("latest" | "best"), kept six hours, one build at a time. @param {"latest"|"best"} type @returns {Promise<any[]>} */
async function getPitchforkReviews(type) {
  const hit = pitchforkLists.get(type);
  if (hit && (Date.now() - hit.at) < PITCHFORK_LIST_TTL) return hit.items;
  const inflight = pitchforkListPending.get(type);
  if (inflight) return inflight;
  const pending = (async () => {
    try {
      const items = await buildPitchforkList(type);
      if (items.length) pitchforkLists.set(type, { at: Date.now(), items });
      return items;
    } finally { pitchforkListPending.delete(type); }
  })();
  pitchforkListPending.set(type, pending);
  return pending;
}

/** The outside search's Pitchfork section: both tabs searched; a blocked source is no section. @param {any} q @param {number} limit */
async function searchPitchforkReviews(q, limit) {
  if (!normalize(q)) return [];
  const [latest, best] = await Promise.all([getPitchforkReviews("latest").catch(() => []), getPitchforkReviews("best").catch(() => [])]);
  return matchReviews(latest, best, q, limit);
}

module.exports = { getPitchforkReviews, searchPitchforkReviews, parseRss, listingItems, fromListing, fromRss, matchReviews, artistFromReviewUrl };
