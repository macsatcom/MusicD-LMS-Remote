// @ts-check
"use strict";
/*
 * smartpicks-routes.js — Smart Picks' Rebuild and Tune (lib/smarttune.js, Rouen's lib/routes/smart-picks-actions.js):
 *
 *   POST /api/smart-picks/rebuild       today's set discarded and chosen again; asked while a build runs, done once it
 *                                       ends (it used to be dropped: the day deleted and nothing built)
 *   GET  /api/smart-picks/tune          { tune, states, genres, decades, windows, adventures }; with ?names=["A","B"]
 *                                       (a pick's starting artists) each one's More / Never as the server matches
 *                                       names ("The Beatles" is "Beatles"), so a client never guesses
 *   POST /api/smart-picks/tune          { tune } — the whole Tune, checked before any of it is taken, saved, and
 *                                       today's picks rebuilt
 *   POST /api/smart-picks/tune/artist   { name, as: "more" | "never" | "none", names? } — one artist, from a pick's
 *                                       Tune; saved and rebuilt the same way
 *   GET  /api/smart-picks/why           { why }: Why these picks (Rouen's), the last build's seeds by genre with their
 *                                       scores and what they came from, the next in line, the Tune it was built with
 *                                       (lib/smartseeds.js whyOf); null before the first build that keeps one
 *
 * A rebuild a Tune change asks for favourites nothing in the streaming account, whatever Add picks automatically says
 * (Rouen's "Show, don't add"). Both apps draw the sheet: the web's public/smart-picks-tune.js, Mallard's SmartTune.kt.
 */

const { parseTune, withArtist, WINDOW_LABELS, ADVENTURE_LABELS } = require("./smarttune");

/**
 * @param {any} app
 * @param {{ connected: () => boolean, notConnected: (res: any) => void, rebuild: (tuned: boolean) => { ok: boolean, building: boolean },
 *   tune: () => import("./smarttune").Tune, saveTune: (t: import("./smarttune").Tune) => void, canon: (name: string) => string,
 *   listened: () => Promise<{ genres: Array<{ name: string, share: number }>, decades: Array<{ name: string, share: number }> }>,
 *   why?: () => any }} d
 */
function mountSmartPicksRoutes(app, d) {
  app.post("/api/smart-picks/rebuild", (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!d.connected()) return d.notConnected(res);
    try { res.json(d.rebuild(false)); }
    catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });

  app.get("/api/smart-picks/why", (/** @type {any} */ req, /** @type {any} */ res) => {
    res.set && res.set("Cache-Control", "no-store");
    res.json({ why: (d.why && d.why()) || null });
  });

  /** What the Tune sheet shows. @param {unknown} [names] */
  const view = async (names) => {
    const t = d.tune();
    const l = await d.listened();
    /** @type {Record<string, string>} */
    const states = {};
    for (const n of Array.isArray(names) ? names.slice(0, 20) : []) {
      const c = typeof n === "string" ? d.canon(n) : "";
      if (c) states[n] = t.more.some((a) => a.canon === c) ? "more" : t.never.some((a) => a.canon === c) ? "never" : "none";
    }
    return { tune: { window: t.window, adventure: t.adventure, genres: t.genres, decades: t.decades,
      more: t.more.map((a) => a.name), never: t.never.map((a) => a.name) }, states,
    genres: l.genres, decades: l.decades, windows: WINDOW_LABELS, adventures: ADVENTURE_LABELS };
  };

  app.get("/api/smart-picks/tune", async (/** @type {any} */ req, /** @type {any} */ res) => {
    let names;
    try { names = req.query && req.query.names ? JSON.parse(String(req.query.names)) : null; }
    catch { return res.status(400).json({ error: "names must be a JSON list" }); }
    try { res.json(await view(names)); }
    catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });

  /** Saved, then today's picks rebuilt (when connected). @param {any} res @param {import("./smarttune").Tune} t @param {unknown} [names] */
  const apply = async (res, t, names) => {
    try { d.saveTune(t); } catch (e) { return res.status(500).json({ error: "Tune couldn't be saved: " + /** @type {Error} */ (e).message }); }
    let rebuilt;
    try { rebuilt = d.connected() ? d.rebuild(true) : null; }
    catch (e) { return res.status(500).json({ error: "Saved, but today's picks couldn't be rebuilt: " + /** @type {Error} */ (e).message }); }
    res.json(Object.assign(await view(names), { ok: true, rebuilding: !!(rebuilt && rebuilt.building),
      note: !rebuilt ? "Saved. Today's picks are rebuilt once the server reaches Lyrion again."
        : !rebuilt.building ? "Saved. Smart Picks is switched off, so nothing is rebuilt until it is on." : null }));
  };

  app.post("/api/smart-picks/tune", async (/** @type {any} */ req, /** @type {any} */ res) => {
    /** @type {import("./smarttune").Tune} */
    let t;
    try { t = parseTune((req.body || {}).tune || {}, d.canon); }
    catch (e) { return res.status(400).json({ error: /** @type {Error} */ (e).message }); }
    await apply(res, t);
  });

  app.post("/api/smart-picks/tune/artist", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const body = req.body || {};
    /** @type {import("./smarttune").Tune} */
    let t;
    try { t = withArtist(d.tune(), String(body.name || ""), String(body.as || ""), d.canon); }
    catch (e) { return res.status(400).json({ error: /** @type {Error} */ (e).message }); }
    await apply(res, t, body.names);
  });
}

module.exports = { mountSmartPicksRoutes };
