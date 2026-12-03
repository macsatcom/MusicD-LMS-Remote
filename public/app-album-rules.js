// @ts-check
/*
 * app-album-rules.js — a Qobuz or TIDAL album page says what the library page says (owner, 3 Dec, bug-list item 137):
 * the line under a track is its artist where it isn't the album's, never the album's own name (Qobuz writes every track
 * "Artist - Album"); each track's length comes from the service's own tracks (/api/streaming/album), by place when both
 * list as many, else by title; and the album the page shows is named to the plugin as its service library names it.
 * A CLASSICAL ALBUM AS WORKS AND MOVEMENTS (owner, 3 Dec, item 138: "not showing movement and works"): Qobuz's plugin
 * sends one playable row per work ahead of the tracks, then a text heading "Composer: Work" over each work's movements,
 * "--------" after one; `works` sets them out as the library page's works (album-works.js), the work's own row playing it.
 * Mallard's core AppAlbumFacts / AppAlbumWorks and ServiceLibraryRef.app are the same rules (lib/appalbumrules.test.js
 * and StreamingAlbumTest run one table): change one, change both.
 */
(function () {
  "use strict";
  /** A name as compared: lower case, its plugin marks (" (Hi-Res)", " [E]") and any "(Year)" off, letters and digits only. @param {any} s */
  const fold = (s) => String(s || "").toLowerCase().replace(/\s*(\(hi-?res\)|\[(e|ai)\]|\((19|20)\d\d\))/gi, "").replace(/[^\p{L}\p{N}]+/gu, "");

  /** A list of names as its parts: "A, B & C" → A, B, C (folded). @param {any} s */
  const parts = (s) => String(s || "").split(/\s*(?:,|&|\/|;)\s*/).map(fold).filter(Boolean);

  /**
   * The line under track [t] of [album] (title, subtitle, about_artist), or "" for none: the subtitle without a trailing
   * " - <work>" ([work], its work's name) or " - <album>", and without the album's own artists.
   * @param {any} t @param {any} album @param {string|null} [work]
   */
  function trackLine(t, album, work) {
    let s = String((t && t.subtitle) || "").trim();
    for (const name of [work, album.title]) {
      if (!name) continue;
      const cuts = [...s.matchAll(/\s+[-–—]\s+/g)];
      const cut = cuts[cuts.length - 1];
      if (cut && cut.index != null && fold(s.slice(cut.index + cut[0].length)) === fold(name)) s = s.slice(0, cut.index).trim();
    }
    const artist = album.about_artist || album.subtitle;
    if (!s || fold(s) === fold(artist)) return "";
    const own = new Set(parts(artist));
    return s.split(/\s*,\s*/).filter((n) => n && !own.has(fold(n))).join(", ");
  }

  /** "4:05", "1:02:03". @param {number} secs */
  function clock(secs) {
    const t = Math.floor(Math.max(0, secs)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
    return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
  }

  /** Which of [rows] are tracks: what plays on a tap (a work's or a disc's own row doesn't), else every playable row. @param {any[]} rows */
  function trackFlags(rows) {
    const any = rows.some((r) => r.kind === "playable" && r.tap_plays);
    return rows.map((r) => r.kind === "playable" && (!!r.tap_plays || !any));
  }

  /** Each track's number, 1 up; null for a row that isn't one. @param {any[]} rows */
  function numbers(rows) { let n = 0; return trackFlags(rows).map((t) => (t ? ++n : null)); }

  /** Each track's length in seconds, from the service's [tracks] ({ title, duration }): by place when both list as many, else by title; null where unknown. @param {any[]} rows @param {any[]} tracks */
  function seconds(rows, tracks) {
    const flags = trackFlags(rows), playing = flags.filter(Boolean).length;
    /** @type {Map<string, any[]>} */ const byTitle = new Map();
    for (const t of tracks) { const k = fold(t.title); if (!byTitle.has(k)) byTitle.set(k, []); /** @type {any[]} */ (byTitle.get(k)).push(t); }
    let n = 0;
    return rows.map((r, i) => {
      if (!flags[i]) return null;
      const t = playing === tracks.length ? tracks[n] : (byTitle.get(fold(r.title)) || []).shift();
      n++;
      return t && Number(t.duration) > 0 ? Number(t.duration) : null;
    });
  }

  /** Each row's length ("4:05"); null where unknown. @param {any[]} rows @param {any[]} tracks */
  function lengths(rows, tracks) { return seconds(rows, tracks).map((s) => (s == null ? null : clock(s))); }

  /** "Label: value", the label short and on one line: a plugin's fact about the album (item 113). */
  const FACT = /^([^:\n]{1,40}):\s+(\S.*)$/;
  /**
   * [rows] split into what the track list shows and the album's facts ([label, value]): a fact is a text row "Label: value"
   * AFTER the last track — Qobuz ends its album menu with them; a classical album's "Composer: Work" headings come before.
   * @param {any[]} rows
   */
  function split(rows) {
    const last = trackFlags(rows).lastIndexOf(true);
    const fact = (/** @type {any} */ r, /** @type {number} */ i) => i > last && r.kind === "text" && !r.play && !r.add && FACT.test(String(r.title || "").trim());
    return {
      rows: rows.filter((r, i) => r.kind === "playable" || (r.kind === "text" && !fact(r, i))),
      facts: rows.filter(fact).map((r) => { const m = /** @type {RegExpExecArray} */ (FACT.exec(String(r.title).trim())); return [m[1].trim(), m[2].trim()]; }),
    };
  }

  const SEPARATOR = /^\s*-{3,}\s*$/;
  const DISC = /^(?:disc|cd)\s*([0-9]{1,3})$/i;

  /**
   * [rows] (the page's, facts taken out) as works, or null where none: [{ disc }, { work: { title, composer, play, add,
   * insert }, tracks: [i…] }, { i, movement }] in the page's order — a heading row (text, or a work's own playable row)
   * straight over a track starts a work and the tracks after it are its movements until the next heading or a
   * "--------"; a work's own row ahead of or after the tracks, matched to its heading by name (else by order), is hidden
   * and lends the heading its play; "Disc N" is a disc's heading. Any other row stays as it is ({ i }).
   * @param {any[]} rows
   */
  function works(rows) {
    const flags = trackFlags(rows);
    if (!rows.some((r) => r.kind === "playable" && r.tap_plays)) return null;
    const first = flags.indexOf(true), last = flags.lastIndexOf(true);
    const heads = rows.map((r, i) => !flags[i] && i + 1 < rows.length && flags[i + 1] && !SEPARATOR.test(String(r.title || "")) &&
      (r.kind === "text" || r.kind === "playable"));
    if (!heads.some((h, i) => h && !DISC.test(String(rows[i].title || "").trim()))) return null;
    // the works' own rows ahead of (or after) the tracks
    const own = rows.map((r, i) => r.kind === "playable" && !flags[i] && !heads[i] && (i < first || i > last) ? i : -1).filter((i) => i >= 0);
    const headIdx = heads.map((h, i) => (h ? i : -1)).filter((i) => i >= 0);
    /** @type {Map<number, any>} */ const lends = new Map();
    for (const h of headIdx) {
      const j = own.find((o) => !lends.has(o) && fold(rows[o].title) === fold(rows[h].title));
      if (j != null) lends.set(j, rows[h]);
    }
    if (!lends.size && own.length === headIdx.length) own.forEach((o, n) => lends.set(o, rows[headIdx[n]]));
    /** @type {Map<any, any>} */ const tokens = new Map([...lends].map(([o, h]) => [h, rows[o]]));
    /** @type {any[]} */ const out = [];
    /** @type {any} */ let work = null;
    rows.forEach((r, i) => {
      if (lends.has(i)) return;
      const title = String(r.title || "").trim();
      if (heads[i]) {
        const d = DISC.exec(title);
        if (d) { out.push({ disc: Number(d[1]) }); work = null; return; }
        const by = r.kind === "playable" ? r : tokens.get(r) || {};
        work = { work: { title, composer: null, play: by.play || null, add: by.add || null, insert: by.insert || null }, tracks: [] };
        out.push(work);
        return;
      }
      if (SEPARATOR.test(title) && !flags[i]) { work = null; return; }
      if (flags[i] && work) { work.tracks.push(i); out.push({ i, movement: true }); return; }
      out.push({ i, movement: false });
    });
    // "Composer: Work" — the composer off where a movement's line ends with the work's own name, else a name before ": "
    for (const l of out) {
      if (!l.work) continue;
      const t = l.work.title;
      const tail = l.tracks.map((/** @type {number} */ i) => String(rows[i].subtitle || "")).map((s) => s.split(/\s+[-–—]\s+/).pop() || "")
        .find((x) => x && t.length > x.length + 2 && fold(t.slice(t.length - x.length)) === fold(x) && /:\s*$/.test(t.slice(0, t.length - x.length)));
      const m = tail ? [t, t.slice(0, t.length - tail.length).replace(/:\s*$/, ""), tail] : /^([^:0-9]{2,60}):\s+(.+)$/.exec(t);
      if (m) { l.work.composer = m[1].trim(); l.work.title = m[2].trim(); l.work.full = t; }
    }
    return out;
  }

  /** How the plugin is told which album [r] (a plugin's album row) is: its durable url, else its service, with its names; null for none. @param {any} r */
  function refOf(r) {
    const artist = String(r.subtitle || "").split(" · ")[0].trim();
    const streaming = r.service === "qobuz" || r.service === "tidal" || /^(tidal|wimp|qobuz):\/\//i.test(String(r.url || ""));
    if (!r.album_page || !streaming) return null;
    return r.url ? { url: String(r.url), title: String(r.title || ""), artist } : { service: String(r.service), title: String(r.title || ""), artist };
  }

  const rules = { trackLine, lengths, seconds, numbers, trackFlags, split, works, refOf, clock };
  /** @type {any} */ (globalThis).__appAlbumRules = rules;   // the page's window
  if (typeof module !== "undefined" && module.exports) module.exports = rules;
})();
