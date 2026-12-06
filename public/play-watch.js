// @ts-check
/*
 * play-watch.js — a request that changes what a room plays (an album started, a track skipped, the queue moved) makes
 * the transport bar ask again AT ONCE, rather than at its poll's next turn: 6 s away when the room had been stopped or
 * paused (the owner: "when I select an album to play, I hear it playing before the UI shows it"). Every play path in
 * the page is a fetch POST, so it is watched here once, rather than at each of the buttons that start music.
 * Mallard holds the same list (core PlaybackChange.kt): change one, change both. lib/playwatch.test.js runs it.
 */
(() => {
  "use strict";
  /** The requests that change what plays, by path. Volume and mute are not: their sliders keep their own. */
  const EXACT = new Set([
    "/api/play", "/api/control", "/api/seek", "/api/radio", "/api/transfer-zone", "/api/pause-all",
    "/api/qobuz/play", "/api/smart-picks/play", "/api/apps/act", "/api/playlist/play", "/api/playlist/play-track",
    "/api/queue/remove", "/api/queue/move", "/api/queue/clear", "/api/queue/again", "/api/tags/play",
  ]);
  /** A room's shuffle and repeat, and its power (off stops it). */
  const PLAYER = /^\/api\/lms\/player\/[^/]+\/(mode|power)$/;

  /** Whether a POST to [path] changes what a room plays: /api/play and every /api/play-… (track, tracks, multi, from-here, unheard). @param {string} path */
  function changes(path) {
    const p = String(path).split("?")[0];
    return EXACT.has(p) || p.startsWith("/api/play-") || PLAYER.test(p);
  }

  /** @type {any} */ const g = globalThis;
  g.PlayWatch = { changes };
  const plain = g.fetch;
  if (typeof plain !== "function") return;
  /** @param {any} input @param {any} [init] */
  g.fetch = async function (input, init) {
    const res = await plain.call(this, input, init);
    try {
      const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      const url = typeof input === "string" ? input : input && input.url;
      const path = new URL(String(url), g.location ? g.location.href : "http://x/").pathname;
      if (method === "POST" && res && res.ok && changes(path) && typeof g.__pollTransport === "function") g.__pollTransport();
    } catch (e) { /* an address it can't read: nothing to watch */ }
    return res;
  };
})();
