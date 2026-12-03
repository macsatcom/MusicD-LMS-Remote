// @ts-check
// A CLASSICAL ALBUM'S TRACKS AS WORKS AND MOVEMENTS (owner, 3 Dec, item 131), Mandarin's rules (Works.cs) on what Lyrion
// gives: a work with its movements under it, a one-track work its own row, the rest of the tracks as they are.
// From the tags where Lyrion has them (its WORK, tag b — Lyrion 9 keeps one for a classical track with a composer):
// consecutive tracks of a disc with the same work are one, each movement its title with the work's name taken off the
// front (Lyrion doesn't read MOVEMENTNAME). From the titles where it doesn't: consecutive tracks of a disc whose titles
// share the part before the first ": " or " - " are one work, named by that part, when the rest of each title is numbered
// (I., II., 1., No. 1) or the track names a composer — so "Symphony No. 5: I. Allegro con brio" groups and a compilation's
// "Oasis - Wonderwall" does not. The head's composers, conductor and performers come from the tracks' roles (tag A).
// The plugin's copy is Works.pm (lib/works.test.js runs both over one table): change one, change both.
const search = require("./search");

/** The genres that make an album classical for its head (Mandarin's list). */
const CLASSICAL = /classical|opera|operetta|baroque|renaissance|medieval|romantic|chamber|orchestral|symphon|concerto|choral|oratorio|lieder|early music|contemporary classical|minimalis/i;
// "Work: I. Movement", "Work - I. Movement" (a hyphen or dash with a space either side); the first such break.
const SPLIT = /^(.{2,}?)(?::\s+|\s+[-–—]\s+)(.+)$/;
const SEPARATOR = /^\s*(?::|[-–—])\s*/;
// A movement's numbering: "I.", "IV:", "1.", "2)", "No. 3", "Nr. 3".
const NUMBERED = /^(?:(?:[IVXLCivxlc]+|[0-9]{1,2})\s*[.):]\s*\S|(?:No|Nr)\.?\s*[0-9])/;

/** @param {any} v @returns {string|null} */
const blank = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
/** @param {Iterable<string>} names */
function distinct(names) {
  const seen = new Set(); /** @type {string[]} */ const out = [];
  for (const raw of names) { const n = String(raw).trim(); const k = search.artistKey(n); if (n && !seen.has(k)) { seen.add(k); out.push(n); } }
  return out;
}
// A role's names as Lyrion gives them, whole: it joins several with ", ", and "Beethoven, Ludwig van" is one composer.
/** @param {any} s @returns {string[]} */
const names = (s) => { const b = blank(s); return b ? [b] : []; };

/** The roles a Lyrion `titles` row (tags b and A) carries for grouping: its work, composer, conductor and band. @param {any} row */
function rolesOf(row) {
  return { work: blank(row.work), composer: blank(row.composer), conductor: blank(row.conductor), band: blank(row.band) };
}

/** The title with the work's name and its separator taken off the front, or null where it doesn't start so. @param {string} title @param {string} work */
function afterPrefix(title, work) {
  if (title.slice(0, work.length).toLowerCase() !== work.toLowerCase()) return null;
  const rest = title.slice(work.length).replace(SEPARATOR, "").trim();
  return rest.length > 0 && rest.length < title.length ? rest : null;
}

/** @param {any} t */
const discOf = (t) => (Number.isFinite(t._disc) ? t._disc : Number.isFinite(t.disc) ? t.disc : null);

/** The work from the title's front, shared with the track before or after on the same disc, and numbered or by a composer. @param {any[]} tracks @param {number} i */
function fromTitle(tracks, i) {
  const t = tracks[i];
  const title = t.title || "";
  const m = SPLIT.exec(title);
  if (!m) return { work: null, movement: title };
  const work = m[1].trim(), rest = m[2].trim();
  const shares = (/** @type {number} */ j) => {
    if (j < 0 || j >= tracks.length || discOf(tracks[j]) !== discOf(t)) return false;
    const n = SPLIT.exec(tracks[j].title || "");
    return !!n && n[1].trim().toLowerCase() === work.toLowerCase();
  };
  if (!shares(i - 1) && !shares(i + 1)) return { work: null, movement: title };
  if (!NUMBERED.test(rest) && !blank(t.composer)) return { work: null, movement: title };
  return { work, movement: rest };
}

/** Who performs a track: its band; without one, its own artist where that isn't the album's or its composer. @param {any} t @param {string} albumArtist */
function performersOf(t, albumArtist) {
  const list = names(t.band);
  const artist = (t.artist || "").trim();
  const key = search.artistKey(artist);
  if (!list.length && artist && key !== search.artistKey(albumArtist || "") && (!blank(t.composer) || key !== search.artistKey(t.composer))) list.push(artist);
  return distinct(list);
}

/**
 * [tracks] (tracksForRecord's, with rolesOf's fields) grouped: each group a work ({title, …, movements: [{track, title}]},
 * track = the track's place in the album's list) or a plain track (title null, one movement); and the head's names.
 * @param {any[]} tracks @param {string} albumArtist
 */
function group(tracks, albumArtist) {
  const tagged = tracks.some((t) => blank(t.work));
  /** @type {any[]} */ const groups = [];
  /** @type {string|null} */ let last = null; /** @type {number|null} */ let lastDisc = null;
  tracks.forEach((t, i) => {
    const title = t.title || "";
    const { work, movement } = tagged
      ? (blank(t.work) ? { work: blank(t.work), movement: afterPrefix(title, /** @type {string} */ (blank(t.work))) || title } : { work: null, movement: title })
      : fromTitle(tracks, i);
    const disc = discOf(t), len = Number.isFinite(t.duration) && t.duration > 0 ? t.duration : 0;
    if (work !== null && groups.length && last === work && lastDisc === disc) {
      const g = groups[groups.length - 1];
      g.movements.push({ track: i, title: movement });
      g.length += len;
      g.performers = distinct(g.performers.concat(performersOf(t, albumArtist)));
      g.composer = g.composer || blank(t.composer);
      g.conductor = g.conductor || blank(t.conductor);
    } else {
      groups.push({ title: work, composer: blank(t.composer), conductor: blank(t.conductor), performers: performersOf(t, albumArtist),
        disc, length: len, movements: [{ track: i, title: work !== null ? movement : title }] });
    }
    last = work; lastDisc = disc;
  });
  const composers = distinct(tracks.flatMap((t) => names(t.composer)));
  const conductors = distinct(tracks.flatMap((t) => names(t.conductor)));
  const performers = composers.length ? distinct(groups.flatMap((g) => g.performers)) : [];
  return { groups, composers, conductors, performers, anyWork: groups.some((g) => g.title !== null) };
}

/**
 * The album page's classical half, added to albumDetail's answer [o]: `works` when any track is in one, and — for an album
 * set out as works or with a classical genre — the head's `composers`, `conductor` and `performers` in its `album`.
 * @param {any} o @param {any[]} tracks @param {string} albumArtist @param {string[]} genres
 */
function dress(o, tracks, albumArtist, genres) {
  const r = group(tracks, albumArtist);
  const classical = r.anyWork || (genres || []).some((g) => CLASSICAL.test(String(g)));
  if (classical && r.composers.length) o.album.composers = r.composers;
  if (classical && r.conductors.length) o.album.conductor = r.conductors.join(", ");
  if (classical && r.performers.length) o.album.performers = r.performers;
  if (r.anyWork) o.works = r.groups.map((g) => ({ ...g, length: Math.round(g.length) }));
  return o;
}

module.exports = { rolesOf, group, dress, afterPrefix, CLASSICAL };
