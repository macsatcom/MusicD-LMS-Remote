// @ts-check
/*
 * smart-picks-why.js — Why these picks, Rouen's (meltface-80/Rouen public/smart-picks-why.js): the last build's
 * starting artists by genre, each with its score and what it came from (albums played through, the last 90 days and all
 * time; days its tracks were played on their own; "reduced: widely played" where a famous artist counts a quarter),
 * then the artists next in line, and the numbers the scores are made with; the Tune the build was made with at the top.
 * Read from GET /api/smart-picks/why (lib/smartpicks-routes.js). Opened from the button beside Tune at the head of the
 * Smart Picks screen (smart-picks-tune.js places both). The Library's sheet (app.js openLibSheet); Mallard's
 * SmartWhySheet.kt draws the same.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const el = (/** @type {string} */ tag, /** @type {string} */ cls, /** @type {string} [text] */ text) => {
    const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e;
  };
  const n = (/** @type {number} */ v, /** @type {string} */ one, /** @type {string} */ many) => v + " " + (v === 1 ? one : many);

  /** What one seed scored on, in words. @param {any} s */
  function seedWords(s) {
    const parts = [];
    if (s.via === "owned") parts.push("among the artists you own most of (not enough listening yet)");
    else if (s.via === "more") parts.push("you asked for more from this artist (Tune)");
    else {
      if (s.albumPlays) parts.push(n(s.albumPlays, "album played through", "albums played through") + " (" + s.recentPlays + " in the last 90 days)");
      if (s.tracks) parts.push(n(s.tracks, "day", "days") + " of its tracks played on their own");
      if (s.hub) parts.push("reduced: widely played");
    }
    if (s.used === false) parts.push("not found on MusicBrainz, so not used");
    return parts.join("; ");
  }

  /** The sheet's content for [why]. @param {HTMLElement} body @param {any} why */
  function draw(body, why) {
    body.innerHTML = "";
    if (!why) { body.appendChild(el("p", "lib-facet-note", "Why these picks appears after the next build. Rebuild today's picks to see it now.")); return; }
    const at = new Date(why.at);
    body.appendChild(el("p", "lib-facet-note tune-intro", "Built " + at.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) +
      ". Smart Picks starts from these artists of yours, shared out by genre as you listen, and looks for artists near them."));
    if ((why.tuned || []).length) body.appendChild(el("p", "why-tuned", "Tuned: " + why.tuned.join("; ") + "."));
    /** @type {Map<string, any[]>} */
    const byGenre = new Map();
    for (const s of why.seeds || []) {
      const g = s.via === "owned" ? "Not enough listening yet" : s.via === "more" ? "More from (Tune)" : (s.genre || "Other");
      if (!byGenre.has(g)) byGenre.set(g, []);
      /** @type {any[]} */ (byGenre.get(g)).push(s);
    }
    for (const [g, list] of byGenre) {
      body.appendChild(el("div", "lib-sheet-section-label tune-label", g + " · " + n(list.length, "seed", "seeds")));
      for (const s of list) {
        const row = el("div", "why-seed");
        const head = el("div", "why-seed-name", s.name);
        const facts = [s.decade && s.decade !== "unknown" ? s.decade : "", s.via === "owned" ? "" : "score " + s.score].filter(Boolean).join(" · ");
        if (facts) head.appendChild(el("span", "tune-share", "  " + facts));
        row.appendChild(head);
        const words = seedWords(s);
        if (words) row.appendChild(el("div", "why-seed-note", words));
        const albums = (s.albums || []).map((/** @type {any} */ a) => a.title).filter(Boolean);
        if (albums.length) row.appendChild(el("div", "why-seed-note", albums.join(", ")));
        body.appendChild(row);
      }
    }
    if ((why.left || []).length) {
      body.appendChild(el("div", "lib-sheet-section-label tune-label", "Next in line, not chosen today"));
      body.appendChild(el("p", "why-seed-note", why.left.map((/** @type {any} */ x) => x.name + " (" + x.score + ")").join(", ")));
    }
    const k = why.numbers || {};
    body.appendChild(el("p", "lib-sheet-note", (k.halfLifeDays == null ? "Every album played through counts 1, however long ago (Listening window: All time); "
      : "An album played through counts 0.5, and up to 1 when recent (half-life " + k.halfLifeDays + " days); ") +
      "an album's plays are square-rooted, so one record played often doesn't drown out the rest. A track played on its own counts " + k.track +
      " of an album play, once a day, weighed by age the same way. A widely played artist counts " + Math.round((k.hub || 0) * 100) +
      "% of its score. A genre with " + Math.round((k.minShare || 0) * 100) + "% of your listening has a seed at least."));
  }

  async function open() {
    /** @type {any} */ let why = null;
    try {
      const r = await fetch("/api/smart-picks/why", { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      why = (await r.json()).why;
    } catch (e) { if (w.__showToast) w.__showToast("Couldn't read why these picks: " + /** @type {Error} */ (e).message, "error"); return; }
    w.__openLibSheet("Why these picks", (/** @type {HTMLElement} */ body) => { body.classList.add("tune-sheet"); draw(body, why); });
  }

  w.__smartWhy = { open, draw };
})();
