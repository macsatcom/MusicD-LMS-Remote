// @ts-check
"use strict";
/*
 * smartpickalbum.js — a Smart Pick's own album page (owner, bug-list item 29: "a pick played rather than added, and
 * then opened, has no way to add it"). GET /api/smart-picks/album?artist=&album= finds the pick in its service's
 * catalogue again (the same search /api/smart-picks/play and …/add use, smartResolveRow: LMS's Qobuz plugin hands out no
 * lasting album ids) and answers it as the Qobuz browser's album row: a token for its tracks and actions, its cover, and
 * the library's own album when the library has it. Both apps open that as the album page they already have for a Qobuz
 * album (web app.js's qobuz-mode modal, Mallard's QobuzScreen through QobuzOpen), where ⊕ adds it to the Qobuz library.
 */

/**
 * @param {any} app
 * @param {{ ready: (res: any) => Promise<boolean>, player: () => string|null, resolve: (pid: string, artist: string, album: string) => Promise<any>,
 *   put: (play: any, add: any, favItemId: any) => string, imageKey: (img: any) => string|null, inLibrary: (title: string, artist: string) => any }} deps
 */
function mountSmartPickAlbum(app, deps) {
  app.get("/api/smart-picks/album", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!await deps.ready(res)) return;
    const pid = deps.player();
    if (!pid) return res.status(503).json({ error: "No player available" });
    const artist = String(req.query.artist || "").trim(), album = String(req.query.album || "").trim();
    if (!artist || !album) return res.status(400).json({ error: "artist and album required" });
    try {
      const row = await deps.resolve(pid, artist, album);
      if (!row || !row.play) return res.status(404).json({ error: "Couldn’t find that album on Qobuz any more" });
      res.json({ album: { kind: "album", token: deps.put(row.play, row.add, row.favItemId), title: row.title, subtitle: row.artist, source: "qobuz",
        image_key: deps.imageKey(row.image), can_queue: !!row.add, can_favorite: row.favItemId != null, ...deps.inLibrary(row.title, row.artist) } });
    } catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });
}

module.exports = { mountSmartPickAlbum };
