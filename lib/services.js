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
 *
 * WITHIN SECONDS OF AN UPDATE (owner, bug-list item 57: "Qobuz and Tidal … taking too long to show"): nothing is waited
 * for. What is kept is answered at once and a stale list is probed again behind it; a reconnected Lyrion (an update, a
 * restart, a plugin installed) is probed AT ONCE by the server's own poll (`kick`), not by the first menu to open; for
 * two minutes after that a plugin whose menu comes back empty without a sign-in prompt (still starting) is taken as no
 * answer; and before anything is known the clients are told so (`known: false`) and keep the rows they had.
 */

const SERVICE_TAGS = ["qobuz", "tidal", "deezer", "spotty"];
const SERVICE_LABEL = /** @type {Record<string, string>} */ ({ qobuz: "Qobuz", tidal: "TIDAL", deezer: "Deezer", spotty: "Spotify", music247e: "YouSee/Telmore Musik" });
const TTL_MS = 5 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const SETTLE_MS = 2 * 60 * 1000, SETTLE_RETRY_MS = 10 * 1000;   // after a reconnect, asked again every 10 s

/**
 * A service's state from its root menu ([r], `<tag> items 0 20 menu:1`) once `can` ([can]: true/false/null) didn't say no:
 * signed in when there are real rows; a sign-in prompt is hoisted into window.textarea; no rows and no prompt either is
 * `empty` (a plugin still starting, after a reconnect). lib/lms.js serviceStatus's reading, shared with the plugin.
 * @param {string} tag @param {any} r
 */
function rootStatus(tag, r) {
  const items = (r && r.item_loop) || [];
  const real = items.filter((/** @type {any} */ it) => it && Object.keys(it).length);
  const ta = r && r.window && r.window.textarea;
  if (!real.length) return { tag, installed: true, usable: false, notice: ta ? String(ta) : "Not signed in", empty: !ta };
  return { tag, installed: true, usable: true, notice: null };
}

/** The probed tags, Lyrion's `apps` first-seen order kept: the known services, then any other app. @param {any[]} apps */
const tagsOf = (apps) => [...new Set([...SERVICE_TAGS, ...apps.map((/** @type {any} */ a) => a.tag)])];

/**
 * What a probe DECIDES (lms-plugin/MallardHelper/Services.pm is the plugin's copy, held to this one by
 * lib/plugin-parity.test.js): each service there, signed in or not; a probe that failed — or came back empty while
 * Lyrion is [settling] after a reconnect — keeps what was last known of it ([before]) and marks the answer `failed`.
 * @param {string[]} tags @param {any[]} results lms.js serviceStatus's, one per tag @param {any[]} before the last list
 * @param {(tag: string) => string} nameOf @param {boolean} settling @returns {{ list: any[], failed: boolean }}
 */
function decide(tags, results, before, nameOf, settling) {
  const was = new Map(before.map((s) => [s.tag, s]));
  /** @type {any[]} */
  const list = [];
  let failed = false;
  results.forEach((/** @type {any} */ st, i) => {
    const tag = tags[i];
    if (st && (st.failed || (st.empty && settling))) {
      failed = true;
      const kept = was.get(tag);
      if (kept) list.push(kept);   // what was last known of it, until a probe answers
      return;
    }
    if (!st || !st.installed) return;
    list.push({ tag, name: nameOf(tag), installed: true, usable: !!st.usable, notice: st.notice || null });
  });
  return { list, failed };
}

/**
 * @param {{ connected: () => boolean, lms: () => any, player: () => string|null|undefined, log: any, now?: () => number }} deps
 */
function makeServices(deps) {
  const now = deps.now || Date.now;
  /** @type {{ at: number, ttl: number, list: any[]|null, inflight: Promise<any[]>|null }} */
  let cache = { at: 0, ttl: TTL_MS, list: null, inflight: null };
  let settleUntil = 0;   // a reconnected Lyrion's plugins may still be starting: an empty menu isn't an answer yet

  /** The probe: the services' states, or null ("couldn't tell": no player); [failed] whether any probe failed. */
  async function probe() {
    const player = deps.player();
    // With no player the second step can't run (every `<tag> items` is needs-client): unknown, not "unusable".
    if (!player) return null;
    const lms = deps.lms();
    // `apps` names every ENABLED app plugin, so a service we don't know still gets a label; it can't see sign-in.
    const apps = await lms.listApps().catch(() => []);
    const byTag = new Map(apps.map((/** @type {any} */ a) => [a.tag, a.name]));
    const tags = tagsOf(apps);
    const results = await Promise.all(tags.map((tag) => lms.serviceStatus(tag, player).catch(() => ({ tag, failed: true }))));
    const r = decide(tags, results, cache.list || [], (tag) => SERVICE_LABEL[tag] || byTag.get(tag) || tag, now() < settleUntil);
    if (r.failed) deps.log.debug("services: a probe failed; kept what was known, again within a minute");
    return r;
  }

  /** The services, probed if what is kept is stale (or [force]). @param {boolean} [force] @returns {Promise<any[]>} */
  async function services(force) {
    if (!deps.connected() || !deps.lms()) return cache.list || [];
    if (force && cache.inflight) await cache.inflight.catch(() => {});
    if (!force && cache.list && cache.at > 0 && now() - cache.at < cache.ttl) return cache.list;
    if (!force && cache.inflight) return cache.list || cache.inflight;   // coalesced: the side menu and a search can ask at once
    const p = probe()
      .then((r) => {
        // Couldn't tell (no player): keep what was known and don't stamp it, or one blip hides every service.
        if (r === null) { cache.inflight = null; return cache.list || []; }
        cache = { at: now(), ttl: !r.failed ? TTL_MS : now() < settleUntil ? SETTLE_RETRY_MS : RETRY_MS, list: r.list, inflight: null };
        return r.list;
      })
      .catch((/** @type {any} */ e) => { cache.inflight = null; deps.log.debug("service probe failed:", e.message); return cache.list || []; });
    cache.inflight = p;
    return force || !cache.list ? p : cache.list;   // stale: what is kept now, the fresh answer behind it
  }

  /** Probe again at once (a reconnected server may have had plugins added, removed or signed in). */
  function invalidate() { cache = { at: 0, ttl: TTL_MS, list: cache.list, inflight: null }; settleUntil = now() + SETTLE_MS; }

  /** From the server's poll: probe now if nothing is known since the last invalidate, or a probe since failed (a player is needed). */
  function kick() { if ((cache.at === 0 || (now() < settleUntil && now() - cache.at >= cache.ttl)) && !cache.inflight && deps.connected() && deps.lms() && deps.player()) services(false).catch(() => {}); }

  /** Whether [tag] is there and signed in. @param {string} tag */
  async function usable(tag) {
    const s = (await services(false)).find((x) => x.tag === tag);
    return !!(s && s.usable);
  }

  return { services, invalidate, usable, kick, known: () => cache.list !== null };
}

/**
 * GET /api/services: { services, connected, known } — `known: false` until a probe has answered (clients keep their rows).
 * @param {any} app @param {ReturnType<typeof makeServices>} store @param {() => boolean} connected
 */
function mountServices(app, store, connected) {
  app.get("/api/services", async (/** @type {any} */ req, /** @type {any} */ res) => {
    try {
      const list = await store.services(req.query.refresh === "1");
      res.json({ services: list, connected: connected(), known: store.known() });
    } catch (e) { res.status(500).json({ error: /** @type {Error} */ (e).message }); }
  });
}

module.exports = { makeServices, mountServices, decide, tagsOf, rootStatus, SERVICE_TAGS, SERVICE_LABEL, TTL_MS, RETRY_MS, SETTLE_MS };
