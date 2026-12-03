// @ts-check
/*
 * app-album-rules.js — a Qobuz or TIDAL album page says what the library page says (owner, 3 Dec, bug-list item 137):
 * the line under a track is its artist where it isn't the album's, never the album's own name (Qobuz writes every track
 * "Artist - Album"); each track's length comes from the service's own tracks (/api/streaming/album), by place when both
 * list as many, else by title; and the album the page shows is named to the plugin as its service library names it.
 * Mallard's core AppAlbumFacts.trackLine / lengths and ServiceLibraryRef.app are the same rules (lib/appalbumrules.test.js
 * and StreamingAlbumTest run one table): change one, change both.
 */
(function () {
  "use strict";
  /** A name as compared: lower case, its plugin marks (" (Hi-Res)", " [E]") and any "(Year)" off, letters and digits only. @param {any} s */
  const fold = (s) => String(s || "").toLowerCase().replace(/\s*(\(hi-?res\)|\[(e|ai)\]|\((19|20)\d\d\))/gi, "").replace(/[^\p{L}\p{N}]+/gu, "");

  /** The line under track [t] of [album] (title, subtitle, about_artist), or "" for none. @param {any} t @param {any} album */
  function trackLine(t, album) {
    let s = String((t && t.subtitle) || "").trim();
    const cuts = [...s.matchAll(/\s+[-–—]\s+/g)];
    const cut = cuts[cuts.length - 1];
    if (cut && cut.index != null && fold(s.slice(cut.index + cut[0].length)) === fold(album.title)) s = s.slice(0, cut.index).trim();
    if (!s || fold(s) === fold(album.about_artist || album.subtitle)) return "";
    return s;
  }

  /** "4:05", "1:02:03". @param {number} secs */
  function clock(secs) {
    const t = Math.floor(Math.max(0, secs)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
    return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
  }

  /** Each row's length, from the service's [tracks] ({ title, duration }); null where unknown. @param {any[]} rows @param {any[]} tracks */
  function lengths(rows, tracks) {
    const playing = rows.filter((r) => r.kind === "playable").length;
    /** @type {Map<string, any[]>} */ const byTitle = new Map();
    for (const t of tracks) { const k = fold(t.title); if (!byTitle.has(k)) byTitle.set(k, []); /** @type {any[]} */ (byTitle.get(k)).push(t); }
    let n = 0;
    return rows.map((r) => {
      if (r.kind !== "playable") return null;
      const t = playing === tracks.length ? tracks[n] : (byTitle.get(fold(r.title)) || []).shift();
      n++;
      return t && Number(t.duration) > 0 ? clock(Number(t.duration)) : null;
    });
  }

  /** How the plugin is told which album [r] (a plugin's album row) is: its durable url, else its service, with its names; null for none. @param {any} r */
  function refOf(r) {
    const artist = String(r.subtitle || "").split(" · ")[0].trim();
    const streaming = r.service === "qobuz" || r.service === "tidal" || /^(tidal|wimp|qobuz):\/\//i.test(String(r.url || ""));
    if (!r.album_page || !streaming) return null;
    return r.url ? { url: String(r.url), title: String(r.title || ""), artist } : { service: String(r.service), title: String(r.title || ""), artist };
  }

  const rules = { trackLine, lengths, refOf, clock };
  /** @type {any} */ (globalThis).__appAlbumRules = rules;   // the page's window
  if (typeof module !== "undefined" && module.exports) module.exports = rules;
})();
