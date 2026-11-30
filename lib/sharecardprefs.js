// @ts-check
"use strict";
/*
 * sharecardprefs.js — whether the share card carries the album's review (owner, 2026-11-30, bug-list item 35: "a switch
 * for the Music & Artist Information review on the card — its reviews are sometimes wrong"). ONE switch on the server,
 * so the web app and Mallard draw the same card: GET/POST /api/settings/share-card {review}, on by default (as the card
 * has always been), and /api/album/extras carries it as `card: {review}` beside the review. The review itself is still
 * sent — the album page's About shows it — and each app's card leaves it out (share-sheet.js cardFields, Mallard's
 * CardFields.parse).
 */

/**
 * @param {any} app
 * @param {{ load: () => any, save: (patch: any) => any }} deps the server's settings file
 * @returns {{ card: () => { review: boolean } }} what the card shows, for /api/album/extras
 */
function mountShareCardPrefs(app, deps) {
  const review = () => (deps.load() || {}).shareCardReview !== false;
  app.get("/api/settings/share-card", (/** @type {any} */ req, /** @type {any} */ res) => res.json({ review: review() }));
  app.post("/api/settings/share-card", (/** @type {any} */ req, /** @type {any} */ res) => {
    const body = req.body || {};
    if (typeof body.review !== "boolean") return res.status(400).json({ error: "review must be true or false" });
    deps.save({ shareCardReview: body.review });
    res.json({ ok: true, review: review() });
  });
  return { card: () => ({ review: review() }) };
}

module.exports = { mountShareCardPrefs };
