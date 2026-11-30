// @ts-check
"use strict";
/*
 * services.js — which streaming services Lyrion has, and which are signed in (moved out of index.js). The owner can
 * sign out of Qobuz or remove a plugin, and nothing in the apps should still offer it: the side menu's Qobuz and TIDAL,
 * the Qobuz routes (requireService), the heart. Probed lazily and kept five minutes, because it costs two round trips
 * per service and the answer only changes when the owner changes something on the server. `force` re-probes.
 *
 * A PROBE THAT FAILS IS NOT AN ANSWER (owner, 30 Nov: "Qobuz and Tidal don't show in the side menu now", with a huge
 * delay): a probe made while Lyrion restarts or is busy (its Qobuz menu timing out at 8 s mid-import) used to read as
 * "not installed" and hid the rows for the whole five minutes, and the apps' own copies for longer. Now a service whose
 * probe FAILED (lms.serviceStatus's `failed`: the root fetch threw while `can` didn't say no) keeps what was last known
 * of it, and a probe with any failure is tried again within a minute instead of trusted for five. A definite answer —
 * `can` says no, or the plugin's own sign-in prompt — still changes it at once.
 */

const SERVICE_TAGS = ["qobuz", "tidal", "deezer", "spotty"];
const SERVICE_LABEL = /** @type {Record<string, string>} */ ({ qobuz: "Qobuz", tidal: "TIDAL", deezer: "Deezer", spotty: "Spotify" });
const TTL_MS = 5 * 60 * 1000;
const RETRY_MS = 60 * 1000;

/**
 * @param {{ connected: () => boolean, lms: () => any, player: () => string|null|undefined, log: any, now?: () => number }} deps
 */
function makeServices(deps) {
  const now = deps.now || Date.now;
  /** @type {{ at: number, ttl: number, list: any[]|null, inflight: Promise<any[]>|null }} */
  let cache = { at: 0, ttl: TTL_MS, list: null, inflight: null };

  /** The probe: the services' states, or null ("couldn't tell": no player); [failed] whether any probe failed. */
  async function probe() {
    const player = deps.player();
    // With no player the second step can't run (every `<tag> items` is needs-client): unknown, not "unusable".
    if (!player) return null;
    const lms = deps.lms();
    // `apps` names every ENABLED app plugin, so a service we don't know still gets a label; it can't see sign-in.
    const apps = await lms.listApps().catch(() => []);
    const byTag = new Map(apps.map((/** @type {any} */ a) => [a.tag, a.name]));
    const tags = [...new Set([...SERVICE_TAGS, ...apps.map((/** @type {any} */ a) => a.tag)])];
    const results = await Promise.all(tags.map((tag) => lms.serviceStatus(tag, player).catch(() => ({ tag, failed: true }))));
    const before = new Map((cache.list || []).map((s) => [s.tag, s]));
    /** @type {any[]} */
    const list = [];
    let failed = false;
    results.forEach((/** @type {any} */ st, i) => {
      const tag = tags[i];
      if (st && st.failed) {
        failed = true;
        const was = before.get(tag);
        if (was) list.push(was);   // what was last known of it, until a probe answers
        return;
      }
      if (!st || !st.installed) return;
      list.push({ tag, name: SERVICE_LABEL[tag] || byTag.get(tag) || tag, installed: true, usable: !!st.usable, notice: st.notice || null });
    });
    if (failed) deps.log.debug("services: a probe failed; kept what was known, again within a minute");
    return { list, failed };
  }

  /** The services, probed if what is kept is stale (or [force]). @param {boolean} [force] @returns {Promise<any[]>} */
  async function services(force) {
    if (!deps.connected() || !deps.lms()) return cache.list || [];
    if (force && cache.inflight) await cache.inflight.catch(() => {});
    if (!force && cache.list && now() - cache.at < cache.ttl) return cache.list;
    if (!force && cache.inflight) return cache.inflight;   // coalesced: the side menu and a search can ask at once
    const p = probe()
      .then((r) => {
        // Couldn't tell (no player): keep what was known and don't stamp it, or one blip hides every service.
        if (r === null) { cache.inflight = null; return cache.list || []; }
        cache = { at: now(), ttl: r.failed ? RETRY_MS : TTL_MS, list: r.list, inflight: null };
        return r.list;
      })
      .catch((/** @type {any} */ e) => { cache.inflight = null; deps.log.debug("service probe failed:", e.message); return cache.list || []; });
    cache.inflight = p;
    return p;
  }

  /** Probe again at the next ask (a reconnected server may have had plugins added, removed or signed in). */
  function invalidate() { cache = { at: 0, ttl: TTL_MS, list: cache.list, inflight: null }; }

  /** Whether [tag] is there and signed in. @param {string} tag */
  async function usable(tag) {
    const s = (await services(false)).find((x) => x.tag === tag);
    return !!(s && s.usable);
  }

  return { services, invalidate, usable };
}

module.exports = { makeServices, SERVICE_TAGS, SERVICE_LABEL, TTL_MS, RETRY_MS };
