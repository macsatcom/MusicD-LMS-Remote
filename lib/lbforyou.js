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
 *
 * Home's NEW RELEASES row (owner, bug-list item 39: "New Releases (which changes each Friday by the plugin's settings)")
 * is the same plugin's All Releases for THIS WEEK: everyone's releases, Monday to Sunday, the current week shown whole so
 * Friday's drop stays all weekend; how many weeks the plugin keeps is its own setting (Weeks to show, Upcoming weeks).
 * Its week row is known by its picture (Browse.pm _weekBadgeImage: allrel-this-week), never by its "W/C <date>" words;
 * while the plugin's store is still cold its All Releases tile stands in. GET /api/home/lbnew, kept as For You's.
 */

const TAG = "listenbrainzfreshreleases";
/** The name lib/listenbrainzfresh.js asTile gives the For You tile (by its picture). */
const FOR_YOU = "For You";
const ROWS = 40;
const KEEP_MS = 2 * 60 * 1000;

const isNode = (/** @type {any} */ r) => r.kind === "node" && !!r.go;
/** The feeds, each its tile: For You by the name its picture gives it (lib/listenbrainzfresh.js asTile), This Week by its picture. */
const FEEDS = {
  lbforyou: { title: FOR_YOU, is: (/** @type {any} */ r) => isNode(r) && r.title === FOR_YOU, stand: null },
  lbnew: { title: "New Releases", is: (/** @type {any} */ r) => isNode(r) && /allrel-this-week\./i.test(String(r.image_path || "")),
    stand: (/** @type {any} */ r) => isNode(r) && r.title === "All Releases" },
};

/**
 * A feed's releases for [pid]: { installed, title, page (the whole list's token), rows (the album tiles) }.
 * @param {{ list: Function, browse: Function }} engine @param {string} pid @param {"lbforyou"|"lbnew"} [which]
 */
async function forYou(engine, pid, which = "lbforyou") {
  const feed = FEEDS[which], title = feed.title;
  const app = ((await engine.list(pid, false)).apps || []).find((/** @type {any} */ a) => a.tag === TAG);
  if (!app) return { installed: false, title, page: null, rows: [] };
  const top = (await engine.browse(app.go, pid, 0, 100)).rows || [];
  /** @type {Map<string, any[]>} a folder read once per call */ const read = new Map();
  /** The first row [test] picks: on the top page, else inside its folders, read as far as needed. @param {(r: any) => boolean} test */
  const look = async (test) => {
    let hit = top.find(test);
    for (const f of top) {
      if (hit) break;
      if (!isNode(f)) continue;
      if (!read.has(f.go)) read.set(f.go, (await engine.browse(f.go, pid, 0, 100)).rows || []);
      hit = /** @type {any[]} */ (read.get(f.go)).find(test);
    }
    return hit || null;
  };
  const page = (await look(feed.is)) || (feed.stand ? await look(feed.stand) : null);
  if (!page) return { installed: true, title, page: null, rows: [] };
  const m = await engine.browse(page.go, pid, 0, ROWS);
  const rows = (m.rows || []).filter((/** @type {any} */ r) => !r.line && r.kind !== "text" && (r.go || r.album)).slice(0, ROWS);
  return { installed: true, title, page: page.go, rows };
}

/**
 * GET /api/home/lbforyou?zone= — the row, or `installed:false` (no plugin: the row hides itself).
 * @param {any} app
 * @param {{ apps: () => any, player: (zone: any) => string, notConnected: (res: any) => any, log: any }} deps
 */
function mountLbForYou(app, deps) {
  /** @type {Map<string, { engine: any, at: number, value: any }>} */
  const kept = new Map();
  for (const which of /** @type {Array<"lbforyou"|"lbnew">} */ (["lbforyou", "lbnew"])) app.get("/api/home/" + which, async (/** @type {any} */ req, /** @type {any} */ res) => {
    const engine = deps.apps();
    if (!engine) return deps.notConnected(res);
    const pid = deps.player(req.query.zone);
    const k = kept.get(which + "|" + pid);
    if (k && k.engine === engine && Date.now() - k.at < KEEP_MS) return res.json(k.value);
    try {
      const value = await forYou(engine, pid, which);
      kept.set(which + "|" + pid, { engine, at: Date.now(), value });
      res.json(value);
    } catch (e) {
      deps.log.debug("lbforyou:", e && /** @type {any} */ (e).message);
      res.status(503).json({ error: "ListenBrainz Fresh Releases didn’t answer", unavailable: true });
    }
  });
}

module.exports = { mountLbForYou, forYou, FOR_YOU, FEEDS };
