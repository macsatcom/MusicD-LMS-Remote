// @ts-check
"use strict";
/*
 * Listen Later (SimonArnold002's LMS plugin, owner request: its user functions in both apps, natively). The plugin keeps
 * three lists (Listen Later, Wish List, Played) in its own database and has no read API yet, but it registers real CLI
 * verbs, needing no player (Plugin.pm addDispatch, [needClient 0]): `listenlater add|move|remove`. Its lists already
 * show and play through the generic apps engine; this adds what that cannot: "Add to Listen Later / Wish List" from an
 * album page.
 *
 *   GET  /api/listenlater         { installed }  (LMS's own `can listenlater add ?`, cached a minute)
 *   POST /api/listenlater/add     { offset, list: "later"|"wishlist" } → { ok, list } | 409 { error } (the plugin refused)
 *
 * An add names the album by its LMS album id (source:library albumid:<id>), as the plugin's own album menu does, so it
 * replays the album the library holds; a merged album by its first part. Artist and title are the ones LMS scanned
 * (origArtist/origTitle), not an owner's edit, so the plugin's list says what LMS says.
 */

/** @typedef {{ request: (pid: string, words: any[]) => Promise<any> }} Lms */

const LISTS = { later: "Listen Later", wishlist: "Wish List" };

/**
 * The plugin's `add` words for a library album [rec] on [list].
 * @param {any} rec an index record (id, partIds, origTitle/title, origArtist/artist, year)
 * @param {"later"|"wishlist"} list
 * @returns {string[]|null} null when the record has no LMS album id (nothing the plugin could replay)
 */
function addWords(rec, list) {
  const id = (Array.isArray(rec && rec.partIds) && rec.partIds.length ? rec.partIds[0] : rec && rec.id);
  if (id === undefined || id === null || !/^\d+$/.test(String(id))) return null;
  const words = ["listenlater", "add", "source:library", "albumid:" + id];
  const artist = String(rec.origArtist || rec.artist || "").trim(), album = String(rec.origTitle || rec.title || "").trim();
  if (artist) words.push("artist:" + artist);
  if (album) words.push("album:" + album);
  if (rec.year) words.push("year:" + rec.year);
  words.push("list:" + list);
  return words;
}

/**
 * @param {any} app Express app
 * @param {{ lms: () => Lms|null, notConnected: (res: any) => any, record: (offset: number) => any, log: any }} deps
 */
function mountListenLater(app, deps) {
  /** @type {{ at: number, installed: boolean }|null} */
  let known = null;
  async function installed() {
    const lms = deps.lms();
    if (!lms) return false;
    if (known && Date.now() - known.at < 60 * 1000) return known.installed;
    let yes = false;
    try { const r = await lms.request("", ["can", "listenlater", "add", "?"]); yes = Number(r && r._can) === 1; }
    catch (e) { deps.log.debug("listenlater: can failed:", /** @type {Error} */ (e).message); }
    known = { at: Date.now(), installed: yes };
    return yes;
  }

  app.get("/api/listenlater", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.lms()) return deps.notConnected(res);
    res.json({ installed: await installed() });
  });

  app.post("/api/listenlater/add", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const lms = deps.lms();
    if (!lms) return deps.notConnected(res);
    const b = req.body || {};
    const list = b.list === "wishlist" ? "wishlist" : "later";
    const offset = Number(b.offset);
    if (!Number.isInteger(offset)) return res.status(400).json({ error: "offset required" });
    const rec = deps.record(offset);
    if (!rec) return res.status(404).json({ error: "That album isn't in the library any more" });
    const words = addWords(rec, list);
    if (!words) return res.status(409).json({ error: "Listen Later can't save this album" });
    if (!(await installed())) return res.status(503).json({ error: "The Listen Later plugin isn't installed in LMS", unavailable: true });
    try {
      const r = await lms.request("", words);
      // count:1 saved (or already there); count:0 the plugin refused a source it can't replay
      if (r && Number(r.count) === 0) return res.status(409).json({ error: "Listen Later couldn't save this album" });
      deps.log.info(`listenlater: “${rec.title}” to ${LISTS[list]}`);
      res.json({ ok: true, list, said: "Added to " + LISTS[list] });
    } catch (e) {
      known = null;   // a closed socket: the verb may have gone with the plugin
      deps.log.warn("listenlater: add failed:", /** @type {Error} */ (e).message);
      res.status(502).json({ error: "LMS didn't take it" });
    }
  });
}

module.exports = { mountListenLater, addWords, LISTS };
