// @ts-check
"use strict";
/*
 * listenlatercovers.js — covers for Listen Later's saved albums that came with none (owner, bug-list item 124: "Still
 * don't"). Item 110 made the plugin send each album's artwork, but an album saved before then was stored with no
 * picture, and its tile stayed blank. Such a row still carries its service's album id (`extid` qobuz:album:<id> /
 * tidal:album:<id>), which asAlbum marks as `mpp_cover`; this asks Mallard helper (`mallard cover`, the service's own
 * reading) for that album's cover after the folder is read — the engine's `more` step (lib/apps.js run), as
 * ListenBrainz Fresh Releases' playlist covers are. At most 2.5 s for all; a lookup still running goes on and is kept
 * for the next visit. A cover found is kept for good (an album's cover doesn't move), a miss 6 hours.
 * MppLater.pm llCoversMore is the plugin's copy.
 */

const MISS_MS = 6 * 3600 * 1000;
const KEEP = 2000;

/**
 * @param {{ cover: (service: string, id: string) => Promise<string|null>, now?: () => number, wait?: number }} o
 *   [cover] the album's cover address from the helper, or null
 * @returns {(r: any) => Promise<any>} the `more` step: each `mpp_cover` row given `image` when its cover is known
 */
function coversMore(o) {
  const now = o.now || Date.now, wait = o.wait == null ? 2500 : o.wait;
  /** @type {Map<string, { at: number, url: string|null }>} */ const kept = new Map();
  /** @type {Map<string, Promise<string|null>>} */ const flying = new Map();
  /** @param {string} k @param {string|null} url */
  const keep = (k, url) => { kept.delete(k); kept.set(k, { at: now(), url }); if (kept.size > KEEP) kept.delete(/** @type {string} */ (kept.keys().next().value)); };
  return async function more(r) {
    const todo = ((r && r.item_loop) || []).filter((/** @type {any} */ it) => it && it.mpp_cover);
    if (!todo.length) return r;
    const jobs = todo.map(async (/** @type {any} */ it) => {
      const { service, id } = it.mpp_cover;
      delete it.mpp_cover;
      const k = service + ":" + id;
      const hit = kept.get(k);
      if (hit && (hit.url || now() - hit.at < MISS_MS)) { if (hit.url) it.image = hit.url; return; }
      let p = flying.get(k);
      if (!p) {
        p = Promise.resolve().then(() => o.cover(service, id)).catch(() => null).then((u) => {
          const url = typeof u === "string" && /^https?:\/\//i.test(u) ? u : null;
          flying.delete(k);
          keep(k, url);
          return url;
        });
        flying.set(k, p);
      }
      const url = await p;
      if (url) it.image = url;
    });
    let timer = /** @type {any} */ (null);
    await Promise.race([Promise.all(jobs), new Promise((res) => { timer = setTimeout(res, wait); })]);
    clearTimeout(timer);
    return r;
  };
}

module.exports = { coversMore };
