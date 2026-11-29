// @ts-check
/*
 * shelf-focus.js — how the Shelf's choices narrow it (a user's request, through the owner: "the choice between
 * Decades and actual years… and negative options, so excluding Compilations and Live"). Cut out of shelf-pick.js,
 * which reaches it through its hub as the other parts do.
 *
 *   EXCLUDES: a tile tapped once is chosen (brass), again is LEFT OUT (red, struck through), a third time is off — the
 *   Library Focus's cycle (app.js facetCycle), Rouen's green, red, clear. Within a tab the chosen ones are OR'd; a
 *   left-out one ALWAYS wins (an album that has it is gone, whatever else it has); a tab with only left-out ones keeps
 *   everything else. Tabs are AND'd. The same rule as the server's facetMatch and Mallard's ShelfFocus.kt.
 *   YEARS: the Years tab lists decades ("1970s") or single years ("1974"), as the switch above its tiles says, kept in
 *   localStorage "shelf-year-mode". Changing it lets the year choices go: a decade isn't a year.
 *
 *   const focus = ShelfFocus.create({ sel, typesOf, decadeOf, esc, TICK });
 *   focus.passes(a, skip), focus.stateOf(cat, id) "on"|"not"|"off", focus.cycle(cat, id), focus.off(cat, id),
 *   focus.clear(cat), focus.count(cat), focus.not, focus.yearOf(a), focus.yearMode(), focus.setYearMode(m),
 *   focus.yearName(id), focus.yearHTML(albums)
 */
(() => {
  "use strict";
  const CATS = ["genre", "artist", "year", "label", "type", "format", "fav"];
  /** @param {any} o */
  function create(o) {
    /** @type {Record<string, Set<any>>} The left-out ones, as `o.sel` holds the chosen ones. */
    const not = { genre: new Set(), artist: new Set(), year: new Set(), label: new Set(), type: new Set(), format: new Set(), fav: new Set() };
    let mode = "decade";
    try { if (localStorage.getItem("shelf-year-mode") === "year") mode = "year"; } catch (e) { /* storage blocked: decades */ }
    /** An album's place on the Years tab: its decade ("1970") or its year ("1974"); "none" when undated. @param {any} a */
    const yearOf = (a) => (mode === "year" ? (a.y ? String(a.y) : "none") : o.decadeOf(a));
    /** @type {Record<string, (a: any) => any[]>} What an album is, tab by tab. */
    const VALUES = {
      genre: (a) => a.g, artist: (a) => [a.b], year: (a) => [yearOf(a)], label: (a) => (a.l === null ? [] : [a.l]),
      type: (a) => o.typesOf(a), format: (a) => (a.fk ? [a.fk] : []), fav: (a) => (a.fv ? ["fav"] : []),
    };
    /** @param {string} cat @param {any} a */
    function match(cat, a) {
      const inc = o.sel[cat], exc = not[cat];
      if (!inc.size && !exc.size) return true;
      const vs = VALUES[cat](a);
      if (exc.size && vs.some((v) => exc.has(v))) return false;
      return !inc.size || vs.some((v) => inc.has(v));
    }
    /** @param {any} a @param {string} [skip] a tab left out (its own counts) */
    const passes = (a, skip) => CATS.every((c) => c === skip || match(c, a));
    /** @param {string} cat @param {any} id */
    const stateOf = (cat, id) => (o.sel[cat].has(id) ? "on" : not[cat].has(id) ? "not" : "off");
    /** Off, chosen, left out, off again. @param {string} cat @param {any} id */
    function cycle(cat, id) {
      if (o.sel[cat].has(id)) { o.sel[cat].delete(id); not[cat].add(id); return "not"; }
      if (not[cat].has(id)) { not[cat].delete(id); return "off"; }
      o.sel[cat].add(id); return "on";
    }
    /** @param {string} cat @param {any} id */
    const off = (cat, id) => { o.sel[cat].delete(id); not[cat].delete(id); };
    /** @param {string} cat */
    const clear = (cat) => { o.sel[cat].clear(); if (not[cat]) not[cat].clear(); };
    /** @param {string} cat */
    const count = (cat) => o.sel[cat].size + (not[cat] ? not[cat].size : 0);
    /** A year tile's name. @param {any} id */
    const yearName = (id) => (id === "none" ? "Undated" : mode === "year" ? String(id) : id + "s");
    /** The Years tab: the switch, then the decades or years the library has, newest first, then Undated. @param {any[]} albums */
    function yearHTML(albums) {
      const ys = [...new Set(albums.map(yearOf))];
      const ids = ys.filter((d) => d !== "none").sort((x, y) => +y - +x);
      if (ys.includes("none")) ids.push("none");
      if (!ids.length || ids[0] === "none") return '<p class="tiles-msg">No release years yet: LMS reads them from your files’ YEAR or DATE tags. Genres, Artists and Random work now.</p>';
      const sw = [["decade", "Decades"], ["year", "Years"]].map(([id, name]) => `<button class="g-sort y-mode" type="button" data-ymode="${id}" aria-pressed="${mode === id}">${name}</button>`).join("");
      return `<div class="g-sorts" role="group" aria-label="Decades or years">${sw}</div>` + ids.map((d) => `<button class="tile t-decade${d === "none" ? " undated" : ""}" type="button" data-cat="year" data-id="${d}" aria-pressed="false" aria-label="${d === "none" ? "Albums with no year" : mode === "year" ? d : "The " + d + "s"}">
          <span class="ch">${o.esc(yearName(d))}</span><span class="t-count"></span><span class="tick">${o.TICK}</span></button>`).join("");
    }
    /** @param {string} m "decade" or "year" */
    function setYearMode(m) {
      mode = m === "year" ? "year" : "decade";
      try { localStorage.setItem("shelf-year-mode", mode); } catch (e) { /* storage blocked: kept for this visit only */ }
      clear("year");
    }
    return { passes, stateOf, cycle, off, clear, count, not, yearOf, yearName, yearHTML, setYearMode, yearMode: () => mode };
  }
  /** @type {any} */ (globalThis).ShelfFocus = { create };   // window, in the page
})();
