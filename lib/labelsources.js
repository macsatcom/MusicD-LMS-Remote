// @ts-check
"use strict";
/*
 * labelsources.js — what each label source's answer SAYS, apart from asking it (bug-list item 70: the plugin finds labels
 * too, from the owner's sources — Lyrion's own album info, MusicBrainz, iTunes): the label line of Lyrion's album info
 * (the Qobuz plugin's "Music Label: …"), MusicBrainz's release search and release-by-id answers, iTunes's album search.
 * lib/labels.js and lib/lmslabels.js read their answers through these; lms-plugin/MallardHelper/LabelSources.pm is the
 * plugin's copy, held to this one by lib/plugin-parity-apps.test.js. Change one, change both.
 */

/** "Music Label" in the Qobuz plugin's languages (strings.txt PLUGIN_QOBUZ_LABEL), then the colon LMS puts after it. */
const LABEL_LINE = /^\s*(?:Music Label|Musiklabel|Muzieklabel|Label)\s*:\s*(.+?)\s*$/i;
/** A row's words, whichever shape LMS answered in (loop_loop name / item_loop text). @param {any} it */
const words = (it) => String((it && (it.name || it.text || it.title)) || "");
/** The rows of an answer. @param {any} r @returns {any[]} */
const rowsOf = (r) => (r && (r.loop_loop || r.item_loop)) || [];
/** The label a row list names, or null. @param {any[]} rows */
function labelIn(rows) {
  for (const it of rows) { const m = LABEL_LINE.exec(words(it)); if (m && m[1]) return m[1]; }
  return null;
}
/** The row of album info that opens the Qobuz plugin's section, as its item id, or null. @param {any[]} rows */
function qobuzSection(rows) {
  const s = rows.find((it) => /qobuz/i.test(words(it)) && (it.id !== undefined || it.params));
  return s ? (s.id !== undefined ? s.id : s.params && s.params.item_id) : null;
}

/** Lucene escaping for lib/labels.js's MusicBrainz release search (it escapes & and | too). @param {any} s */
const mbQuote = (s) => String(s).replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, "\\$&");

/** MusicBrainz's release search answer: the first release naming a label, { label, mbid, year }, or null. @param {any} json */
function mbSearchLabel(json) {
  for (const r of (json && json.releases) || []) {
    const li = (r && r["label-info"] || [])[0];
    const labelObj = li && li.label;
    if (labelObj && labelObj.name) {
      const year = (r.date && /^\d{4}/.test(r.date)) ? r.date.slice(0, 4) : null;
      return { label: labelObj.name, mbid: labelObj.id || null, year };
    }
  }
  return null;
}

/** MusicBrainz's answer for ONE release (by its id, inc=labels): its first label's name, or null. @param {any} json */
function mbReleaseLabel(json) {
  const li = ((json && json["label-info"]) || []).find((x) => x && x.label && x.label.name);
  return li ? li.label.name : null;
}

/**
 * iTunes's album search answer: the label (recordLabel) of the album with the same title, else the same artist, else
 * the first; null when it names none or not a label. @param {any} json @param {string} title @param {string} artist
 * @param {(s: string) => string} normalize @param {(s: any) => boolean} notALabel
 */
function itunesLabel(json, title, artist, normalize, notALabel) {
  const results = json && json.results;
  if (!Array.isArray(results) || !results.length) return null;
  const normTitle = normalize(title);
  let match = results.find((r) => normalize((r && r.collectionName) || "") === normTitle);
  if (!match && artist) { const normArtist = normalize(artist); match = results.find((r) => normalize((r && r.artistName) || "") === normArtist); }
  if (!match) match = results[0];
  const label = match && match.recordLabel;
  return !label || notALabel(label) ? null : label;
}

module.exports = { LABEL_LINE, words, rowsOf, labelIn, qobuzSection, mbQuote, mbSearchLabel, mbReleaseLabel, itunesLabel };
