// @ts-check
"use strict";
/*
 * qobuzfavcache.js — the Qobuz account's favourite albums as the server keeps them (the hearts and ⊕ of item 30, Smart
 * Picks' Added, the exclusion of artists already owned), read through LMS's Qobuz plugin (lib/lms.js
 * qobuzFavoriteAlbums) and kept a minute.
 *
 * Owner, bug-list item 58 ("albums in my streaming library … occasionally show as not in my library at all … this must
 * stop"): a read that failed or stopped part-way used to replace the list with NONE, so every album read as not in the
 * account until the next good read; and every check waited on the walk (15 s on a slow Lyrion). Now:
 *   - only a whole read replaces what is known ([read] once one has come); a failed one keeps the last;
 *   - known and only old, it is answered at once and read again behind; never read, the caller waits for the first;
 *   - one walk at a time, however many ask.
 * With Mallard's helper plugin in LMS (lib/lmshelper.js, item 59) the list is the Qobuz plugin's own, read through its
 * code with each album's ID (`ids`: a library album's extid matches exactly); the menu walk is the fallback.
 */

/**
 * @param {{ source: () => { lms: any, player: string }|null, key: (title: string, artist: string) => string, log: any, ttlMs?: number, now?: () => number,
 *   helper?: () => ({ favourites: (service: "qobuz", pid: string, force?: boolean) => Promise<any[]|null> }|null) }} deps
 */
function makeQobuzFavs(deps) {
  const ttl = deps.ttlMs || 60 * 1000;
  const now = deps.now || Date.now;
  /** @type {{ at: number, read: boolean, keys: Set<string>, byKey: Map<string, any>, ids: Set<string> }} */
  let cache = { at: 0, read: false, keys: new Set(), byKey: new Map(), ids: new Set() };
  /** @type {Promise<any>|null} */
  let walk = null;

  async function read(/** @type {any} */ src) {
    const h = deps.helper ? deps.helper() : null;
    const own = h ? await h.favourites("qobuz", src.player, true).catch(() => null) : null;
    if (own) {   // the helper's: each album under its title, and its title with its version (as the plugin's menus name it)
      /** @type {Map<string, any>} */ const byKey = new Map();
      for (const a of own) { byKey.set(deps.key(a.title, a.artist), a); if (a.version) byKey.set(deps.key(`${a.title} (${a.version})`, a.artist), a); }
      cache = { at: now(), read: true, keys: new Set(byKey.keys()), byKey, ids: new Set(own.map((/** @type {any} */ a) => String(a.id))) };
      return cache;
    }
    const list = await src.lms.qobuzFavoriteAlbums(src.player).catch((/** @type {Error} */ e) => { deps.log.debug("qobuz favourites failed:", e.message); return null; });
    if (list) cache = { at: now(), read: true, keys: new Set(list.map((/** @type {any} */ a) => deps.key(a.title, a.artist))), byKey: new Map(list.map((/** @type {any} */ a) => [deps.key(a.title, a.artist), a])), ids: new Set() };
    return cache;
  }

  /** The favourites: kept, or read ([force]: read now and waited for). */
  function get(force = false) {
    const src = deps.source();
    if (!src) return Promise.resolve(cache);
    if (!force && cache.at > 0 && now() - cache.at < ttl) return Promise.resolve(cache);
    const w = walk = walk || read(src).finally(() => { walk = null; });
    return !force && cache.read ? Promise.resolve(cache) : w;
  }

  /** Something changed in the account here: read again on the next ask (what is known stays meanwhile). */
  function forget() { cache.at = 0; }

  return { get, forget, cache: () => cache };
}

module.exports = { makeQobuzFavs };
