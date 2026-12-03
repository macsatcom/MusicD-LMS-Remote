// @ts-check
"use strict";
/*
 * GET /api/library/online: the streaming albums in the library, and why there may be none (v1.0.86).
 *
 * LMS's Online Music Library integration imports each service's FAVOURITE albums into the library (albums.extid
 * "qobuz:album:<id>"). With it off, or with its per-service switch off (LMS sets that to 0 for good if it once polled
 * with no account signed in), those albums exist only inside the plugin's own menus. Every pref here is read-only;
 * nothing is changed on the server. The words are composed HERE, once, so the web app and Mallard say the same thing.
 */

/**
 * The sentence for one service, and whether it describes a problem the owner can fix.
 * @param {string} name @param {number} imported @param {boolean|null} onlineOn @param {boolean|null} importEnabled
 * @returns {{ say: string, problem: boolean }}
 */
function sayFor(name, imported, onlineOn, importEnabled) {
  if (imported > 0) return { say: imported + " " + name + " album" + (imported === 1 ? "" : "s") + " in your library.", problem: false };
  if (onlineOn === false) return { problem: true, say: "LMS’s Online Music Library integration is off, so your " + name + " favourites stay inside the " + name + " plugin and never reach the library. Turn it on in LMS’s settings (Online Music Library), then rescan with Only rescan online music library." };
  if (importEnabled === false) return { problem: true, say: "LMS has " + name + " import switched off — it does that by itself if it ever looked before your " + name + " account was signed in. Turn " + name + " back on in LMS’s Online Music Library settings, then rescan with Only rescan online music library." };
  return { problem: false, say: "No " + name + " albums in your library yet. LMS imports the albums you’ve favourited in " + name + " (not every album you’ve played): rescan with Only rescan online music library to fetch them." };
}

/** The prefs read, in order: the integration's state, each service's import switch, whether purchases are left out. */
const PREFS = ["plugin.state:OnlineLibrary", "plugin.onlinelibrary:enable_PLUGIN_QOBUZ", "plugin.onlinelibrary:enable_PLUGIN_TIDAL", "plugin.qobuz:dontImportPurchases"];

/**
 * The answer (lms-plugin/MallardHelper/Services.pm is the plugin's copy, held to this one by lib/plugin-parity.test.js).
 * @param {any[]} records the index's, every copy @param {{ olState: string|null, qobuz: string|null, tidal: string|null, purchases: string|null }} prefs
 * as text, null when unset @param {any[]} list the services' @param {(tag: string) => string} label @param {number|null} builtAt
 */
function answer(records, prefs, list, label, builtAt) {
  const counts = { qobuz: 0, tidal: 0, local: 0 };
  for (const r of records) counts[r.source === "qobuz" ? "qobuz" : r.source === "tidal" ? "tidal" : "local"]++;
  /** @param {string} tag */
  const installed = (tag) => { const s = list.find((x) => x.tag === tag); return s ? !!s.installed : null; };
  const onlineOn = prefs.olState == null ? null : prefs.olState === "enabled";
  /** @param {string} tag @param {number} imported @param {string|null} importOn */
  const service = (tag, imported, importOn) => {
    const importEnabled = importOn == null ? null : importOn === "1";
    return { tag, name: label(tag), installed: installed(tag), albums: imported, import_enabled: importEnabled, ...sayFor(label(tag), imported, onlineOn, importEnabled) };
  };
  return {
    online_library: onlineOn,
    // Only services the server has (or might have: installed unknown).
    services: [service("qobuz", counts.qobuz, prefs.qobuz), service("tidal", counts.tidal, prefs.tidal)].filter((x) => x.installed !== false || x.albums > 0),
    import_purchases: prefs.purchases == null ? null : prefs.purchases !== "1",
    local_albums: counts.local,
    index_built_at: builtAt,
  };
}

/**
 * Registers the route on [app].
 * @param {any} app the Express app
 * @param {{ state: any, index: { records: any[], builtAt?: number }, notConnected: (res: any) => any,
 *   services: () => Promise<any[]>, label: (tag: string) => string }} deps
 */
function route(app, { state, index, notConnected, services, label }) {
  app.get("/api/library/online", async (req, res) => {
    if (!state.connected) return notConnected(res);
    /** @param {string} name */
    const pref = async (name) => { try { const v = await state.lms.getPref(name); return v == null || v === "" ? null : String(v); } catch (e) { return null; } };
    const [olState, qobuz, tidal, purchases] = await Promise.all(PREFS.map(pref));
    const list = await services().catch(() => []);
    res.json(answer(index.records, { olState, qobuz, tidal, purchases }, list, label, index.builtAt || null));
  });
}

/**
 * The Lyrion command a rescan choice sends (item 160), as Lyrion's own Settings → Basic sends it: "full" is `wipecache`
 * (Lyrion's "Clear library and rescan everything"; `rescan full` is a plain rescan there), the two partial scans are
 * `rescan <mode>`, anything else the everyday `rescan`. Services.pm rescanCommand is its copy.
 * @param {unknown} mode @returns {string[]}
 */
function rescanCommand(mode) {
  if (mode === "full") return ["wipecache"];
  if (mode === "playlists" || mode === "onlinelibrary") return ["rescan", mode];
  return ["rescan"];
}

module.exports = { route, sayFor, answer, PREFS, rescanCommand };
