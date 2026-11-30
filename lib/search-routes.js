// @ts-check
"use strict";
/*
 * search-routes.js — the apps' part of one search for everything (owner, bug-list item 55; lib/appsearch.js finds and
 * runs each app's own search). Both apps ask the library as before (/api/search, at once), then:
 *   GET /api/search/apps?zone=            the apps that may be searched for this room's player (each asked on its own,
 *                                         so a slow plugin never holds the library or another app up)
 *   GET /api/search/app?tag=&q=&zone=     one app's answer: { tag, name, menu, albums } (albums: the album folder its
 *                                         answer holds, peeked), { none: true } (it has no search), or 504 { timed_out }
 * Every row is the engine's (tokens, kinds, album pages), drawn with the Apps screen's own rows and tiles.
 */
const { makeAppSearch } = require("./appsearch");

const DEADLINE_MS = 12 * 1000;

/**
 * @param {any} app
 * @param {{ engine: () => any, player: (zone: any) => string|null, notConnected: (res: any) => any, log: any, skip?: Set<string> }} deps
 * @returns {ReturnType<typeof makeAppSearch>}
 */
function mountAppSearch(app, deps) {
  const s = makeAppSearch({ engine: deps.engine, log: deps.log, skip: deps.skip });

  app.get("/api/search/apps", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.engine()) return deps.notConnected(res);
    const pid = deps.player(req.query.zone);
    if (!pid) return res.json({ apps: [] });   // every plugin's search is a player's
    try { res.json({ apps: await s.apps(pid) }); } catch (e) { res.status(503).json({ error: "Lyrion didn’t answer", apps: [] }); }
  });

  app.get("/api/search/app", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.engine()) return deps.notConnected(res);
    const tag = String(req.query.tag || ""), q = String(req.query.q || "").trim();
    if (!tag || !q) return res.status(400).json({ error: "tag and q required" });
    const pid = deps.player(req.query.zone);
    if (!pid) return res.json({ tag, none: true });
    let timer = /** @type {any} */ (null);
    const late = new Promise((resolve) => { timer = setTimeout(() => resolve(null), DEADLINE_MS); });
    try {
      const r = await Promise.race([s.search(tag, q, pid), late]);
      if (r === null) return res.status(504).json({ tag, timed_out: true, error: "It didn’t answer in time" });
      res.json(r);
    } catch (e) {
      const err = /** @type {any} */ (e);
      deps.log.debug("search:", tag, err && err.message);
      res.status(err && err.status && err.status < 500 ? err.status : 503).json({ tag, error: (err && err.message) || "It didn’t answer" });
    } finally { clearTimeout(timer); }
  });

  return s;
}

module.exports = { mountAppSearch, DEADLINE_MS };
