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
 * ARTISTS AND TRACKS (item 156, Roon's): an artist by name, a track by its album's offset and its place there (its key
 * is the album's own, a copy's tracks its own: lib/tags.js trackKeys).
 *   GET  /api/tags/artist?name=X    { tags: [names], all }
 *   GET  /api/tags/tracks?offset=N  { tracks: [[names] for each place], all }
 *   POST /api/tags/set              … or { artists: [names] } or { tracks: [{ offset, index }] }, add, remove
 *   GET  /api/tags/page?name=X      { name, albums: [album rows], album_count, artists: [{ name, albumCount, image_key }],
 *                                   tracks: [{ offset, index, title, artist, album, image_key, length }], missing }
 *   POST /api/tags/play             { name, from, one, kind, zone_or_output_id } → the tag's tracks from [from] (one: that one)
 */
const T = require("./tags");

const KIND_TO_MODE = /** @type {Record<string, string>} */ ({ play_now: "now", play_next: "next", queue: "queue" });
const PAGE_ALBUMS = 200;

/**
 * @param {any} app
 * @param {{ tags: ReturnType<typeof import("./tags")>, index: () => any, ensureIndex: () => any, keyFor: (t: any, a: any) => string|null,
 *   view?: (q: any) => any[], albumOut?: (r: any) => any, tracksFor?: (r: any) => Promise<any[]>,
 *   play?: (zone: string, ids: string[], mode: string) => Promise<any>, connected?: () => boolean }} deps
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
  /** Every record by its album key (a copy by its own: its tracks are its own). @param {any} ix */
  const byKey = (ix) => {
    /** @type {Map<string, any>} */ const m = new Map();
    for (const r of (ix && ix.records) || []) { const k = deps.keyFor(r.title, r.subtitle); if (k && !m.has(k)) m.set(k, r); }
    return m;
  };
  /** [rec]'s tracks, each with its place and its key. @param {any} rec */
  const keyed = async (rec) => {
    const ts = deps.tracksFor ? await deps.tracksFor(rec) : [];
    const keys = T.trackKeys(deps.keyFor(rec.title, rec.subtitle), ts.map((/** @type {any} */ x) => x.title));
    return ts.map((/** @type {any} */ x, /** @type {number} */ i) => ({ t: x, index: i, key: keys[i] }));
  };
  /** The tracks tagged [name] the library has now, album by album as first tagged, each album's in its order; and how many it hasn't. @param {any} name */
  const tagTracks = async (name) => {
    const n = T.clean(name).toLowerCase(), ix = deps.index(), recs = byKey(ix);
    /** @type {Map<string, Set<string>>} */ const want = new Map();
    let total = 0;
    for (const r of t.doc().tracks) {
      if (!r.tags.some((/** @type {string} */ x) => x.toLowerCase() === n)) continue;
      total++;
      const ak = r.key.split("\u0001")[0];
      if (!want.has(ak)) want.set(ak, new Set());
      /** @type {Set<string>} */ (want.get(ak)).add(r.key);
    }
    const out = [];
    for (const [ak, keys] of want) {
      const rec = recs.get(ak);
      if (!rec) continue;
      for (const k of await keyed(rec)) {
        if (!keys.has(k.key)) continue;
        out.push({ id: k.t.id, offset: rec.offset, index: k.index, title: k.t.title || "", artist: k.t.artist || rec.subtitle || "", album: rec.title || "",
          image_key: rec.image_key || null, length: Number.isFinite(k.t.duration) && k.t.duration > 0 ? k.t.duration : undefined });
      }
    }
    return { tracks: out, missing: total - out.length };
  };
  /** The tagged artists [name] wears, each with how many albums the library has of them and its first cover. @param {any} name */
  const tagArtists = (name) => {
    const n = T.clean(name).toLowerCase(), ix = deps.index();
    const rows = t.doc().artists.filter((r) => r.tags.some((/** @type {string} */ x) => x.toLowerCase() === n));
    /** @type {Map<string, { count: number, image: string|null }>} */ const found = new Map(rows.map((r) => [r.key, { count: 0, image: null }]));
    for (const rec of (ix && (ix.shown || ix.records)) || []) {
      const seen = new Set();
      for (const a of rec.artistNames || []) {
        const k = T.artistKeyOf(a.name), f = found.get(k);
        if (!f || seen.has(k)) continue;
        seen.add(k); f.count++;
        if (!f.image && rec.image_key) f.image = rec.image_key;
      }
    }
    return rows.map((r) => { const f = /** @type {any} */ (found.get(r.key)); return { name: r.name, albumCount: f.count, image_key: f.image }; })
      .sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0));
  };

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
    const artists = Array.isArray(b.artists) ? b.artists : null, tracks = Array.isArray(b.tracks) ? b.tracks : null;
    if (!offsets.length && !byView && !(artists && artists.length) && !(tracks && tracks.length)) return res.status(400).json({ error: "offsets required" });
    if (!T.nameList(b.add).length && !T.nameList(b.remove).length) return res.status(400).json({ error: "add or remove required" });
    try {
      if (artists && artists.length) {
        const items = [], seen = new Set();
        for (const a of artists) {
          const name = String(a == null ? "" : a).replace(/\s+/g, " ").trim(), key = T.artistKeyOf(name);
          if (key && !seen.has(key)) { seen.add(key); items.push({ key, name }); }
        }
        if (!items.length) return res.status(400).json({ error: "artists required" });
        t.set(items, b.add, b.remove, "artists");
        return res.json({ ok: true, count: items.length, tags: t.list() });
      }
      await deps.ensureIndex();
      if (tracks && tracks.length) {
        const ix = deps.index(), items = [], seen = new Set();
        /** @type {Map<number, number[]>} */ const byAlbum = new Map();
        for (const x of tracks) {
          if (!x || !Number.isFinite(Number(x.offset)) || !Number.isInteger(x.index) || x.index < 0) continue;
          const o = Number(x.offset);
          if (!byAlbum.has(o)) byAlbum.set(o, []);
          /** @type {number[]} */ (byAlbum.get(o)).push(x.index);
        }
        for (const [o, places] of byAlbum) {
          const rec = ix && ix.byOffset && ix.byOffset.get(o);
          if (!rec) continue;
          const ks = await keyed(rec);
          for (const i of places) {
            const k = ks[i];
            if (!k || !k.key || seen.has(k.key)) continue;
            seen.add(k.key);
            items.push({ key: k.key, title: k.t.title || "", artist: k.t.artist || "", album: rec.title || "", albumArtist: rec.subtitle || "" });
          }
        }
        if (!items.length) return res.status(404).json({ error: "Those tracks aren't in the library now" });
        t.set(items, b.add, b.remove, "tracks");
        return res.json({ ok: true, count: items.length, tags: t.list() });
      }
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
  app.get("/api/tags/artist", (/** @type {any} */ req, /** @type {any} */ res) => {
    const key = T.artistKeyOf(req.query.name);
    if (!key) return res.status(400).json({ error: "name required" });
    res.json({ tags: T.tagsOf(t.doc().artists, key), all: t.list() });
  });
  app.get("/api/tags/tracks", async (/** @type {any} */ req, /** @type {any} */ res) => {
    try {
      await deps.ensureIndex();
      const ix = deps.index(), rec = ix && ix.byOffset && ix.byOffset.get(Number(req.query.offset));
      if (!rec) return res.status(404).json({ error: "Unknown album" });
      const rows = t.doc().tracks;
      res.json({ tracks: (await keyed(rec)).map((k) => T.tagsOf(rows, k.key)), all: t.list() });
    } catch (e) { fail(res, e); }
  });
  app.get("/api/tags/page", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const name = T.clean(req.query.name);
    if (!name) return res.status(400).json({ error: "name required" });
    try {
      await deps.ensureIndex();
      const known = t.list().find((x) => x.name.toLowerCase() === name.toLowerCase());
      const albums = deps.view ? deps.view({ sort: "album", dir: "asc", tag: [known ? known.name : name] }) || [] : [];
      const { tracks, missing } = await tagTracks(name);
      res.json({ name: known ? known.name : name, albums: albums.slice(0, PAGE_ALBUMS).map((r) => (deps.albumOut ? deps.albumOut(r) : r)), album_count: albums.length,
        artists: tagArtists(name), tracks: tracks.map(({ id, ...rest }) => rest), missing });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/tags/play", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const b = req.body || {};
    if (deps.connected && !deps.connected()) return res.status(503).json({ error: "Not connected to LMS" });
    if (!T.clean(b.name)) return res.status(400).json({ error: "name required" });
    if (!b.zone_or_output_id) return res.status(400).json({ error: "zone_or_output_id required" });
    const mode = KIND_TO_MODE[b.kind];
    if (!mode) return res.status(400).json({ error: "kind must be play_now, queue or play_next" });
    const from = Number.isInteger(b.from) && b.from > 0 ? b.from : 0;
    try {
      await deps.ensureIndex();
      const { tracks } = await tagTracks(b.name);
      const pick = b.one ? tracks.slice(from, from + 1) : tracks.slice(from);
      if (!pick.length || !deps.play) return res.status(409).json({ error: "None of those tracks is in the library now" });
      await deps.play(b.zone_or_output_id, pick.map((x) => x.id), mode);
      res.json({ ok: true, action: b.kind, played: pick.length });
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
