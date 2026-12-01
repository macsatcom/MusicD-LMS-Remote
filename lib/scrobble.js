// @ts-check
"use strict";
// WHEN A TRACK COUNTS AS PLAYED (the play log, lib/plays.js): one status read for one player at a time, as the server's
// 2.5 s poll and Lyrion's pushes see it. A track counts ONCE per listen, when it has played 30 s and either half its length
// or 4 minutes (the sibling Roon build's threshold). LMS's `time` is the true elapsed position, so no seek arithmetic.
// The plugin's Plays.pm holds the same rule (lib/plugin-parity-smart.test.js). Change one, change both.

/**
 * One status read: the player's next state (null: nothing playing) and the play to record (or null).
 * @param {{ key: string, recorded: boolean, track: string, artist: string, album: string, duration: number }|null|undefined} prev
 * @param {any} st the player's status (lib/lms.js statusState)
 */
function scrobbleStep(prev, st) {
  const t = st && st.track;
  if (!st || !st.playing || !t || !t.title) return { next: null, play: null };
  const key = (t.title || "") + "|" + (t.artist || "") + "|" + (t.album || "");
  const cur = prev && prev.key === key ? prev
    : { key, recorded: false, track: t.title, artist: t.artist, album: t.album, duration: st.duration || t.duration || 0 };
  if (cur.recorded) return { next: cur, play: null };
  const elapsed = st.time || 0, duration = st.duration || cur.duration || 0;
  if (elapsed >= 30 && (elapsed >= duration * 0.5 || elapsed >= 240)) {
    return { next: { ...cur, recorded: true }, play: { album: cur.album, artist: cur.artist, track: cur.track, duration } };
  }
  return { next: cur, play: null };
}

module.exports = { scrobbleStep };
