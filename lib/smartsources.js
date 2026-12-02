// @ts-check
"use strict";
/*
 * smartsources.js — where a Smart Pick is heard, kept and saved (owner, 30 Nov, bug-list items 31 and 34).
 *
 * A pick stays DISCOVERY (an artist the library doesn't have), but is no longer Qobuz's alone: its album is found on
 * Qobuz first, then on TIDAL and any other service LMS has (Deezer, Spotify), each through the app's OWN search, run by
 * the MPP's generic engine (lib/appsearch.js) — no per-service code beyond Qobuz's older path, which keeps its favourite
 * node. The service a pick was found on is stored with it; Play, Queue, Add and its album page go back to that service.
 *
 * Adding: the auto-add switch is Off / Add to library / Add to Listen Later (Listen Later only while its plugin is in
 * LMS). "Add to library" favourites the album in its service's account (Qobuz's album menu, TIDAL's `tidal_action add`);
 * "Listen Later" hands the plugin the album by its service and names (lib/listenlater.js serviceWords). A card offers
 * Listen Later on every pick while the plugin is there — one in the library too, and whatever the switch says.
 *
 *   POST /api/smart-picks/play   { artist, album, service?, kind: "play_now"|"queue", zone_or_output_id }
 *   POST /api/smart-picks/add    { artist, album, service? }                 → { ok, service, said }
 *   POST /api/smart-picks/later  { artist, album, service?, list? }          → { ok, list, said }
 */

/** The services a pick is looked for on, in order (Qobuz first, owner). The apps' tags as LMS names them. */
const ORDER = ["qobuz", "tidal", "deezer", "spotty"];
const NAMES = { qobuz: "Qobuz", tidal: "TIDAL", deezer: "Deezer", spotty: "Spotify" };
/** Listen Later's source word for a service (its Sources.pm: Spotify's albums are "spotify", the app's tag "spotty"). */
const LATER_SOURCE = { qobuz: "qobuz", tidal: "tidal", deezer: "deezer", spotty: "spotify" };
const ADD_TO = ["off", "library", "later"];
const nameOf = (/** @type {string} */ s) => /** @type {any} */ (NAMES)[s] || s;

/**
 * The service's own album id in an engine row's favourites url (`tidal://album:<id>`, `deezer://album:<id>`…), or null.
 * @param {any} url
 */
const albumIdOf = (url) => { const m = /^[a-z]+:\/\/album:([\w-]+)/i.exec(String(url || "")); return m ? m[1] : null; };

/**
 * The auto-add setting from what is stored: `smartPicksAddTo`, else the older yes/no `smartPicksAutoAdd` (yes: library).
 * @param {any} settings @returns {"off"|"library"|"later"}
 */
function addToOf(settings) {
  const s = settings || {};
  if (ADD_TO.includes(s.smartPicksAddTo)) return s.smartPicksAddTo;
  return s.smartPicksAutoAdd === true ? "library" : "off";
}

/** A row's artist and title (the engine's album page re-splits "Album\nArtist"). @param {any} r */
const rowNames = (r) => ({ album: String(r.title || ""), artist: String(r.subtitle || "").replace(/\s*\(\d{4}\)\s*$/, "").trim() });

/*
 * WHICH ROW IS THE PICK — the rules, pure (the plugin's SmartSources.pm holds the same; lib/plugin-parity-smart.test.js).
 * [k]: { artistKey, rowArtist (Qobuz's "Artist (Year)" stripped), bare (a title normalised, its marks off) }.
 */
const match = {
  /** The build's find on Qobuz: the first row by [name] (its search is loose). @param {any[]} rows @param {string} name @param {any} k */
  qobuzResolve: (rows, name, k) => { const c = k.artistKey(name); return (rows || []).find((r) => r && r.title && k.artistKey(k.rowArtist(r.artist)) === c); },
  /** The build's find on an app: the first album row by [name]. @param {any[]} rows @param {string} name @param {any} k */
  appResolve: (rows, name, k) => { const c = k.artistKey(name); return rows.find((r) => k.artistKey(rowNames(r).artist) === c && rowNames(r).album); },
  /** A pick again on Qobuz: its artist and its album. @param {any[]} rows @param {string} artist @param {string} album @param {any} k */
  qobuzFind: (rows, artist, album, k) => (rows || []).find((r) => r && k.artistKey(k.rowArtist(r.artist)) === k.artistKey(artist) && k.bare(r.title) === k.bare(album)),
  /** A pick again on an app. @param {any[]} rows @param {string} artist @param {string} album @param {any} k */
  appFind: (rows, artist, album, k) => rows.find((r) => k.artistKey(rowNames(r).artist) === k.artistKey(artist) && k.bare(rowNames(r).album) === k.bare(album)),
  /** A pick in the helper's search by id: both names, or its title with its version. @param {any[]} found @param {string} artist @param {string} album @param {any} k */
  byId: (found, artist, album, k) => found.find((a) => k.artistKey(String(a.artist || "")) === k.artistKey(artist)
    && (k.bare(a.title) === k.bare(album) || (!!a.version && k.bare(a.title + " (" + a.version + ")") === k.bare(album)))),
  /** Whether TIDAL's album menu says it is in the library (its go `tidal_action remove|add`): true, false, or null. @param {any} r */
  tidalIn: (r) => {
    const row = ((r && r.item_loop) || []).find((/** @type {any} */ it) => it && it.actions && it.actions.go && Array.isArray(it.actions.go.cmd) && it.actions.go.cmd[0] === "tidal_action");
    const word = row ? String(row.actions.go.cmd[1]) : "";
    return word === "remove" ? true : word === "add" ? false : null;
  },
};

/**
 * @param {{ artistKey: (s: string) => string, normalize: (s: string) => string, bareTitle: (s: string) => string, log: any,
 *   lms: () => any, engine: () => any, appSearch: () => any, player: (zone?: any) => string,
 *   later: { installed: () => Promise<boolean>, serviceWords: (o: any, list: string) => string[]|null, libraryWords: (rec: any, list: string, artwork?: string|null) => string[]|null,
 *     artworkOf?: (p: any) => string|null },
 *   record: (album: string, artist: string) => any, helper?: () => any,
 *   qobuz: { usable: () => Promise<boolean>, search: (pid: string, term: string, n: number) => Promise<any[]>, rowArtist: (s: string) => string,
 *     favourite: (pid: string, node: any) => Promise<void>, run: (zone: string, action: any) => Promise<void>, keys: () => Promise<Set<string>|null>,
 *     key: (title: string, artist: string) => string } }} deps
 */
function makeSmartSources(deps) {
  const bare = (/** @type {string} */ t) => deps.normalize(deps.bareTitle(t));
  const k = { artistKey: deps.artistKey, rowArtist: deps.qobuz.rowArtist, bare };

  /** The services this player can find a pick on: Qobuz when usable, then the apps LMS lists, in ORDER. @param {string} pid */
  async function services(pid) {
    const out = [];
    if (await deps.qobuz.usable().catch(() => false)) out.push("qobuz");
    const s = deps.appSearch();
    const apps = s && pid ? await s.apps(pid).catch(() => []) : [];
    for (const tag of ORDER) if (tag !== "qobuz" && apps.some((/** @type {any} */ a) => a.tag === tag)) out.push(tag);
    return out;
  }

  /** An app's album rows for [term] (its search's album folder, or its answer when that is albums). @param {string} tag @param {string} term @param {string} pid */
  async function appAlbums(tag, term, pid) {
    const r = await deps.appSearch().search(tag, term, pid, 50);
    if (!r || r.none) return [];
    const { isAlbum } = require("./appsearch");
    return r.albums ? r.albums.rows : ((r.menu && r.menu.rows) || []).filter(isAlbum);
  }

  /**
   * An album by [name] on the first service that has one, for the build: { service, album, artist, image, image_key, url,
   * favItemId } — favItemId (Qobuz's menu node) only on the call that found it. Null when no service has the artist;
   * undefined when a service failed (not a miss: asked again on the next build).
   * @param {string} name @param {string} pid
   */
  async function resolve(name, pid) {
    let failed = false;
    for (const tag of await services(pid)) {
      try {
        if (tag === "qobuz") {
          // The plugin's search is loose: the ROW's artist must be the one asked for (its "Artist (Year)" stripped)
          const row = match.qobuzResolve(await deps.qobuz.search(pid, name, 20), name, k);
          if (row) return { service: "qobuz", album: row.title, artist: deps.qobuz.rowArtist(row.artist) || name, image: row.image || null,
            image_key: null, url: null, favItemId: row.favItemId != null ? row.favItemId : null };
        } else {
          const row = match.appResolve(await appAlbums(tag, name, pid), name, k);
          if (row) return { service: tag, ...rowNames(row), image: null, image_key: row.image_key || null, url: row.url || null, favItemId: null };
        }
      } catch (e) {
        failed = true;
        deps.log.debug(`smart picks: ${nameOf(tag)} didn't answer for ${name}:`, /** @type {Error} */ (e).message);
      }
    }
    return failed ? undefined : null;
  }

  /**
   * A pick's album again, RIGHT NOW, on its own service (a pick stores names, never a handle: Qobuz's menu nodes and the
   * engine's tokens both expire): { service, row } — Qobuz's lms row, or the engine's album row — or null.
   * @param {string} pid @param {string} artist @param {string} album @param {string} [service]
   */
  async function find(pid, artist, album, service) {
    const tag = service || "qobuz";
    if (tag === "qobuz") {
      const row = match.qobuzFind(await deps.qobuz.search(pid, artist, 20), artist, album, k);
      return row ? { service: tag, row } : null;
    }
    // the artist and album together first (the album the pick names), then the artist alone (as the build searched)
    for (const term of [artist + " " + album, artist]) {
      const row = match.appFind(await appAlbums(tag, term, pid), artist, album, k);
      if (row) return { service: tag, row };
    }
    return null;
  }

  /**
   * A pick BY ITS ID (helper 1.2.0, item 65): TIDAL's from its url, else the service's own search for "artist album"
   * matched on both names — { id, helper } — or null when the helper can't say (the menus then).
   * @param {string} pid @param {{ artist: string, album: string, service: string, url?: string|null }} p
   */
  async function byId(pid, p) {
    if (p.service !== "qobuz" && p.service !== "tidal") return null;
    /** @type {any} */ let h;
    try { h = deps.helper ? deps.helper() : null; } catch { h = null; }   // made where the Plugins routes are mounted
    if (!h || !(await h.byId())) return null;
    const fromUrl = albumIdOf(p.url);
    if (fromUrl && p.service === "tidal") return { id: fromUrl, helper: h };
    const found = await h.search(p.service, p.artist + " " + p.album, pid, 25);
    if (!found) return null;
    const hit = match.byId(found, p.artist, p.album, k);
    return hit ? { id: String(hit.id), helper: h } : null;
  }

  /**
   * Into [service]'s library (its account's favourites): Qobuz through the album menu's favourite row, a service whose
   * album carries its id (TIDAL's `tidal://album:<id>`) through `<tag>_action add`. Throws { status } when it can't.
   * @param {string} pid @param {{ service: string, row: any }} hit
   */
  async function keep(pid, hit) {
    if (hit.service === "qobuz") {
      if (hit.row.favItemId == null) throw Object.assign(new Error("Qobuz offers no way to add that album"), { status: 409 });
      return deps.qobuz.favourite(pid, hit.row.favItemId);
    }
    const id = albumIdOf(hit.row.url);
    if (hit.service !== "tidal" || !id) throw Object.assign(new Error(nameOf(hit.service) + " albums can't be added from here yet"), { status: 409 });
    await deps.lms().request(pid, ["tidal_action", "add", "type:album", "id:" + id]);
  }

  /**
   * Onto Listen Later (or its Wish List): the library's album when the library has it, else the album on its service —
   * by its id where the service gives one (TIDAL), else by names, which the plugin finds again by search when played.
   * @param {{ artist: string, album: string, service?: string, url?: string|null, image_key?: string|null }} p @param {string} list
   */
  async function later(p, list) {
    if (!(await deps.later.installed())) throw Object.assign(new Error("The Listen Later plugin isn't installed in LMS"), { status: 503 });
    const rec = deps.record(p.album, p.artist);
    const artwork = deps.later.artworkOf ? deps.later.artworkOf(p) : null;   // its cover on the plugin's rows (item 110)
    const words = rec ? deps.later.libraryWords(rec, list, artwork)
      : deps.later.serviceWords({ source: /** @type {any} */ (LATER_SOURCE)[p.service || "qobuz"], albumid: albumIdOf(p.url), artist: p.artist, album: p.album, artwork }, list);
    if (!words) throw Object.assign(new Error("Listen Later can't save this album"), { status: 409 });
    const r = await deps.lms().request("", words);
    if (r && Number(r.count) === 0) throw Object.assign(new Error("Listen Later couldn't save this album"), { status: 409 });
  }

  /**
   * The build's auto-add for a pick it just found ([alb] from resolve): into its library, or onto Listen Later.
   * Best-effort: a failure is logged, never the build's.
   * @param {string} mode @param {string} pid @param {any} alb
   */
  async function autoAdd(mode, pid, alb) {
    try {
      if (mode === "library") {
        if (alb.service === "qobuz" && alb.favItemId == null) return;   // a cached find: added when it was found
        await keep(pid, { service: alb.service, row: { favItemId: alb.favItemId, url: alb.url } });
      } else if (mode === "later") await later({ artist: alb.artist, album: alb.album, service: alb.service, url: alb.url, image_key: alb.image_key }, "later");
    } catch (e) { deps.log.debug(`smart picks: auto-add (${mode}) failed for ${alb.artist}:`, /** @type {Error} */ (e).message); }
  }

  /** @type {Map<string, { at: number, on: boolean|null }>} a non-Qobuz pick's "in its library", asked at most every 5 min */
  const inLib = new Map();
  /**
   * Whether each pick is in its service's library (null: couldn't ask), for the cards' Add / ✓ Added.
   * @param {any[]} picks stored picks @param {string} pid @returns {Promise<(boolean|null)[]>}
   */
  async function added(picks, pid) {
    const keys = picks.some((p) => (p.service || "qobuz") === "qobuz") ? await deps.qobuz.keys().catch(() => null) : null;
    return Promise.all(picks.map(async (p) => {
      if ((p.service || "qobuz") === "qobuz") return keys ? keys.has(deps.qobuz.key(p.album || "", p.artist || "")) : null;
      const id = albumIdOf(p.url);
      if (p.service !== "tidal" || !id || !pid) return null;
      const k = "tidal:" + id, h = inLib.get(k);
      if (h && Date.now() - h.at < 5 * 60 * 1000) return h.on;
      let on = null;
      try {
        on = match.tidalIn(await deps.lms().request(pid, ["tidal_info", "items", 0, 10, "type:album", "id:" + id, "menu:1"]));
      } catch (e) { deps.log.debug("smart picks: TIDAL library state:", /** @type {Error} */ (e).message); }
      inLib.set(k, { at: Date.now(), on });
      return on;
    }));
  }

  return { byId, services, resolve, find, keep, later, autoAdd, added, forget: () => inLib.clear() };
}

/** What a card sends, read. @param {any} b */
const pickOf = (b) => ({ artist: String((b && b.artist) || "").trim(), album: String((b && b.album) || "").trim(),
  service: ORDER.includes(String(b && b.service)) ? String(b.service) : "qobuz", url: (b && b.url) || null,
  image_key: b && typeof b.image_key === "string" ? b.image_key : null });

/**
 * The routes. [sources] from makeSmartSources; [connected] answers a request when LMS isn't.
 * @param {any} app @param {ReturnType<typeof makeSmartSources>} sources
 * @param {{ ready: (res: any) => boolean, player: (zone?: any) => string, engine: () => any, qobuzRun: (zone: string, action: any) => Promise<void>, log: any }} deps
 */
function mountSmartSources(app, sources, deps) {
  /** @param {any} res @param {any} e @param {string} service */
  const fail = (res, e, service) => {
    const err = /** @type {any} */ (e);
    deps.log.debug("smart picks:", service, err && err.message);
    res.status(err && err.status ? err.status : 502).json({ error: err && err.status ? err.message : nameOf(service) + " didn’t answer" });
  };
  const gone = (/** @type {string} */ service) => "Couldn’t find that album on " + nameOf(service) + " any more";

  // Play (or queue) a pick STRAIGHT FROM ITS SERVICE — no favourite first (LMS plays a catalogue album as it is).
  app.post("/api/smart-picks/play", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.ready(res)) return;
    const p = pickOf(req.body), kind = req.body && req.body.kind === "queue" ? "queue" : "play_now";
    if (!p.artist || !p.album) return res.status(400).json({ error: "artist and album required" });
    const pid = deps.player(), zone = deps.player(req.body && req.body.zone_or_output_id);
    if (!pid) return res.status(503).json({ error: "No player available" });
    try {
      // by its id through the helper first (item 65): one call, exact, the queue untouched when it can't
      const own = await sources.byId(pid, p).catch(() => null);
      if (own && await own.helper.play(p.service, own.id, kind === "queue" ? "add" : "play", zone).catch(() => null)) {
        return res.json({ ok: true, artist: p.artist, album: p.album, kind, service: p.service });
      }
      const hit = await sources.find(pid, p.artist, p.album, p.service);
      const action = hit && (kind === "queue" ? (hit.row.add || hit.row.play) : hit.row.play);
      if (!hit || !action) return res.status(404).json({ error: gone(p.service) });
      if (hit.service === "qobuz") await deps.qobuzRun(zone, action);
      else await deps.engine().act(action, zone);
      res.json({ ok: true, artist: p.artist, album: p.album, kind, service: hit.service });
    } catch (e) { fail(res, e, p.service); }
  });

  // Into its service's library: a KEEP action, not what makes it playable.
  app.post("/api/smart-picks/add", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.ready(res)) return;
    const p = pickOf(req.body);
    if (!p.artist || !p.album) return res.status(400).json({ error: "artist and album required" });
    const pid = deps.player();
    if (!pid) return res.status(503).json({ error: "No player available" });
    try {
      const own = await sources.byId(pid, p).catch(() => null);
      if (own && await own.helper.library(p.service, own.id, pid, true).catch(() => null)) {
        sources.forget();
        return res.json({ ok: true, artist: p.artist, album: p.album, service: p.service, said: "Added to your " + nameOf(p.service) + " library" });
      }
      const hit = await sources.find(pid, p.artist, p.album, p.service);
      if (!hit) return res.status(404).json({ error: gone(p.service) });
      await sources.keep(pid, hit);
      sources.forget();
      res.json({ ok: true, artist: p.artist, album: p.album, service: hit.service, said: "Added to your " + nameOf(hit.service) + " library" });
    } catch (e) { fail(res, e, p.service); }
  });

  // Onto Listen Later (or the Wish List): any pick, in the library or not, whatever the auto-add switch says.
  app.post("/api/smart-picks/later", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.ready(res)) return;
    const p = pickOf(req.body), list = req.body && req.body.list === "wishlist" ? "wishlist" : "later";
    if (!p.artist || !p.album) return res.status(400).json({ error: "artist and album required" });
    try {
      await sources.later(p, list);
      res.json({ ok: true, list, said: "Added to " + (list === "wishlist" ? "Wish List" : "Listen Later") });
    } catch (e) { fail(res, e, "Listen Later"); }
  });
}

module.exports = { makeSmartSources, mountSmartSources, addToOf, albumIdOf, rowNames, pickOf, match, ORDER, NAMES, LATER_SOURCE, ADD_TO };
