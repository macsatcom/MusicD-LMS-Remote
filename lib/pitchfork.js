// @ts-check
/*
 * Pitchfork album-review lookup — guesses a review URL from artist+album
 * names and scrapes the score / Best New Music flag / review body straight
 * off the page. No RSS feed, no listing/browse support: this is only the
 * single-album lookup used to populate the album detail view.
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License.
 *
 * COMPLIANCE (UK law): the scraped review body must never reach a client —
 * it is read ONLY inside judgeReview (the artist-match guard) and never
 * returned: fetchPitchfork answers the score, the Best New Music flag, and a
 * link back to pitchfork.com. lms-plugin/MallardHelper/Pitchfork.pm is the
 * plugin's copy, held to this one by lib/plugin-parity-apps.test.js.
 */
const log = require("./log").makeLogger("pitchfork");

const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const pitchforkCache = new Map();
let pitchforkLastReq = 0;

// Simple 1-req/sec rate limiter — be a polite scraper.
async function pitchforkWait() {
  const elapsed = Date.now() - pitchforkLastReq;
  if (elapsed < 1000) await new Promise(r => setTimeout(r, 1000 - elapsed));
  pitchforkLastReq = Date.now();
}

function slugifyForPitchfork(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")   // accents off (Björk → bjork, as Pitchfork's addresses)
    .replace(/['']/g, "")           // drop apostrophes before stripping
    .replace(/[^a-z0-9\s-]/g, " ")  // non-alphanumeric → space
    .replace(/\s+/g, "-")           // spaces → hyphens
    .replace(/-+/g, "-")            // collapse multiple hyphens
    .replace(/^-+|-+$/g, "");       // trim hyphens
}

// Plain fetch-based GET-as-text helper with a timeout.
async function httpText(url, headers, timeoutMs = 12000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: ctl.signal, redirect: "follow" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function normalize(s) {
  return String(s || "").toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// First significant token, skipping a leading article ("the who" -> "who").
function firstSignificantToken(s) {
  const toks = normalize(s).split(" ").filter(Boolean);
  if (toks.length > 1 && /^(the|a|an)$/.test(toks[0])) return toks[1];
  return toks[0] || "";
}

// Decode HTML entities — named (incl. &copy; &reg; &trade;) and numeric
// (&#169; / &#xA9;), with or without the trailing semicolon. Unknown
// entities are left untouched.
const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  copy: "©", reg: "®", trade: "™",
  nbsp: " ", hellip: "...", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  deg: "°"
};
function safeCodePoint(n) {
  try { return String.fromCodePoint(n); } catch { return ""; }
}
function decodeEntities(input) {
  if (!input) return "";
  return String(input)
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => safeCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);?/g,        (_, d) => safeCodePoint(parseInt(d, 10)))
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
    .replace(/<\/?p[^>]*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(s)            // named + numeric, semicolon optional
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

// Extractor for a Pitchfork review PAGE: the review body from the JSON-LD
// Review block, plus the score / Best-New-Music flag from the inline
// preloaded state. The body is stripped of HTML but NOT entity-decoded here
// (fetchPitchfork's caller decodes it if it ever needs to).
function parsePitchforkReviewHtml(html) {
  let description = null;
  const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = ldRe.exec(html)) !== null) {
    try {
      const obj = JSON.parse(m[1]);
      if (obj["@type"] === "Review" && obj.reviewBody) {
        description = stripHtml(obj.reviewBody).trim() || null;
        break;
      }
    } catch (e) { /* malformed JSON-LD block — try the next one; loop continues */ }
  }
  let score = null, isBestNewMusic = false;
  const scoreM = html.match(/"musicRating"\s*:\s*\{[^}]*?"score"\s*:\s*(\d+(?:\.\d+)?)/);
  if (scoreM) score = parseFloat(scoreM[1]);
  const bnmM = html.match(/"isBestNewMusic"\s*:\s*(true|false)/);
  if (bnmM) isBestNewMusic = bnmM[1] === "true";
  return { description, score: Number.isFinite(score) ? score : null, isBestNewMusic };
}

// The address a review of [title] by [artist] would have (the primary artist's and the album's slugs), or null.
// MDR_PF_BASE stands in for pitchfork.com in an end-to-end test.
function reviewAddress(title, artist) {
  // Use primary artist only (before collaborators)
  const primaryArtist = String(artist || "").split(/\s*[/,&+]\s*|\s+feat\.?\s+|\s+featuring\s+|\s+ft\.?\s+/i)[0].trim();
  const artistSlug = slugifyForPitchfork(primaryArtist);
  const albumSlug  = slugifyForPitchfork(title);
  if (!artistSlug || !albumSlug) return null;
  return { url: `${process.env.MDR_PF_BASE || "https://pitchfork.com"}/reviews/albums/${artistSlug}-${albumSlug}/`, primaryArtist };
}

// What a review page says of the album: { score, isBestNewMusic }, or null (nothing on it, or a review of another
// artist). COMPLIANCE: the review's text is read ONLY to check whose review it is, and never leaves this function.
function judgeReview(html, primaryArtist) {
  const { description, score, isBestNewMusic } = parsePitchforkReviewHtml(html);
  if (!description && score === null) return null;
  if (description) {   // verify the review is for the right artist
    const artistFirst = firstSignificantToken(primaryArtist);
    if (artistFirst && !normalize(description).includes(artistFirst)) return null;
  }
  return { score, isBestNewMusic };
}

// Guess a Pitchfork review URL from artist+album slugs and scrape it.
// Returns { score, isBestNewMusic, url, source: "Pitchfork" } — never the review's text —
// or null (no guess possible, page missing/404, or artist mismatch).
async function fetchPitchfork(title, artist) {
  const key = normalize(title) + "||" + normalize(artist || "");
  if (pitchforkCache.has(key)) return pitchforkCache.get(key);
  const at = reviewAddress(title, artist);
  if (!at) { pitchforkCache.set(key, null); return null; }
  const { url, primaryArtist } = at;
  try {
    await pitchforkWait();
    const html = await httpText(url, { "User-Agent": BROWSER_UA, "Accept-Language": "en-US,en;q=0.9" }, 15000);

    const judged = judgeReview(html, primaryArtist);
    const out = judged ? { ...judged, url, source: "Pitchfork" } : null;
    pitchforkCache.set(key, out);
    return out;
  } catch (e) {
    // COMPLIANCE: log only the queried URL + status/message — NEVER review
    // text. A 404 means Pitchfork has no review at the guessed slug (the
    // normal, expected outcome for most albums), so it's a debug note, not an
    // error; anything else (timeout, network, rate-limit) is a real failure.
    if (/\b404\b/.test(e.message)) {
      log.debug("no review found (normal):", JSON.stringify(title), "—", JSON.stringify(primaryArtist), url);
    } else {
      log.warn("lookup failed for", JSON.stringify(title) + ":", url, "—", e.message);
    }
    pitchforkCache.set(key, null);
    return null;
  }
}

module.exports = { fetchPitchfork, reviewAddress, judgeReview, stripHtml, slugifyForPitchfork, normalize, httpText, pitchforkWait, BROWSER_UA };
