// @ts-check
"use strict";
// THE WALL DISPLAY'S MUTED CLIP — which video is the track's (owner, bug-list item 51: keyless sources only, no YouTube):
// Dailymotion's public data API first (full videos), then iTunes music-video PREVIEWS (~30 s files). Pure: an answer in,
// the clip (or null) out; the fetching is the server's (index.js) and the plugin's (ApiDisplay.pm). The plugin's
// DisplayVideo.pm holds the same rules (lib/plugin-parity-smart.test.js). Change one, change both.
// MDR_DM_BASE / MDR_ITUNES_BASE stand in for the two services in a test.

const DM_BASE = () => process.env.MDR_DM_BASE || "https://api.dailymotion.com";
const ITUNES_BASE = () => process.env.MDR_ITUNES_BASE || "https://itunes.apple.com";

/** Art, audio, reaction and other non-video uploads, by title. */
const DM_BAD_TITLE_RE = /\b(audio|lyric|lyrics|visuali[sz]er|cover|reaction|remix|sped|slowed|8d|karaoke|instrumental|full album|teaser|trailer|interview)\b/i;

/**
 * A video's length plausible for the track: not a sub-45 s teaser, not a full album or an hour-long concert.
 * @param {number|null} videoSecs @param {number|null|undefined} trackSecs
 */
function videoDurationOk(videoSecs, trackSecs) {
  if (videoSecs == null) return true;
  if (videoSecs < 45) return false;
  if (!trackSecs) return videoSecs <= 15 * 60;
  return videoSecs <= Math.max(trackSecs * 2.5, trackSecs + 8 * 60);
}

/** @param {string} artist @param {string} track */
const dailymotionUrl = (artist, track) => DM_BASE() + "/videos?search=" + encodeURIComponent(`${artist} ${track}`) + "&fields=id,title,duration,owner.screenname,allow_embed&limit=10&sort=relevance";
/** @param {string} artist @param {string} track */
const itunesUrl = (artist, track) => ITUNES_BASE() + "/search?term=" + encodeURIComponent(`${artist} ${track}`) + "&entity=musicVideo&limit=10";

/**
 * Dailymotion's answer: the first embeddable video named for the track (its words), by the artist (title or channel),
 * not junk, a plausible length. @param {any} json @param {string} artistName @param {string} trackName
 * @param {number|null|undefined} trackSecs @param {{ artistKey: (s: string) => string, normalize: (s: string) => string }} k
 */
function dailymotionPick(json, artistName, trackName, trackSecs, k) {
  const artistK = k.artistKey(artistName);
  const trackTokens = k.normalize(trackName).split(" ").filter((t) => t.length > 2);
  for (const v of ((json && json.list) || [])) {
    if (!v || !v.id || v.allow_embed === false) continue;
    const titleN = k.normalize(v.title || "");
    const titleK = titleN.replace(/[^a-z0-9]+/g, "");
    const ownerK = k.artistKey(v["owner.screenname"] || "");
    if (DM_BAD_TITLE_RE.test(v.title || "")) continue;
    if (trackTokens.some((t) => titleN.indexOf(t) === -1)) continue;
    if (!(artistK && (titleK.indexOf(artistK) !== -1 || ownerK.indexOf(artistK) !== -1))) continue;
    if (!videoDurationOk(Number(v.duration) || null, trackSecs)) continue;
    return { provider: "dailymotion", videoId: "dm:" + v.id,
      embedUrl: "https://www.dailymotion.com/embed/video/" + encodeURIComponent(v.id) + "?autoplay=1&mute=1&controls=0&queue-enable=false&api=postMessage" };
  }
  return null;
}

/**
 * iTunes's answer: the first music-video preview of the track (its name, or one starting the other) by the artist.
 * @param {any} json @param {string} artistName @param {string} trackName
 * @param {{ artistKey: (s: string) => string, normalize: (s: string) => string }} k
 */
function itunesPick(json, artistName, trackName, k) {
  const artistK = k.artistKey(artistName);
  const trackN = k.normalize(trackName);
  for (const r of ((json && json.results) || [])) {
    if (!r || !r.previewUrl) continue;
    const tn = k.normalize(r.trackName || "");
    const ak = k.artistKey(r.artistName || "");
    if (!(tn === trackN || tn.startsWith(trackN) || trackN.startsWith(tn))) continue;
    if (!(artistK && ak && (ak === artistK || ak.indexOf(artistK) !== -1 || artistK.indexOf(ak) !== -1))) continue;
    return { provider: "itunes", videoId: "it:" + (r.trackId || r.previewUrl), videoUrl: r.previewUrl };
  }
  return null;
}

module.exports = { videoDurationOk, dailymotionPick, itunesPick, dailymotionUrl, itunesUrl, DM_BAD_TITLE_RE };
