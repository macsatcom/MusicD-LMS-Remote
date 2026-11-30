// @ts-check
/*
 * smart-picks-tune.js — Smart Picks' Tune, Rouen's (meltface-80/Rouen public/smart-picks-tune.js), for the owner
 * (2026-11-30: "implement the weighting Tune options etc"). A sheet with the Listening window and Adventure (five stops
 * each), the genres and decades of your listening (each Never / Less / As I listen / More), and the artists set to More
 * from or Never start from; Reset puts the sheet back to "As I listen", and Save keeps it and rebuilds today's picks.
 * Opened from Settings → Smart Picks → Tune (#picks-tune) and from the Tune button at the head of the Smart Picks
 * screen (beside Why these picks, smart-picks-why.js); each pick's own Tune button gives the artists it came from, each with More from and Never start from.
 * Read and written through /api/smart-picks/tune (lib/smartpicks-routes.js). The sheet is the Library's (app.js
 * openLibSheet); Mallard's SmartTune.kt draws the same one in its SheetPanel.
 *
 * Its own script, so app.js is untouched: it watches the album grid for the Smart Picks list's cards.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const LEVELS = [["never", "Never"], ["less", "Less"], ["as", "As I listen"], ["more", "More"]];
  const el = (/** @type {string} */ tag, /** @type {string} */ cls, /** @type {string} [text] */ text) => {
    const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e;
  };
  const toast = (/** @type {string} */ m, /** @type {string} [k] */ k) => { if (w.__showToast) w.__showToast(m, k); };

  /** @param {string} url @param {any} [body] */
  async function call(url, body) {
    /** @type {Response} */ let r;
    try {
      r = await fetch(url, body === undefined ? { cache: "no-store" }
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    } catch { throw new Error("the server could not be reached"); }
    /** @type {any} */ let j;
    try { j = await r.json(); } catch { j = null; }
    if (!r.ok || !j) throw new Error((j && j.error) || "HTTP " + r.status);
    return j;
  }

  /** A section's heading, as the Focus sheet's. @param {string} text */
  const label = (text) => el("div", "lib-sheet-section-label tune-label", text);

  /** A five-stop slider: its name and stop, the range, the two ends. @param {string} name @param {string[]} stops @param {number} v @param {(v: number) => void} set */
  function slider(name, stops, v, set) {
    const box = el("div", "tune-slider");
    const head = el("div", "tune-slider-head");
    const now = el("span", "tune-slider-value", stops[v]);
    head.append(label(name), now);
    const input = /** @type {HTMLInputElement} */ (el("input", "tune-range"));
    Object.assign(input, { type: "range", min: "0", max: "4", step: "1", value: String(v) });
    input.setAttribute("aria-label", name);
    input.setAttribute("aria-valuetext", stops[v]);
    input.addEventListener("input", () => { const n = Number(input.value); now.textContent = stops[n]; input.setAttribute("aria-valuetext", stops[n]); set(n); });
    const ends = el("div", "tune-ends");
    ends.append(el("span", "", stops[0]), el("span", "", stops[4]));
    box.append(head, input, ends);
    return box;
  }

  /** One genre's or decade's Never / Less / As I listen / More. @param {any} draft @param {string} group @param {{ name: string, share: number }} it @param {() => void} redraw */
  function levelRow(draft, group, it, redraw) {
    const row = el("div", "tune-level");
    const name = el("div", "tune-level-name", it.name);
    if (it.share) name.appendChild(el("span", "tune-share", " " + Math.round(it.share * 100) + "%"));
    const chips = el("div", "lib-chips tune-chips");
    chips.setAttribute("role", "radiogroup");
    chips.setAttribute("aria-label", it.name);
    const cur = (draft[group] || {})[it.name] || "as";
    for (const [lv, word] of LEVELS) {
      const b = /** @type {HTMLButtonElement} */ (el("button", "lib-chip" + (cur === lv ? " is-on" : ""), word));
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(cur === lv));
      b.addEventListener("click", () => {
        draft[group] = Object.assign({}, draft[group]);
        if (lv === "as") delete draft[group][it.name]; else draft[group][it.name] = lv;
        redraw();
      });
      chips.appendChild(b);
    }
    row.append(name, chips);
    return row;
  }

  /** The artists set to More from or Never start from, each with ✕. @param {any} draft @param {"more"|"never"} which @param {string} title @param {() => void} redraw */
  function people(draft, which, title, redraw) {
    const box = el("div", "tune-people");
    box.appendChild(label(title));
    const list = draft[which] || [];
    if (!list.length) box.appendChild(el("p", "lib-facet-note", "None. A pick's Tune button adds one."));
    for (const name of list) {
      const row = el("div", "tune-person");
      const x = /** @type {HTMLButtonElement} */ (el("button", "icon-btn", "✕"));
      x.type = "button";
      x.setAttribute("aria-label", "Remove " + name);
      x.addEventListener("click", () => { draft[which] = draft[which].filter((/** @type {string} */ n) => n !== name); redraw(); });
      row.append(el("span", "tune-person-name", name), x);
      box.appendChild(row);
    }
    return box;
  }

  /** Genres and decades listed: those of the listening, then any set before that are no longer among them. @param {any} view @param {any} draft @param {string} group */
  function itemsOf(view, draft, group) {
    const listed = (view[group] || []).slice();
    for (const k of Object.keys(draft[group] || {})) if (!listed.some((/** @type {any} */ x) => x.name === k)) listed.push({ name: k, share: 0 });
    return listed;
  }

  const button = (/** @type {string} */ text, /** @type {boolean} */ primary) => {
    const b = /** @type {HTMLButtonElement} */ (el("button", "action-btn" + (primary ? " primary" : ""), text)); b.type = "button"; return b;
  };

  /** The whole Tune. */
  async function open() {
    /** @type {any} */ let view;
    try { view = await call("/api/smart-picks/tune"); }
    catch (e) { toast("Couldn't read Tune: " + /** @type {Error} */ (e).message, "error"); return; }
    let draft = JSON.parse(JSON.stringify(view.tune));
    /** @type {HTMLElement} */ let body;
    const draw = () => {
      const y = body.scrollTop;
      body.innerHTML = "";
      body.appendChild(el("p", "lib-facet-note tune-intro", "Where Smart Picks starts from, and how far it goes. Left at 3 months, Far and “As I listen”, it works as it does untuned."));
      body.appendChild(slider("Listening window", view.windows, draft.window, (v) => { draft.window = v; }));
      body.appendChild(slider("Adventure", view.adventures, draft.adventure, (v) => { draft.adventure = v; }));
      for (const [group, title, none] of [["genres", "Genres", "None yet: they come from albums played."], ["decades", "Decades", "None yet."]]) {
        body.appendChild(label(title));
        const items = itemsOf(view, draft, group);
        if (!items.length) body.appendChild(el("p", "lib-facet-note", none));
        for (const it of items) body.appendChild(levelRow(draft, group, it, draw));
      }
      body.appendChild(people(draft, "more", "More from", draw));
      body.appendChild(people(draft, "never", "Never start from", draw));
      body.scrollTop = y;
    };
    w.__openLibSheet("Tune Smart Picks", (/** @type {HTMLElement} */ b) => { body = b; body.classList.add("tune-sheet"); draw(); }, (/** @type {HTMLElement} */ foot, /** @type {() => void} */ close) => {
      const reset = button("Reset", false), save = button("Save", true);
      reset.addEventListener("click", () => {
        draft = { window: 2, adventure: 4, genres: {}, decades: {}, more: [], never: [] };   // smarttune.js defaultTune
        draw();
        toast("Back to “As I listen”. Save to keep it.");
      });
      save.addEventListener("click", async () => {
        save.disabled = true;
        try {
          const j = await call("/api/smart-picks/tune", { tune: draft });
          close();
          toast(j.note || "Saved. Today's picks are being rebuilt — they appear in a minute or two.");
        } catch (e) { save.disabled = false; toast("Couldn't save: " + /** @type {Error} */ (e).message, "error"); }
      });
      foot.append(reset, save);
    });
  }

  /** One pick's starting artists, each More from / Never start from. @param {string} artist */
  async function openPick(artist) {
    /** @type {string[]} */ let seeds = [];
    /** @type {any} */ let view = null;
    try {
      const j = await call("/api/smart-picks");
      const p = (j.picks || []).find((/** @type {any} */ x) => String(x.artist || "").trim().toLowerCase() === artist.trim().toLowerCase());
      seeds = (p && p.seeds) || [];
      if (seeds.length) view = await call("/api/smart-picks/tune?names=" + encodeURIComponent(JSON.stringify(seeds)));
    } catch (e) { toast("Couldn't read this pick's starting artists: " + /** @type {Error} */ (e).message, "error"); return; }
    /** @type {HTMLElement} */ let body;
    let busy = false;
    const draw = () => {
      body.innerHTML = "";
      if (!seeds.length) {
        body.appendChild(el("p", "lib-facet-note", "Where this pick came from is kept from the next build on, and a stretch pick comes from no one artist. Rebuild today's picks, or use All Tune settings."));
        return;
      }
      body.appendChild(el("p", "lib-facet-note tune-intro", artist + " was suggested because you play " + seeds.join(" and ") + ". Each change rebuilds today's picks."));
      for (const name of seeds) {
        const state = (view.states || {})[name] || "none";
        const row = el("div", "tune-level");
        row.appendChild(el("div", "tune-level-name", name));
        const chips = el("div", "lib-chips tune-chips");
        for (const [as, word] of [["more", "More from " + name], ["never", "Never start from " + name]]) {
          const on = state === as;
          const b = /** @type {HTMLButtonElement} */ (el("button", "lib-chip" + (on ? " is-on" : ""), word));
          b.type = "button";
          b.setAttribute("aria-pressed", String(on));
          b.addEventListener("click", async () => {
            if (busy) return;   // one change at a time: two in flight could answer out of order
            busy = true;
            try {
              view = await call("/api/smart-picks/tune/artist", { name, as: on ? "none" : as, names: seeds });
              draw();
              toast(view.note || "Saved. Today's picks are being rebuilt.");
            } catch (e) { toast("Couldn't save: " + /** @type {Error} */ (e).message, "error"); }
            busy = false;
          });
          chips.appendChild(b);
        }
        row.appendChild(chips);
        body.appendChild(row);
      }
    };
    w.__openLibSheet("Tune: " + artist, (/** @type {HTMLElement} */ b) => { body = b; body.classList.add("tune-sheet"); draw(); }, (/** @type {HTMLElement} */ foot, /** @type {() => void} */ close) => {
      const all = button("All Tune settings", false);
      all.addEventListener("click", () => { close(); open(); });
      foot.append(all);
    });
  }

  // Where it opens from: Settings → Smart Picks → Tune, the screen's head, each pick (not the stretch one's alone).
  document.addEventListener("click", (ev) => { if (ev.target instanceof Element && ev.target.closest("#picks-tune")) open(); });
  function place() {
    const grid = document.getElementById("album-grid");
    if (!grid) return;
    const list = grid.querySelector(".pick-list");
    if (list && !grid.querySelector(".pick-tools")) {
      // Why these picks (smart-picks-why.js) and Tune, side by side at the head of the list.
      const row = el("div", "pick-tools");
      const why = /** @type {HTMLButtonElement} */ (el("button", "pick-secondary pick-why", "Why these picks"));
      why.type = "button";
      why.addEventListener("click", () => { if (w.__smartWhy) w.__smartWhy.open(); });
      const all = /** @type {HTMLButtonElement} */ (el("button", "pick-secondary pick-tune-all", "Tune"));
      all.type = "button";
      all.addEventListener("click", () => open());
      row.append(why, all);
      list.parentNode && list.parentNode.insertBefore(row, list);
    }
    for (const acts of Array.from(grid.querySelectorAll(".pick-list .pick-card-full .pick-actions"))) {
      if (acts.querySelector(".pick-tune")) continue;
      const card = /** @type {HTMLElement} */ (acts.closest(".pick-card"));
      const name = ((card.querySelector(".pick-artist") || {}).textContent || "").trim();
      if (!name) continue;
      const b = /** @type {HTMLButtonElement} */ (el("button", "pick-secondary pick-tune", "Tune"));
      b.type = "button";
      b.setAttribute("aria-label", "Tune: where " + name + " came from");
      b.addEventListener("click", (e) => { e.stopPropagation(); openPick(name); });
      const nope = acts.querySelector(".pick-block");
      acts.insertBefore(b, nope);
    }
  }
  const grid = document.getElementById("album-grid");
  if (grid) new MutationObserver(place).observe(grid, { childList: true, subtree: true });
  w.__smartTune = { open, openPick };
})();
