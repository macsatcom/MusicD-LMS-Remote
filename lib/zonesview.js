// @ts-check
"use strict";
/*
 * zonesview.js — what the players' answers DECIDE, apart from asking Lyrion (moved out of index.js for the plugin's port,
 * bug-list item 70): the zone list, a zone's state for Now playing and the transport bar, the queue from the playing
 * track on, and the library album Now playing's track list comes from. lms-plugin/MallardHelper/Zones.pm is the plugin's
 * copy, held to this one by lib/plugin-parity.test.js. Change one, change both.
 */
const search = require("./search");

/**
 * Which service a playing track streams from, by its address (Lyrion's qobuz://, tidal:// or wimp:// and Spotty's spotify://
 * urls): "qobuz", "tidal", "spotify", or null for a file or anything else. The apps draw its mark on the cover (items 201/202).
 * @param {any} url
 */
const trackSource = (url) => (/^qobuz:/i.test(String(url || "")) ? "qobuz" : /^(?:tidal|wimp):/i.test(String(url || "")) ? "tidal"
  : /^spotify:/i.test(String(url || "")) ? "spotify" : null);

/** A status's mode as the apps name it. @param {any} st lms.js statusState's (null: not known) */
const stateOf = (st) => (st ? (st.mode === "play" ? "playing" : st.mode === "pause" ? "paused" : "stopped") : "stopped");

/**
 * GET /api/zones: every player as a zone with its one output, by name.
 * @param {any[]} players lms.js playerRecord's @param {(id: string) => any} statusOf the player's last status (or null)
 */
function zonesOut(players, statusOf) {
  return players.map((p) => ({
    zone_id: p.id, display_name: p.name, state: stateOf(statusOf(p.id)),
    outputs: [{ output_id: p.id, display_name: p.name }], model: p.model, power: p.power, connected: p.connected,   // Audio Devices' cards
  })).sort((a, b) => a.display_name.localeCompare(b.display_name));
}

/**
 * GET /api/zone-state's zone: the transport modes as concrete values (painted from Lyrion, never guessed), the volume
 * (none at all for a player fixed at 100%: the apps then hide its control), and the playing track with its format
 * (`fmt`, turned into the quality line by lib/quality-routes.js).
 * @param {any} player @param {any} st statusState's @param {boolean} fixedVol @param {boolean} radioOn
 */
function zoneStateOut(player, st, fixedVol, radioOn) {
  const t = (st && st.track) || null;
  return {
    zone_id: player.id, display_name: player.name, state: stateOf(st),
    shuffle: st && Number.isFinite(st.shuffle) ? st.shuffle : 0,
    repeat: st && Number.isFinite(st.repeat) ? st.repeat : 0,
    radio: radioOn,
    is_play_allowed: true, is_pause_allowed: true, is_next_allowed: true, is_previous_allowed: true, is_seek_allowed: true,
    outputs: [{
      output_id: player.id, display_name: player.name, is_muted: !!(st && st.muted),
      volume: !fixedVol && st && st.volume != null ? { value: st.volume, min: 0, max: 100, step: 1, soft_limit: 100, type: "number" } : null,
    }],
    now_playing: t ? { line1: t.title || "", line2: t.artist || "", line3: t.album || "", image_key: t.coverId || null,
      length: st.duration || null, seek_position: st.time || null, fmt: t.fmt || null, source: trackSource(t.url) } : null,
  };
}

/** The played tracks the queue answers with, at most (the latest; item 253). */
const PLAYED_MAX = 100;

/** One queue row as the screens draw it. @param {any} t lms.js trackRecord + .index */
const queueRow = (t) => ({
  queue_item_id: t.index, title: t.title || "", subtitle: t.artist || "", image_key: t.coverId || null, length: t.duration || null,
  type: t.type || null, bitrate: t.bitrate || null, samplerate: t.samplerate || null, samplesize: t.samplesize || null,
  tracknum: t.trackNum || null,   // its number on its album, shown beside it as on the album page (issue #345)
});

/**
 * GET /api/queue: the playing track and what follows it; `queue_item_id` is the REAL Lyrion playlist index (play from
 * here and remove depend on it). `played` (item 253): the tracks before the playing one, which Lyrion keeps in its
 * playlist, oldest first — the latest PLAYED_MAX; none while no track is playing. @param {any[]} tracks lms.js queue's
 * (each with .index) @param {number|null} curIndex
 */
function queueOut(tracks, curIndex) {
  const from = curIndex != null ? curIndex : 0;
  return {
    cur_index: curIndex,
    items: tracks.filter((t) => t.index == null || t.index >= from).map(queueRow),
    played: curIndex == null ? [] : tracks.filter((t) => t.index != null && t.index < from).slice(-PLAYED_MAX).map(queueRow),
  };
}

/**
 * The library album the playing track [t] is on, for Now playing's track list: same album title, and the artist found in
 * the album's — never on an empty artist (radio, remote streams), which would match any same-titled album.
 * @param {any[]} records @param {any} t nowPlayingTrack's
 */
function nowPlayingRecord(records, t) {
  const na = search.normalize(t.artist), nt = search.normalize(t.album);
  return na && nt ? records.find((r) => search.normalize(r.title) === nt && search.normalize(r.subtitle).includes(na)) || null : null;
}

/** Now playing's answer when the album isn't the library's: the track's own album (service: its catalogue page). @param {any} t */
function nowPlayingFallback(t) {
  return { album: { title: t.album || "", subtitle: t.artist || "", image_key: t.coverId || null, service: /^qobuz:/i.test(t.url || "") ? "qobuz" : null }, tracks: [] };
}

/** A `syncgroups ?` answer: each group's member ids and names. @param {any} r */
function syncGroupsOf(r) {
  return (r.syncgroups_loop || []).map((/** @type {any} */ g) => ({
    members: String(g.sync_members || "").split(",").filter(Boolean),
    names: String(g.sync_member_names || "").split(",").filter(Boolean),
  }));
}

/**
 * A `dontstopthemusicsetting` menu: each provider (its key is the third word of the row's do-command) and the one ticked
 * ("0": none). No options: the plugin is off, and the apps hide the row. @param {any} r
 */
function dstmOf(r) {
  const options = [];
  let current = "0";
  for (const it of (r.item_loop || [])) {
    const cmd = it && it.actions && it.actions.do && it.actions.do.cmd;
    if (!Array.isArray(cmd) || cmd.length < 3) continue;
    const key = String(cmd[2]);
    options.push({ key, text: it.text || key });
    if (it.radio === 1 || it.radio === "1") current = key;
  }
  return { options, current };
}

/** A `playerpref <name> ?` answer's value (null: none). @param {any} r @param {string} name */
function prefOf(r, name) {
  if (r._p2 !== undefined) return r._p2;
  if (r._p3 !== undefined) return r._p3;
  return r[name] !== undefined ? r[name] : null;
}

/**
 * GET /api/lms/player/:id/settings: what the Player pane draws in one answer — a pref Lyrion doesn't have for this
 * player is null (the pane hides it), and sync names the other members of its group and every other player.
 * @param {string} id @param {{ name: any, power: any, modes: any, groups: any[], dstm: any, prefs: Record<string, any> }} got
 * @param {any[]} players
 */
function playerSettingsOut(id, got, players) {
  const prefs = {};
  for (const [k, v] of Object.entries(got.prefs)) /** @type {any} */ (prefs)[k] = v === undefined || v === null || v === "" ? null : v;
  const player = players.find((p) => p.id === id) || null;
  const myGroup = got.groups.find((g) => g.members.includes(id)) || null;
  return {
    id, name: got.name != null ? got.name : (player ? player.name : ""), model: player ? player.model : "", power: got.power, modes: got.modes, prefs, dstm: got.dstm,
    sync: { members: myGroup ? myGroup.members.filter((/** @type {string} */ m) => m !== id) : [], others: players.filter((p) => p.id !== id).map((p) => ({ id: p.id, name: p.name })) },
  };
}

module.exports = { trackSource, syncGroupsOf, dstmOf, prefOf, playerSettingsOut, zonesOut, zoneStateOut, queueOut, nowPlayingRecord, nowPlayingFallback };
