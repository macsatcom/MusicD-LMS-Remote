// @ts-check
"use strict";
/*
 * streaminglib.js — a streaming album in its service's own library (the account's favourites), read and changed through
 * LMS (owner, 2026-11-30, bug-list items 29-30: "Mallard tells Lyrion to do this"). The album pages of both apps ask
 * GET /api/streaming/library for the album they show and POST to add or remove it: the heart's place becomes a ⊕ while
 * the service hasn't it, and ⋯ carries "Add to X library" / "Remove from X library".
 *
 * An album is named by whatever its page has: a library album's `offset` (its extid says the service and the id), a
 * plugin row's `url` (tidal://album:<id>), a Qobuz catalogue `token` (the server's qobuzActionStore), or a `service` with
 * `title` and `artist`. The services, each through its own LMS plugin (verified against their source):
 *   TIDAL  `tidal_info items … type:album id:<id> menu:1` answers one row whose go is `tidal_action add|remove`: its
 *          second word IS the state, whatever the server's language; `tidal_action add|remove type:album id:<id>`
 *          changes it. Fire-and-forget in the plugin (no answer after the TIDAL call), so the new state is held here a
 *          minute before the plugin's own is believed again.
 *   Qobuz  the account's favourites list (the server's qobuzFavorites, keyed on title and artist: favourite rows carry no
 *          id) says the state; a change runs the album menu's own Add/Remove row (lms.qobuzAlbumFavoriteToggle) from the
 *          token's menu node, the favourite's own row, or a search by artist matched on both names (refusing a guess).
 * Any other service: no control (nothing is guessed from a plugin's words).
 * BY ITS ID FIRST (item 65): an album whose id is known asks Mallard helper 1.2.0 (`mallard library`, the services' own
 * code), and only when it can't say walks the menus above. A Qobuz search row has no id: it is found by Mallard helper's own
 * Qobuz search (qobuzIdOf, item 102) before either.
 */

const NAMES = /** @type {Record<string, string>} */ ({ qobuz: "Qobuz", tidal: "TIDAL" });
const HOLD_MS = 60 * 1000;

/**
 * Which album, on which service, a request names.
 * @param {any} q the query or body @param {(offset: number) => any} record the library album at an offset
 * @returns {{ service: "qobuz"|"tidal", id?: string, title: string, artist: string, token?: string }|null}
 */
function identify(q, record) {
  q = q || {};
  const title = String(q.title || ""), artist = String(q.artist || "");
  if (q.offset != null && q.offset !== "") {
    const rec = record(Number(q.offset));
    if (!rec) return null;
    const ext = String(rec.extid || "");
    const t = /^(?:tidal|wimp):album:([\w-]+)/i.exec(ext);
    const names = { title: String(rec.origTitle || rec.title || ""), artist: String(rec.origArtist || rec.artist || rec.subtitle || "") };
    if (t) return { service: "tidal", id: t[1], ...names };
    const qa = /^qobuz:album:(\w+)/i.exec(ext);
    if (qa) return { service: "qobuz", id: qa[1], ...names };
    return null;
  }
  const url = String(q.url || "");
  const tu = /^tidal:\/\/album:([\w-]+)/i.exec(url);
  if (tu) return { service: "tidal", id: tu[1], title, artist };
  if (q.token) return { service: "qobuz", token: String(q.token), title, artist };
  if (/^qobuz:\/\//i.test(url) || q.service === "qobuz") return title && artist ? { service: "qobuz", title, artist } : null;
  return null;
}

/** A name compared as Qobuz's own and its plugin's say it: lower case, anything not a letter or a digit one space. @param {any} s */
const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** The marks Qobuz's plugin puts on an album's title (its sources: " (Hi-Res)", " [E]", " [AI]"), off; and whether Hi-Res was one. @param {any} t */
function cleanTitle(t) {
  let s = String(t || "").trim(), hires = false;
  for (let m; (m = /\s*(\(Hi-Res\)|\[E\]|\[AI\])\s*$/i.exec(s));) { if (/hi-res/i.test(m[1])) hires = true; s = s.slice(0, m.index).trim(); }
  return { title: s, hires };
}
/** A search row's artist line ("A, B & C (1995)", every performer): its names, and its year. @param {any} a */
function artistsOf(a) {
  const y = /\s*\((\d{4})\)\s*$/.exec(String(a || ""));
  const names = String(a || "").slice(0, y ? y.index : undefined).split(/\s*(?:,|&|\/|;)\s*/).map((x) => x.trim()).filter(Boolean);
  return { names, year: y ? y[1] : "" };
}
/**
 * The Qobuz album a search row names, among Mallard helper's own Qobuz search answers ([albums]: { id, title, version,
 * artist, year, hires }; owner, 2 Dec, item 102: a search row carries no id, and its names — the plugin's title marks,
 * every performer as the artist — found nothing): the same title (with or without its version) by an artist the row
 * names, then the row's year, then Hi-Res as the row says; null when none (never another artist's album of that title).
 * @param {any[]} albums @param {string} title @param {string} artist @returns {string|null}
 */
function qobuzIdOf(albums, title, artist) {
  const t = cleanTitle(title), want = norm(t.title), who = artistsOf(artist), names = new Set(who.names.map(norm).concat([norm(artist)]));
  if (!want) return null;
  let found = (albums || []).filter((a) => a && a.id != null && String(a.id) !== "" && (norm(a.title) === want || norm(String(a.title || "") + " " + String(a.version || "")) === want)
    && names.has(norm(a.artist)));
  const narrow = (/** @type {(a: any) => boolean} */ f) => { const n = found.filter(f); if (n.length) found = n; };
  if (who.year) narrow((a) => String(a.year || "") === who.year);
  narrow((a) => (Number(a.hires) === 1) === t.hires);
  return found.length ? String(found[0].id) : null;
}
/** What Mallard helper's Qobuz search is asked for a row: its first artist and its title without the plugin's marks. @param {string} title @param {string} artist */
const qobuzTerm = (title, artist) => ((artistsOf(artist).names[0] || "") + " " + cleanTitle(title).title).trim();

/**
 * The library routes and what they run on.
 * @param {any} app
 * @param {{ lms: () => any, player: () => string|null, record: (offset: number) => any, notConnected: (res: any) => any, log: any,
 *   tidal?: { favourites: (pid: string) => Promise<any[]|null>, forget: () => void },
 *   byId?: { library: (service: string, id: string, pid: string, set?: boolean) => Promise<{ in_library: boolean }|null>,
 *     search?: (service: string, term: string, pid: string, count?: number) => Promise<any[]|null> },
 *   qobuz: { favourites: (force: boolean) => Promise<{ read: boolean, keys: Set<string>, byKey: Map<string, any>, ids?: Set<string> }>, key: (title: string, artist: string) => string,
 *     byToken: (token: string) => any, resolve: (pid: string, artist: string, title: string) => Promise<any>, forget: () => void } }} deps
 */
function mountStreamingLib(app, deps) {
  /** A change made here, believed for a minute over the service's own word. @type {Map<string, { on: boolean, at: number }>} */
  const held = new Map();
  /** @param {any} a */
  const heldKey = (a) => a.service + ":" + (a.id || deps.qobuz.key(a.title, a.artist));

  /** @param {any} a @param {string} pid @returns {Promise<boolean|null>} */
  async function inLibrary(a, pid) {
    const h = held.get(heldKey(a));
    if (h && Date.now() - h.at < HOLD_MS) return h.on;
    // by its id, the service's own answer through the helper (1.2.0, item 65); the menus when it can't say
    const own = a.id && deps.byId ? await deps.byId.library(a.service, a.id, pid).catch(() => null) : null;
    if (own) return own.in_library;
    if (a.service === "tidal") {
      const own = deps.tidal ? await deps.tidal.favourites(pid).catch(() => null) : null;   // the helper plugin's (item 59)
      if (own) return own.some((/** @type {any} */ x) => String(x.id) === String(a.id));
      const r = await deps.lms().request(pid, ["tidal_info", "items", 0, 10, "type:album", "id:" + a.id, "menu:1"]);
      const row = ((r && r.item_loop) || []).find((/** @type {any} */ it) => it && it.actions && it.actions.go && Array.isArray(it.actions.go.cmd) && it.actions.go.cmd[0] === "tidal_action");
      const word = row ? String(row.actions.go.cmd[1]) : "";
      return word === "remove" ? true : word === "add" ? false : null;
    }
    if (!a.title) return null;
    const f = await deps.qobuz.favourites(false);
    if (!f.read) return null;
    return (!!a.id && !!f.ids && f.ids.has(a.id)) || f.keys.has(deps.qobuz.key(a.title, a.artist));   // by its id where the helper gave ids   // never read whole yet: not known, never "not in it" (item 58)
  }

  /** @param {any} a @param {string} pid @param {boolean} add */
  async function change(a, pid, add) {
    const lms = deps.lms();
    const own = a.id && deps.byId ? await deps.byId.library(a.service, a.id, pid, add).catch(() => null) : null;
    if (own) {   // changed by the service's own code; its read-back can lag (TIDAL's): held a minute as here
      if (a.service === "tidal" && deps.tidal) deps.tidal.forget(); else if (a.service === "qobuz") deps.qobuz.forget();
      held.set(heldKey(a), { on: add, at: Date.now() });
      return;
    }
    if (a.service === "tidal") {
      await lms.request(pid, ["tidal_action", add ? "add" : "remove", "type:album", "id:" + a.id]);
      if (deps.tidal) deps.tidal.forget();
    } else {
      let node = null;
      const entry = a.token ? deps.qobuz.byToken(a.token) : null;
      if (entry && entry.favItemId != null) node = entry.favItemId;
      if (node == null && !add) { const f = (await deps.qobuz.favourites(true)).byKey.get(deps.qobuz.key(a.title, a.artist)); if (f && f.itemId != null) node = f.itemId; }
      if (node == null && a.title && a.artist) { const row = await deps.qobuz.resolve(pid, a.artist, a.title); if (row && row.favItemId != null) node = row.favItemId; }
      if (node == null) throw Object.assign(new Error("Qobuz didn't find that album"), { status: 404 });
      await lms.qobuzAlbumFavoriteToggle(pid, node, add);
      deps.qobuz.forget();
    }
    held.set(heldKey(a), { on: add, at: Date.now() });
  }

  /** A Qobuz row's id found by Mallard helper's own search (item 102), kept half an hour (found ones only). @type {Map<string, { at: number, id: string }>} */
  const ids = new Map();
  /** @param {string} title @param {string} artist @param {string} pid @returns {Promise<string|null>} */
  async function qobuzId(title, artist, pid) {
    if (!deps.byId || !deps.byId.search || !title || !artist) return null;
    const k = norm(title) + "|" + norm(artist), kept = ids.get(k);
    if (kept && Date.now() - kept.at < 30 * 60 * 1000) return kept.id;
    const albums = await deps.byId.search("qobuz", qobuzTerm(title, artist), pid, 20).catch(() => null);
    const id = albums ? qobuzIdOf(albums, title, artist) : null;
    if (id) ids.set(k, { at: Date.now(), id });
    return id;
  }

  /** @param {any} req @param {any} res @param {boolean|null} add null: just say */
  async function answer(req, res, add) {
    const lms = deps.lms();
    if (!lms) return deps.notConnected(res);
    const q = add === null ? req.query : (req.body || {});
    const a = identify(q, deps.record);
    if (!a) return res.json({ service: null, in_library: null, can_change: false });
    const pid = deps.player();
    const base = { service: a.service, name: NAMES[a.service] };
    if (!pid) return res.json({ ...base, in_library: null, can_change: false, error: "No player connected" });
    try {
      if (a.service === "qobuz" && !a.id && !a.token) { const id = await qobuzId(a.title, a.artist, pid); if (id) a.id = id; }
      if (add !== null) await change(a, pid, add);
      res.json({ ...base, in_library: await inLibrary(a, pid), can_change: true, ...(add !== null ? { ok: true } : {}) });
    } catch (e) {
      const err = /** @type {any} */ (e);
      deps.log.debug("streaming library:", a.service, err && err.message);
      res.status(err && err.status ? err.status : 503).json({ ...base, error: err && err.status ? err.message : NAMES[a.service] + " didn’t answer", in_library: null });
    }
  }

  app.get("/api/streaming/library", (/** @type {any} */ req, /** @type {any} */ res) => answer(req, res, null));
  app.post("/api/streaming/library", (/** @type {any} */ req, /** @type {any} */ res) => answer(req, res, !!(req.body && req.body.add)));
}

module.exports = { mountStreamingLib, identify, NAMES, qobuzIdOf, qobuzTerm, cleanTitle };
