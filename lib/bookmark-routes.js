// @ts-check
"use strict";
/*
 * bookmark-routes.js — the Library's bookmarks over HTTP (lib/bookmarks.js; bug-list item 82). The plugin answers the
 * same paths and shapes (lms-plugin/MallardHelper/ApiBookmarks.pm).
 *   GET  /api/bookmarks          { bookmarks: [{ id, name, view, at }], max }
 *   POST /api/bookmarks          { id?, name, view } → { ok, bookmark }: made, renamed/changed (id), or saved over (name)
 *   POST /api/bookmarks/delete   { id } → { ok } (404 when there is none)
 */

/**
 * @param {any} app
 * @param {{ bookmarks: ReturnType<typeof import("./bookmarks")> }} deps
 */
function mountBookmarks(app, deps) {
  const b = deps.bookmarks;
  app.get("/api/bookmarks", (/** @type {any} */ req, /** @type {any} */ res) => res.json({ bookmarks: b.list(), max: b.MAX }));
  app.post("/api/bookmarks", (/** @type {any} */ req, /** @type {any} */ res) => {
    const { id, name, view } = req.body || {};
    if (!String(name == null ? "" : name).trim()) return res.status(400).json({ error: "name required" });
    try {
      const rec = b.put({ id, name, view });
      if (!rec) return res.status(409).json({ error: "You can have at most " + b.MAX + " bookmarks" });
      res.json({ ok: true, bookmark: rec });
    } catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });
  app.post("/api/bookmarks/delete", (/** @type {any} */ req, /** @type {any} */ res) => {
    const id = req.body && req.body.id;
    if (!id) return res.status(400).json({ error: "id required" });
    try {
      if (!b.remove(id)) return res.status(404).json({ error: "Unknown bookmark" });
      res.json({ ok: true });
    } catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });
}

module.exports = { mountBookmarks };
