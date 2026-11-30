// @ts-check
"use strict";
/*
 * lbforyou.js — Home's ListenBrainz For You row (owner, 2026-11-30: "Add the ListenBrainz For You row to Home"), both
 * apps: the releases of SimonArnold002's ListenBrainz Fresh Releases plugin's own For You list, through the MPP's generic
 * engine (lib/apps.js), the plugin untouched.
 *
 * Its Material home shelf (`LBFForYou`, HomeExtras.pm) is NOT used: it is registered through Material's HomeExtraBase,
 * so it exists only where Material does (CLAUDE.md: a Material-only hook must be gated on Material). The plugin's own
 * menu is walked instead, as the Apps screen opens it: its top page, its folders (lib/listenbrainzfresh.js, the
 * headers), the tile lib/listenbrainzfresh.js names "For You" by its picture (never by a translated word). So each
 * release keeps its token: one the library has opens the album page (`album_offset`), any other the plugin's page for
 * it (its streaming matches), as in Apps. Kept two minutes per player (Home is visited often; the plugin's lists move
 * by the day), well inside the engine's 30-minute tokens.
 */

const TAG = "listenbrainzfreshreleases";
/** The name lib/listenbrainzfresh.js asTile gives the For You tile (by its picture). */
const FOR_YOU = "For You";
const ROWS = 40;
const KEEP_MS = 2 * 60 * 1000;

/** @param {any[]} rows @returns {any} */
const forYouOf = (rows) => (rows || []).find((r) => r.kind === "node" && r.go && r.title === FOR_YOU) || null;

/**
 * The For You releases for [pid]: { installed, title, page (the whole list's token), rows (the album tiles) }.
 * @param {{ list: Function, browse: Function }} engine @param {string} pid
 */
async function forYou(engine, pid) {
  const app = ((await engine.list(pid, false)).apps || []).find((/** @type {any} */ a) => a.tag === TAG);
  if (!app) return { installed: false, title: FOR_YOU, page: null, rows: [] };
  const top = await engine.browse(app.go, pid, 0, 100);
  let page = forYouOf(top.rows);
  for (const f of top.rows || []) {   // inside its folders (Created for You first)
    if (page) break;
    if (f.kind === "node" && f.go) page = forYouOf((await engine.browse(f.go, pid, 0, 100)).rows);
  }
  if (!page) return { installed: true, title: FOR_YOU, page: null, rows: [] };
  const m = await engine.browse(page.go, pid, 0, ROWS);
  const rows = (m.rows || []).filter((/** @type {any} */ r) => !r.line && r.kind !== "text" && (r.go || r.album)).slice(0, ROWS);
  return { installed: true, title: FOR_YOU, page: page.go, rows };
}

/**
 * GET /api/home/lbforyou?zone= — the row, or `installed:false` (no plugin: the row hides itself).
 * @param {any} app
 * @param {{ apps: () => any, player: (zone: any) => string, notConnected: (res: any) => any, log: any }} deps
 */
function mountLbForYou(app, deps) {
  /** @type {Map<string, { engine: any, at: number, value: any }>} */
  const kept = new Map();
  app.get("/api/home/lbforyou", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const engine = deps.apps();
    if (!engine) return deps.notConnected(res);
    const pid = deps.player(req.query.zone);
    const k = kept.get(pid);
    if (k && k.engine === engine && Date.now() - k.at < KEEP_MS) return res.json(k.value);
    try {
      const value = await forYou(engine, pid);
      kept.set(pid, { engine, at: Date.now(), value });
      res.json(value);
    } catch (e) {
      deps.log.debug("lbforyou:", e && /** @type {any} */ (e).message);
      res.status(503).json({ error: "ListenBrainz Fresh Releases didn’t answer", unavailable: true });
    }
  });
}

module.exports = { mountLbForYou, forYou, FOR_YOU };
