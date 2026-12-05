// @ts-check
"use strict";
/*
 * sharecardprefs.js — what the share card carries, ONE set of switches on the server so the web app and Mallard draw the
 * same card: GET/POST /api/settings/share-card {review, genres}. The review (owner, 2026-11-30, bug-list item 35: "its
 * reviews are sometimes wrong") is on unless switched off, as the card has always been; the genre line (owner, 4 Dec,
 * item 199: "This will be optional") is off unless switched on. /api/album/extras carries them as `card: {review, genres}`
 * beside the review and the album's `genres`. Both are still sent — the album page shows them — and each app's card
 * leaves out what is off (share-sheet.js cardFields, Mallard's CardFields.parse). The plugin's twin: ApiSettings.pm.
 */

/**
 * @param {any} app
 * @param {{ load: () => any, save: (patch: any) => any }} deps the server's settings file
 * @returns {{ card: () => { review: boolean, genres: boolean } }} what the card shows, for /api/album/extras
 */
function mountShareCardPrefs(app, deps) {
  const card = () => { const s = deps.load() || {}; return { review: s.shareCardReview !== false, genres: s.shareCardGenres === true }; };
  app.get("/api/settings/share-card", (/** @type {any} */ req, /** @type {any} */ res) => res.json(card()));
  app.post("/api/settings/share-card", (/** @type {any} */ req, /** @type {any} */ res) => {
    const body = req.body || {};
    const has = (/** @type {string} */ k) => body[k] !== undefined;
    if (!has("review") && !has("genres")) return res.status(400).json({ error: "review or genres must be true or false" });
    for (const k of ["review", "genres"]) if (has(k) && typeof body[k] !== "boolean") return res.status(400).json({ error: k + " must be true or false" });
    /** @type {Record<string, boolean>} */ const patch = {};
    if (has("review")) patch.shareCardReview = body.review;
    if (has("genres")) patch.shareCardGenres = body.genres;
    deps.save(patch);
    res.json({ ok: true, ...card() });
  });
  return { card };
}

module.exports = { mountShareCardPrefs };
