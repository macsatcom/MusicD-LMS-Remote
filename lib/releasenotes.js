// @ts-check
"use strict";
/*
 * releasenotes.js — a GitHub release's notes (the CHANGELOG section, Markdown) as the plain text both apps show under
 * "v… is available" (bug-list item 61: the owner's phone showed "### What's new", "**", back-ticks, sentences broken
 * where the file wraps them, and the last item cut mid-word). Both apps print the text as it comes (Mallard's
 * SetupNote, the web's pre-wrap boxes), so the server hands over text that reads right as it is:
 *   - a heading's #'s go, a blank line before it; "- " items become "• ";
 *   - a line wrapped in the file is joined back onto its item or paragraph;
 *   - **bold**, __bold__, `code` and [text](link) lose their marks (the text stays);
 *   - over the cap, whole lines are kept and "…" says there is more — never a word or a mark cut in half.
 */

/**
 * @param {string} md the release body
 * @param {number} cap at most this many characters
 * @returns {string|null} the notes as plain text, or null when there are none
 */
function plainNotes(md, cap) {
  if (typeof md !== "string" || !md.trim()) return null;
  /** @type {string[]} */ const lines = [];
  let joinable = false;                       // the last line can take a wrapped continuation
  for (const raw of md.replace(/\r\n?/g, "\n").split("\n")) {
    const t = raw.trim();
    if (!t) { if (lines.length && lines[lines.length - 1] !== "") lines.push(""); joinable = false; continue; }
    const head = /^#{1,6}\s+(.*)$/.exec(t);
    const item = /^[-*+]\s+(.*)$/.exec(t) || /^(\d+[.)]\s+.*)$/.exec(t);
    if (head) {
      if (lines.length && lines[lines.length - 1] !== "") lines.push("");
      lines.push(inline(head[1]));
      joinable = false;
    } else if (item) {
      lines.push((/^\d/.test(item[1]) ? "" : "• ") + inline(item[1]));
      joinable = true;
    } else if (joinable) {
      lines[lines.length - 1] += " " + inline(t);
    } else {
      lines.push(inline(t));
      joinable = true;
    }
  }
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  const all = lines.join("\n");
  if (all.length <= cap) return all || null;
  /** @type {string[]} */ const kept = [];
  let n = 0;
  for (const l of lines) {
    if (n + l.length + 1 + 2 > cap) break;   // room for this line and the closing "…"
    kept.push(l); n += l.length + 1;
  }
  while (kept.length && kept[kept.length - 1] === "") kept.pop();
  return kept.length ? kept.join("\n") + "\n…" : null;
}

/** A line's Markdown marks off, its text kept. @param {string} s */
function inline(s) {
  return s
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

module.exports = { plainNotes };
