// @ts-check
/*
 * shelf-pick.js — what is on the Shelf: the library as the server sends it (/api/shelf/albums), the choices on the
 * left that narrow it (genres, artists' letters, decades, labels, formats, favourites) and the order it is filed in
 * (shelf-order.js), and reading it again when it changes. Ported from the Roon build.
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 *   const pick = ShelfPick.create(h);   shelf.js, with the page's hub
 *   pick.buildList(), pick.renderTiles(keepScroll), pick.renderPick(), pick.loadLibrary(), pick.sel, pick.chosen(),
 *   pick.labelOf(cat, id), pick.albumCount(), pick.order(), pick.orderText(), pick.tabsFor(list), pick.lineOf(a),
 *   pick.ready(), pick.readyAt(), pick.libRev()
 */
(() => {
  "use strict";
  /** @param {any} h */
  function create(h) {
    const { $, esc, rng, hash, imageUrl, jget, TICK } = h;

    const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").concat(["#", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    const DISC = '<svg class="disc" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor" opacity=".16"/><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="1" opacity=".5"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 2.5v3.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    const SHUFFLE = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>';

    // ---- Library ---------------------------------------------------------------
    let genres = [];          // [{ name, count }], commonest first
    let labels = [];          // [{ name, count }], commonest first (v1.9.67)
    let kinds = [];           // [{ id, one, many }], what a release can be, as the server names them (v1.9.67)
    let albums = [];          // [{ o, t, a, k, g, b, y, l, c, ty }] in artist order
    let libRev = null;        // the Roon build's /api/live revision: none on this server (the signature is used)
    let ready = false;
    let readyAt = 0;          // when it first was: the playing record is put in front only soon after
    let fans = [];            // per genre: up to three image keys for its tile
    // What the genres, formats and favourites came from, and how many albums carried each (lib/shelf-routes.js).
    let facts = null;
    const FMT = /** @type {any} */ (window).ShelfFormat;
    /** The genres' order on their tab (v1.9.70-t5, the owner): "count" (how many, the default), "az" or "za". */
    let genreSort = "count";
    try { const g = localStorage.getItem("shelf-genre-sort"); if (g === "az" || g === "za") genreSort = g; }
    catch (e) { /* storage blocked: by how many, as before */ }
    let labelFans = [];       // per label: the same
    /** @type {string[]} */
    let favFan = [];          // the Favourites tile's: up to three of their covers (v1.9.70-t7)

    // ---- Choices ---------------------------------------------------------------
    // order holds one of label, year or random; empty is the artist order (the default).
    const sel = { genre: new Set(), artist: new Set(), year: new Set(), label: new Set(), type: new Set(), format: new Set(), fav: new Set(), order: new Set() };
    const NARROWING = ["genre", "artist", "year", "label", "type", "format", "fav"];
    /** The kinds of release an album is (v1.9.67-t4: several at once, a live compilation under both tiles); ["none"] for one no source says. */
    const NONE = ["none"];
    const typesOf = (a) => (a.ty && a.ty.length ? a.ty : NONE);
    /** A kind's name, for many (the tiles) or one (the back of a case), as the server names it; "none" is Unknown. @param {string} id @param {boolean} many */
    const kindName = (id, many) => { if (id === "none") return "Unknown"; const k = kinds.find((x) => x.id === id); return k ? (many ? k.many : k.one) : id; };
    /** The kinds the library has, in the server's order, then any it doesn't name (a later build's), then Unknown. */
    const kindsHere = () => {
      const have = new Set(albums.flatMap(typesOf));
      const named = kinds.map((k) => k.id).filter((id) => have.has(id));
      const other = [...have].filter((id) => id !== "none" && !named.includes(id)).sort();
      return named.concat(other, have.has("none") ? ["none"] : []);
    };
    const ORDERS = [["artist", "A → Z by artist", "As a shop files them: by the artist's name, then the title."],
      ["label", "By label and catalogue №", "Each label together, its releases in catalogue order. Albums with no label come last, by artist."],
      ["catno", "By catalogue №", "The numbers in order across every label, as a shop's stock list. Albums with no number come last, by artist."],
      ["year", "By year", "Oldest first. Albums with no year come last."],
      ["random", "Random order", "The shelf in a random order, as on the Random albums screen. Only the albums your other choices leave, if you have made any."]];
    const ORDER_TEXT = Object.fromEntries(ORDERS.map(([id, name]) => [id, name]));
    const order = () => [...sel.order][0] || "artist";
    let chosen = [];          // [cat, id] in the order chosen: the chips, and Undo
    let tab = "genre";
    let shuffleSeed = 1;
    let waitingText = "Reading your library…";

    const ord = window.ShelfOrder.create(() => labels, rng), decadeOf = ord.decadeOf, labelName = ord.labelName;   // shelf-order.js
    // What passes, the left-out choices and the Decades | Years switch (shelf-focus.js).
    const focus = window.ShelfFocus.create({ sel, typesOf, decadeOf, esc, TICK }), passes = focus.passes;
    /** The order's tabs: where a new letter, label or decade begins. @param {any[]} list */
    function tabsFor(list) {
      const by = order();
      const keyOf = by === "label" ? (a) => (a.l === null ? "" : labelName(a)) : by === "year" ? (a) => (a.y ? decadeOf(a) + "s" : "") : (a) => a.b;
      return list.map((a, i) => (by !== "random" && by !== "catno" && (i === 0 || keyOf(list[i - 1]) !== keyOf(a)) ? keyOf(a) : ""));
    }
    /** The back of the case's line under the title: its label, catalogue number and kind. @param {any} a */
    const lineOf = (a) => [labelName(a), a.c, ...(a.ty && a.ty.length ? a.ty.map((t) => kindName(t, false)) : [])].filter(Boolean).join(" · ");
    function buildList() {
      const out = albums.filter((a) => passes(a));
      const by = order();
      // The list arrives in artist order, and a stable sort keeps it within a label or a year.
      return by === "random" ? ord.shuffle(out, shuffleSeed) : by === "label" ? out.sort(ord.byLabel) : by === "catno" ? out.sort(ord.byCat) : by === "year" ? out.sort(ord.byYear) : out;
    }
    function labelOf(cat, id) {
      if (cat === "genre") return (genres[id] || { name: "?" }).name;
      if (cat === "label") return (labels[id] || { name: "?" }).name;
      if (cat === "type") return kindName(String(id), true);
      if (cat === "format") return String(id);
      if (cat === "fav") return "Favourites";
      if (cat === "order") return ORDER_TEXT[id] || String(id);
      if (cat === "year") return focus.yearName(id);
      return id;
    }
    function newSeed() { return ((Math.random() * 4294967295) >>> 0) || 1; }
    function toggle(cat, id) {
      const s = sel[cat];
      // One order at a time; the artist order is the default, and no chip.
      if (cat === "order") {
        if (order() === id) return;
        s.clear(); chosen = chosen.filter(([c]) => c !== "order");
        if (id !== "artist") { s.add(id); chosen.push([cat, id]); }
        if (id === "random") shuffleSeed = newSeed();
        h.refresh();
        return;
      }
      // Chosen, then left out, then off (shelf-focus.js); a chip stays while it is either.
      const st = focus.cycle(cat, id);
      if (st === "on") chosen.push([cat, id]); else if (st === "off") chosen = chosen.filter(([c, i]) => !(c === cat && i === id));
      h.refresh();
    }
    /** A choice taken off altogether, chosen or left out (a chip's ×, Undo). @param {string} cat @param {any} id */
    function drop(cat, id) { focus.off(cat, id); chosen = chosen.filter(([c, i]) => !(c === cat && i === id)); h.refresh(); }
    function clearCat(cat) { focus.clear(cat); chosen = chosen.filter(([c]) => c !== cat); h.refresh(); }
    function clearAll() { for (const k in sel) focus.clear(k); chosen = []; h.refresh(); }

    // ---- The selection centre ---------------------------------------------------
    const tilesEl = $("#tiles");
    // keepScroll: a re-read leaves the list where it was scrolled. Every caller follows with renderPick() (the counts).
    function renderTiles(keepScroll) {
      tilesEl.className = "tiles " + tab;
      let html;   // every tab below sets it
      if (!ready) {
        tilesEl.innerHTML = "";
        return;
      }
      if (tab === "genre") {
        // The genres in the order chosen (the owner, v1.9.70-t5): by how many (as sent), A to Z, or Z to A.
        const at = genres.map((g, i) => i);
        if (genreSort !== "count") at.sort((x, y) => genres[x].name.localeCompare(genres[y].name, undefined, { sensitivity: "base" }) * (genreSort === "za" ? -1 : 1));
        const sorts = [["count", "#N"], ["az", "A → Z"], ["za", "Z → A"]].map(([id, name]) =>
          `<button class="g-sort" type="button" data-sort="${id}" aria-pressed="${genreSort === id}">${name}</button>`).join("");
        const none = facts && facts.native && !facts.withGenres;
        html = none ? '<p class="tiles-msg">LMS gives none of your albums a genre: the genre comes from each file’s GENRE tag.</p>'
          : !genres.length ? '<p class="tiles-msg">No genres yet: LMS reads them from your files’ GENRE tags. Artists and Random work now.</p>'
          : `<div class="g-sorts" role="group" aria-label="Sort the genres">${sorts}</div>` + at.map((i) => { const g = genres[i]; return `<button class="tile t-genre" type="button" data-cat="genre" data-id="${i}" aria-pressed="false">
            <span class="fan" aria-hidden="true">${(fans[i] || []).map((k, n) => `<span class="m m${n}"><img src="${imageUrl(k, 500)}" alt="" loading="lazy" decoding="async"></span>`).join("")}</span>
            <span class="t-row"><span class="t-name">${esc(g.name)}</span><span class="t-count"></span></span><span class="tick">${TICK}</span></button>`; }).join("");
      } else if (tab === "artist") {
        html = LETTERS.map((l) => `<button class="tile t-letter" type="button" data-cat="artist" data-id="${l}" aria-pressed="false" aria-label="Artists under ${l === "#" ? "#: names starting with 0, or with no letter A to Z" : l}">
          <span class="ch">${l}</span><span class="t-count"></span><span class="tick">${TICK}</span></button>`).join("");
      } else if (tab === "year") {
        html = focus.yearHTML(albums);   // the decades or the years the library has, newest first, then Undated
      } else if (tab === "label") {
        // As the genre tiles: a fan of three covers, the name and how many (v1.9.67).
        html = labels.length ? labels.map((l, i) => `<button class="tile t-genre t-label" type="button" data-cat="label" data-id="${i}" aria-pressed="false">
            <span class="fan" aria-hidden="true">${(labelFans[i] || []).map((k, n) => `<span class="m m${n}"><img src="${imageUrl(k, 500)}" alt="" loading="lazy" decoding="async"></span>`).join("")}</span>
            <span class="t-row"><span class="t-name">${esc(l.name)}</span><span class="t-count"></span></span><span class="tick">${TICK}</span></button>`).join("")
          : '<p class="tiles-msg">Labels appear once the label scan has read them: switch Labels on in Settings → Labels.</p>';
      } else if (tab === "format") {
        // One tile an album, Mandarin's (v1.9.70-t7, the owner): "16/44.1", "DSD64 2CH", "MP3" — Roon's, read by native mode.
        const fmts = FMT.ordered(albums.map((a) => a.fx));
        html = !facts || !facts.native ? '<p class="tiles-msg">Formats are still being read: Mallard reads them from your tracks after each scan.</p>'
          : !fmts.length ? '<p class="tiles-msg">No formats yet: Mallard reads them from your tracks after each scan, so there is nothing to choose by yet.</p>'
          : fmts.map((k) => `<button class="tile t-decade t-type t-format" type="button" data-cat="format" data-id="${esc(k)}" aria-pressed="false">
          <span class="ch">${esc(k)}</span><span class="t-count"></span><span class="tick">${TICK}</span></button>`).join("");
      } else if (tab === "fav") {
        html = !facts || !facts.native ? '<p class="tiles-msg">No favourites yet: tap the heart on an album to add it.</p>'
          // A fan of their covers, as a genre's tile (v1.9.70-t7, the owner).
          : `<button class="tile t-genre t-fav" type="button" data-cat="fav" data-id="fav" aria-pressed="false">
            <span class="fan" aria-hidden="true">${favFan.map((k, n) => `<span class="m m${n}"><img src="${imageUrl(k, 500)}" alt="" loading="lazy" decoding="async"></span>`).join("")}</span>
            <span class="t-row"><span class="t-name">Favourites</span><span class="t-count"></span></span><span class="tick">${TICK}</span></button>`;
      } else if (tab === "type") {
        html = kindsHere().map((id) => `<button class="tile t-decade t-type${id === "none" ? " undated" : ""}" type="button" data-cat="type" data-id="${esc(id)}" aria-pressed="false">
          <span class="ch">${esc(kindName(id, true))}</span><span class="t-count"></span><span class="tick">${TICK}</span></button>`).join("");
      } else {
        // The order: one of four, the artist order by default (v1.9.67); Random keeps its reshuffle and the spin.
        html = ORDERS.map(([id, name, note]) => `<button class="tile t-order" type="button" data-cat="order" data-id="${id}" aria-pressed="false">${id === "random" ? SHUFFLE : ""}
            <span class="t-row"><span class="t-name">${name}</span></span>
            <span class="t-note">${note}</span><span class="tick">${TICK}</span></button>`).join("")
          + `<div class="rand-acts">
            <button class="act" type="button" id="reshuffle">Shuffle again</button>
          </div>
          <button class="spin-big" type="button" id="spin-big"><span class="disc-rot">${DISC}</span><span><b>Spin the shelf</b><span>It lands on something in three seconds</span></span></button>`;
      }
      tilesEl.innerHTML = html;
      if (!keepScroll) $("#tiles-wrap").scrollTop = 0;
    }
    function updateTiles() {
      let gCount = null, lCount = null, yCount = null, bCount = null, tCount = null, fCount = null, vCount = 0;
      if (tab === "genre") {
        gCount = new Array(genres.length).fill(0);
        for (const a of albums) if (passes(a, "genre")) for (const i of a.g) gCount[i]++;
      } else if (tab === "artist") {
        lCount = {};
        for (const a of albums) if (passes(a, "artist")) lCount[a.b] = (lCount[a.b] || 0) + 1;
      } else if (tab === "year") {
        yCount = {};
        for (const a of albums) if (passes(a, "year")) { const d = focus.yearOf(a); yCount[d] = (yCount[d] || 0) + 1; }
      } else if (tab === "label") {
        bCount = new Array(labels.length).fill(0);
        for (const a of albums) if (a.l !== null && passes(a, "label")) bCount[a.l]++;
      } else if (tab === "type") {
        tCount = {};
        for (const a of albums) if (passes(a, "type")) for (const t of typesOf(a)) tCount[t] = (tCount[t] || 0) + 1;
      } else if (tab === "format") {
        fCount = {};
        for (const a of albums) if (a.fk && passes(a, "format")) fCount[a.fk] = (fCount[a.fk] || 0) + 1;
      } else if (tab === "fav") {
        for (const a of albums) if (a.fv && passes(a, "fav")) vCount++;
      }
      for (const el of tilesEl.querySelectorAll(".tile")) {
        const cat = el.dataset.cat;
        const id = cat === "genre" || cat === "label" ? +el.dataset.id : el.dataset.id;
        const st = cat === "order" ? (order() === id ? "on" : "off") : focus.stateOf(cat, id);
        el.setAttribute("aria-pressed", st === "on" ? "true" : "false"); el.classList.toggle("is-not", st === "not");
        const c = el.querySelector(".t-count");
        let n = null;
        if (cat === "genre") n = gCount[id];
        else if (cat === "artist") n = lCount[id] || 0;
        else if (cat === "year") n = yCount[id] || 0;
        else if (cat === "label") n = bCount[id];
        else if (cat === "type") n = tCount[id] || 0;
        else if (cat === "format") n = fCount[id] || 0;
        else if (cat === "fav") n = vCount;
        if (c) c.textContent = n === null ? "" : String(n);
        el.classList.toggle("zero", n === 0);
      }
      const re = $("#reshuffle");
      if (re) re.disabled = order() !== "random" || h.N < 2;
    }
    function renderPick() {
      for (const t of document.querySelectorAll(".tab")) {
        const k = t.dataset.tab;
        t.setAttribute("aria-selected", k === tab ? "true" : "false");
        t.querySelector(".badge").textContent = focus.count(k) ? String(focus.count(k)) : "";
      }
      const filtered = NARROWING.some((c) => focus.count(c));
      $("#pick-sum").innerHTML = !ready ? esc(waitingText)
        : filtered ? `<b>${h.N.toLocaleString()}</b> of ${albums.length.toLocaleString()} albums on the shelf`
        : `The whole library · <b>${albums.length.toLocaleString()}</b> albums`;
      // a phone's way back to the shelf (v1.9.69-t1) says what it will show
      $("#pick-done").innerHTML = !ready ? "Show the shelf" : `Show <b>${h.N.toLocaleString()}</b> album${h.N === 1 ? "" : "s"}`;
      const shown = chosen.length > 7 ? chosen.slice(0, 6) : chosen;
      $("#chips").innerHTML = shown.map(([c, i]) => `<span class="chip${c !== "order" && focus.stateOf(c, i) === "not" ? " is-not" : ""}">${c === "order" || focus.stateOf(c, i) !== "not" ? "" : "<i>not</i>"}${c === "artist" ? "<i>Artists</i>" : ""}<span>${esc(labelOf(c, i))}</span><button class="x" type="button" data-cat="${c}" data-id="${esc(i)}" aria-label="Remove ${esc(labelOf(c, i))}">×</button></span>`).join("")
        + (chosen.length > 7 ? `<span class="chip more">+${chosen.length - 6} more</span>` : "");
      const cats = new Set(chosen.map(([c]) => c));
      $("#reset-all").classList.toggle("hidden", !(chosen.length >= 2 && cats.size >= 2));
      const n = focus.count(tab), yrs = focus.yearMode() === "year" ? ["year", "years"] : ["decade", "decades"];
      const noun = { genre: ["genre", "genres"], artist: ["letter", "letters"], year: yrs, label: ["label", "labels"], type: ["type", "types"],
        format: ["format", "formats"], fav: ["choice", "choices"] }[tab];
      $("#sec-note").textContent =
        tab === "order" ? (order() === "random" ? "On: the shelf is shuffled" : "How the shelf is filed. One order at a time.")
        : n ? `${n} ${noun[n === 1 ? 0 : 1]} ${focus.not[tab] && focus.not[tab].size === n ? "left out" : "chosen"}`
        : tab === "artist" ? "Tap letters. # holds names that start with 0, or have no letter A–Z."
        : tab === "year" ? `Tap ${yrs[1]}: once to choose, again to leave out.`
        : tab === "label" ? "Tap labels. Choose as many as you like; the Order tab files the shelf by label."
        : tab === "type" ? "Tap kinds of release: once to choose, again to leave out (Albums, but not Compilations or Live)."
        : tab === "format" ? "Tap formats. Choose as many as you like."
        : tab === "fav" ? "Your favourites: the albums you have hearted in Mallard."
        : "Tap once to choose, again to leave out. Choose as many as you like.";
      $("#sec-clear").classList.toggle("hidden", tab === "order" || n < 2);
      updateTiles();
    }
    // A genre's little fan of covers: one that will not load is left out.
    tilesEl.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.parentNode.remove(); }, true);
    tilesEl.addEventListener("click", (e) => {
      if (e.target.closest("#spin-big")) { h.spin(1, 2.4); return; }
      const ym = e.target.closest(".y-mode");   // Decades | Years: a decade isn't a year, so the year choices go
      if (ym) { focus.setYearMode(ym.dataset.ymode); chosen = chosen.filter(([c]) => c !== "year"); renderTiles(true); h.refresh(); return; }
      const gs = e.target.closest(".g-sort");
      if (gs) {
        genreSort = gs.dataset.sort;
        try { localStorage.setItem("shelf-genre-sort", genreSort); } catch (err) { /* storage blocked: kept for this visit only */ }
        renderTiles(true); renderPick();
        return;
      }
      if (e.target.closest("#reshuffle")) { shuffleSeed = newSeed(); h.refresh(); return; }
      const t = e.target.closest(".tile");
      if (t) toggle(t.dataset.cat, t.dataset.cat === "genre" || t.dataset.cat === "label" ? +t.dataset.id : t.dataset.id);
    });
    for (const t of document.querySelectorAll(".tab")) t.addEventListener("click", () => { tab = t.dataset.tab; renderTiles(); renderPick(); });
    $("#chips").addEventListener("click", (e) => {
      const x = e.target.closest(".x");
      if (!x) return;
      // An order's chip taken off is the artist order again.
      if (x.dataset.cat === "order") toggle("order", "artist");
      else drop(x.dataset.cat, x.dataset.cat === "genre" || x.dataset.cat === "label" ? +x.dataset.id : x.dataset.id);
    });
    $("#sec-clear").addEventListener("click", () => clearCat(tab));
    $("#reset-all").addEventListener("click", clearAll);
    $("#note-reset").addEventListener("click", clearAll);
    // Undo takes back the last choice that NARROWED the shelf (an order only refiles it).
    $("#undo").addEventListener("click", () => {
      const last = [...chosen].reverse().find(([c]) => c !== "order");
      if (last) drop(last[0], last[1]);
    });

    // ---- Reading the library, and keeping up with it -------------------------------
    let loading = null;
    let libSig = null;        // what the server says the list it sent holds
    let retryMs = 5000;
    function loadLibrary() {
      if (loading) return loading;
      loading = (async () => {
        try {
          const j = await jget("/api/shelf/albums" + (ready && libSig ? "?sig=" + encodeURIComponent(libSig) : ""));
          retryMs = 5000;
          // Nothing the shelf shows has changed: nothing to redraw.
          if (j.same) { libRev = j.rev || libRev; return; }
          // Choices are kept by NAME: a genre can sit at another place in the new list.
          const namesChosen = new Map([...sel.genre].map((i) => [i, genres[i] ? genres[i].name : null]));
          const labelsChosen = new Map([...sel.label].map((i) => [i, labels[i] ? labels[i].name : null]));
          genres = Array.isArray(j.genres) ? j.genres : [];
          labels = Array.isArray(j.labels) ? j.labels : [];
          kinds = Array.isArray(j.kinds) ? j.kinds : [];
          facts = j.facts || null;
          albums = Array.isArray(j.albums) ? j.albums : [];
          for (const a of albums) a.fk = FMT.keyOf(a.fx);   // its Formats tile, worked out once a list (shelf-format.js)
          { const t = $('.tab[data-tab="type"]'); if (t) t.hidden = !albums.some((a) => a.ty && a.ty.length); }   // Types only if an album has a kind (Lyrion 8.4+), as Mallard
          libRev = j.rev || null;
          libSig = j.sig || null;
          const at = new Map(genres.map((g, i) => [g.name, i]));
          const moved = (i) => { const n = namesChosen.get(i); return n != null && at.has(n) ? at.get(n) : -1; };
          sel.genre = new Set([...sel.genre].map(moved).filter((i) => i > -1)); focus.not.genre = new Set([...focus.not.genre].map(moved).filter((i) => i > -1));
          const atL = new Map(labels.map((l, i) => [l.name, i]));
          const movedL = (i) => { const n = labelsChosen.get(i); return n != null && atL.has(n) ? atL.get(n) : -1; };
          sel.label = new Set([...sel.label].map(movedL).filter((i) => i > -1)); focus.not.label = new Set([...focus.not.label].map(movedL).filter((i) => i > -1));
          chosen = chosen.map(([c, i]) => (c === "genre" ? [c, moved(i)] : c === "label" ? [c, movedL(i)] : [c, i]))
            .filter(([c, i]) => (c !== "genre" && c !== "label") || i > -1);
          // A decade or year, kind or format the library no longer has has no tile to un-tick, chosen or left out: let it go;
          // and Favourites with native mode off (v1.9.70-t5).
          const keep = (cat, have) => { sel[cat] = new Set([...sel[cat]].filter((v) => have.has(v))); focus.not[cat] = new Set([...focus.not[cat]].filter((v) => have.has(v))); };
          keep("year", new Set(albums.map(focus.yearOf)));
          keep("type", new Set(albums.flatMap(typesOf)));
          keep("format", new Set(albums.map((a) => a.fk).filter(Boolean)));
          if (!facts || !facts.native) focus.clear("fav");
          chosen = chosen.filter(([c, i]) => !["year", "type", "format", "fav"].includes(c) || focus.stateOf(c, i) !== "off");
          // Three covers for each genre's tile, spread through its albums; and each label's.
          const fanOf = (name, keys) => {
            const out = [], step = Math.max(1, Math.floor(keys.length / 3)), start = hash(name) % Math.max(1, keys.length);
            for (let n = 0; n < Math.min(3, keys.length); n++) out.push(keys[(start + n * step) % keys.length]);
            return out;
          };
          const keysOf = genres.map(() => []), keysOfL = labels.map(() => []);
          for (const a of albums) if (a.k) {
            for (const gi of a.g) if (keysOf[gi]) keysOf[gi].push(a.k);
            if (a.l !== null && keysOfL[a.l]) keysOfL[a.l].push(a.k);
          }
          fans = keysOf.map((keys, gi) => fanOf(genres[gi].name, keys));
          labelFans = keysOfL.map((keys, li) => fanOf(labels[li].name, keys));
          favFan = fanOf("Favourites", albums.filter((a) => a.fv && a.k).map((a) => a.k));
          const wasReady = ready;
          if (!wasReady) readyAt = Date.now();
          ready = true;
          renderTiles(wasReady);
          h.refresh({ reread: wasReady });
          if (!wasReady) {
            // Somewhere in the middle rather than at "A", until the record playing is put in front.
            if (h.N > 1 && order() !== "random") { h.p = h.target = Math.floor(Math.random() * h.N); h.kick(); h.updateInfo(true); }
            h.player.poll();
          }
        } catch (e) {
          // Switched off in Settings while it was open: /shelf now says so, and how to switch it back on.
          if (e.status === 403) { location.reload(); return; }
          // After the first read, a failed re-read leaves the shelf as it is; the next check asks again.
          if (!ready) {
            const unpaired = e.status === 503 && /connected|paired/i.test(e.message);
            const building = e.status === 503 && !unpaired;
            waitingText = unpaired ? "Waiting for LMS…" : building ? "Reading your library…" : "Mallard didn’t answer. Trying again…";
            renderPick();
            if (unpaired) h.showNote("Waiting for LMS", "The shelf fills as soon as Mallard reaches your Lyrion Music Server and has read your library.", false);
            else if (building) h.showNote("Reading your library", "Mallard is still reading your library, or hasn’t found any albums in it yet. The shelf fills as soon as there are some.", false);
            else h.showNote("Can’t reach Mallard", "Mallard didn’t answer. The shelf keeps trying.", false);
            // Asked again, less often the longer it waits.
            setTimeout(loadLibrary, retryMs);
            retryMs = Math.min(60000, retryMs * 2);
          }
        } finally {
          loading = null;
        }
      })();
      return loading;
    }

    return { sel, buildList, labelOf, renderTiles, renderPick, loadLibrary, order, tabsFor, lineOf, labelName, stateOf: focus.stateOf,
      orderText: () => ORDER_TEXT[order()],
      genreOf: (/** @type {any} */ a) => window.ShelfFaces.spineGenre(genres, a),   // its spine's genre (item 216)
      chosen: () => chosen, albumCount: () => albums.length, ready: () => ready, readyAt: () => readyAt, libRev: () => libRev };
  }

  window.ShelfPick = { create };
})();
