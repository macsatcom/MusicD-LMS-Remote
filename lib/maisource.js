// @ts-check
"use strict";
/*
 * maisource.js — WHERE A REVIEW OR A BIOGRAPHY IS FROM (owner, 4 Dec, item 200: Lyrion's developer asked that the words
 * name their real source, as Material does, "(Source: Wikipedia)", not only the Music & Artist Information plugin that
 * fetched them; Wikipedia's licence asks for it). The plugin says it only when asked with `html:1`: its answer is then its
 * web page's — a style sheet link, the text as HTML, "<div>(Source: Wikipedia)</div>" (both words translated: Lyrion's
 * SOURCE and COLON strings) and its "More online sources" list. A Last.fm biography has no such line; it ends with
 * Last.fm's own "Read more on Last.fm" link, which stays in the text. parse() takes the line and the list out and gives
 * the text plain, with the source's name and its page. lms-plugin/MallardHelper/MaiSource.pm is the plugin's copy
 * (lib/plugin-parity-apps.test.js holds them together). Change one, change both.
 */
const { stripHtml, unwrapLines, clampText } = require("./albuminfo");   // albuminfo.js asks for this module only when it reads an answer

const COLON = ":\uFF1A";   // a full-width one too (Chinese, Japanese)
// the plugin's source line, the LAST one: "(Source: Wikipedia)", "(Quelle: Wikipedia)", "(Source : Wikipedia)"
const SOURCE_RE = new RegExp("^([\\s\\S]*)<div>\\(([^()<>" + COLON + "]*)[" + COLON + "][ \\t]*([^()<>" + COLON + "]+?)[ \\t]*\\)</div>", "i");
const LINKS_RE = /<h4>[^<]*<\/h4>[ \t\r\n]*<ul class="maiExternalLinksList">([\s\S]*?)<\/ul>/gi;
const LASTFM_RE = /<a href="(https?:\/\/(?:www\.)?last\.fm\/[^"]*)"/i;

/** Letters and digits only, lower case: how a name is looked for in a web address. @param {string} s */
const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The plugin's `html:1` answer [raw] as { text, origin, originUrl }: the words as plain text (null for a one-liner, as
 * maiText), the name of where they are from ("Wikipedia", "Last.fm"; null when the plugin doesn't say: a file beside the
 * music, a generated biography) and that source's page, from the plugin's own list of links (null when it has none).
 * @param {unknown} raw
 * @returns {{ text: string|null, origin: string|null, originUrl: string|null }}
 */
function parse(raw) {
  let s = String(raw || "").replace(/<link\b[^>]*>/gi, "");
  let links = "";
  s = s.replace(LINKS_RE, (_m, list) => { links += list; return ""; });
  /** @type {string|null} */ let origin = null;
  /** @type {string|null} */ let originUrl = null;
  const m = s.match(SOURCE_RE);
  if (m) {
    origin = m[3];
    s = m[1] + s.slice(m[0].length);
    const want = squash(origin);
    for (const a of links.matchAll(/<a href="([^"]*)"/gi)) {
      const host = (a[1].match(/^https?:\/\/([^/?#]+)/i) || [])[1];
      if (want && host && squash(host).includes(want)) { originUrl = a[1]; break; }
    }
  } else {
    const fm = s.match(LASTFM_RE);
    if (fm) { origin = "Last.fm"; originUrl = fm[1]; }
  }
  // a paragraph's end is a blank line, so unwrapLines keeps the paragraphs and joins only what was wrapped
  s = s.replace(/<\/(?:p|h[0-9]|ul|ol)>/gi, (t) => t + "\n\n");
  const text = clampText(unwrapLines(stripHtml(s)));
  return { text: text && text.length >= 40 ? text : null, origin, originUrl };
}

/**
 * The plugin's answer [r] for [field] ({ albumreview }, { biography }) read, or null: none, an `error`, or a one-liner.
 * @param {any} r @param {string} field
 */
function maiRead(r, field) {
  if (!r || typeof r !== "object" || r.error) return null;
  const raw = r[field] || r.text || null;
  if (!raw) return null;
  const got = parse(raw);
  return got.text ? got : null;
}

/** The line under the words on every screen but the share card, and the card's only line: "(Source: Wikipedia)". @param {string|null|undefined} origin */
function sourceLine(origin) { return origin ? "(Source: " + origin + ")" : ""; }

module.exports = { parse, maiRead, sourceLine };
