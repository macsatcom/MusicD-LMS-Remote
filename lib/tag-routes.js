// @ts-check
"use strict";
/*
 * tag-routes.js — Mallard's own tags over HTTP (lib/tags.js; bug-list item 83). The plugin answers the same paths and
 * shapes (lms-plugin/MallardHelper/ApiTags.pm). An album is named by its library offset; a copy that isn't the album's
 * main tile (item 64) is tagged as its main, which is what the Library shows and its Focus reads.
 *   GET  /api/tags                  { tags: [{ name, count }] }
 *   GET  /api/tags/album?offset=N   { tags: [names], all: [{ name, count }] }
 *   POST /api/tags/set              { offsets: [N…] | view: {…}, add: [names], remove: [names] } → { ok, count, tags: [{ name, count }] }
 *                                   (view: a Library view's query, as /api/library/albums takes it — every album it shows,
 *                                   loaded or not: an album grid's ⋯ Tags… for the whole page, item 155)
 *   POST /api/tags/rename           { from, to } → { ok, tags }
 *   POST /api/tags/delete           { name } → { ok, tags }
 */
const T = require("./tags");

/**
 * @param {any} app
 * @param {{ tags: ReturnType<typeof import("./tags")>, index: () => any, ensureIndex: () => any, keyFor: (t: any, a: any) => string|null, view?: (q: any) => any[] }} deps
 */
function mountTags(app, deps) {
  const t = deps.tags;
  /** The album's main record for offset [o], or null. @param {any} o */
  const recordOf = (o) => {
    const ix = deps.index(), n = Number(o);
    if (!ix || !ix.byOffset || !Number.isFinite(n)) return null;
    const rec = ix.byOffset.get(n);
    if (!rec) return null;
    return rec.versionOf !== undefined ? (ix.byOffset.get(rec.versionOf) || rec) : rec;
  };
  /** @param {any} res @param {any} e */
  const fail = (res, e) => res.status(500).json({ error: /** @type {Error} */ (e).message });

  app.get("/api/tags", (/** @type {any} */ req, /** @type {any} */ res) => res.json({ tags: t.list() }));
  app.get("/api/tags/album", async (/** @type {any} */ req, /** @type {any} */ res) => {
    try {
      await deps.ensureIndex();
      const rec = recordOf(req.query.offset);
      if (!rec) return res.status(404).json({ error: "Unknown album" });
      res.json({ tags: t.of(deps.keyFor(rec.title, rec.subtitle)).slice(), all: t.list() });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/tags/set", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const b = req.body || {};
    const byView = b.view && typeof b.view === "object" && !Array.isArray(b.view) && deps.view;
    let offsets = Array.isArray(b.offsets) ? b.offsets : (b.offset != null ? [b.offset] : []);
    if (!offsets.length && !byView) return res.status(400).json({ error: "offsets required" });
    if (!T.nameList(b.add).length && !T.nameList(b.remove).length) return res.status(400).json({ error: "add or remove required" });
    try {
      await deps.ensureIndex();
      if (byView) offsets = (/** @type {any} */ (deps.view)(b.view) || []).map((/** @type {any} */ r) => r.offset);
      const items = [], seen = new Set();
      for (const o of offsets) {
        const rec = recordOf(o), key = rec && deps.keyFor(rec.title, rec.subtitle);
        if (key && !seen.has(key)) { seen.add(key); items.push({ key, title: rec.title || "", artist: rec.subtitle || "" }); }
      }
      if (!items.length) return res.status(404).json({ error: "Those albums aren't in the library now" });
      t.set(items, b.add, b.remove);
      res.json({ ok: true, count: items.length, tags: t.list() });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/tags/rename", (/** @type {any} */ req, /** @type {any} */ res) => {
    const b = req.body || {};
    if (!T.clean(b.from) || !T.clean(b.to)) return res.status(400).json({ error: "from and to required" });
    try { t.rename(b.from, b.to); res.json({ ok: true, tags: t.list() }); } catch (e) { fail(res, e); }
  });
  app.post("/api/tags/delete", (/** @type {any} */ req, /** @type {any} */ res) => {
    const b = req.body || {};
    if (!T.clean(b.name)) return res.status(400).json({ error: "name required" });
    try { t.remove(b.name); res.json({ ok: true, tags: t.list() }); } catch (e) { fail(res, e); }
  });
}

module.exports = { mountTags };
