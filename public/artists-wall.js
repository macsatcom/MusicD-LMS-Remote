/*
 * artists-wall.js — every artist (owner, bug-list item 161): the bottom bar's Artists button, after Library. Every act
 * the library's albums are credited to, as round pictures (the first album's cover) in the shared album grid, a name
 * and how many albums under each; read a page at a time from /api/artists as the page nears its end. A row at the top
 * finds an artist (the whole library, not the pages read) and goes round A to Z, Most albums and Random. A tap opens the
 * artist's page (app.js __showArtistAlbums), whose Back brings the wall back as it was. Mallard's ArtistsScreen is the
 * same screen. A file of its own because app.js only shrinks (tools/quality).
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 */
(() => {
  const SORTS = ["az", "albums", "random"];
  const WORD = { az: "A–Z", albums: "Most albums", random: "Random" };
  const PAGE = 120;
  const SIZE = Math.min(500, Math.max(300, Math.ceil((190 * (window.devicePixelRatio || 1)) / 100) * 100));
  const w = /** @type {any} */ (window);
  const grid = document.getElementById("album-grid");
  const main = document.querySelector("main");
  const root = document.documentElement;
  if (!grid) return;

  let sort = "az";
  try { const s = localStorage.getItem("mallard-artists-sort"); if (s && SORTS.includes(s)) sort = s; } catch (e) { /* optional */ }
  let seed = 1 + Math.floor(Math.random() * 100000);
  let find = "", have = 0, total = -1, loading = false, seq = 0, timer = 0;
  /** @type {HTMLInputElement|null} */ let input = null;
  /** @type {HTMLButtonElement|null} */ let sortBtn = null;

  /** @param {string} tag @param {string} [cls] @param {string} [text] */
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  /** The wall is on screen: its tiles in the grid, and no artist's page over it. */
  const active = () => !!grid.querySelector(".artists-tools") && !(w.__inArtistView && w.__inArtistView());
  const heading = () => { const c = document.getElementById("album-count"); if (c) { c.textContent = total < 0 ? "Artists" : "Artists · " + total; c.classList.remove("hidden"); } };

  /** One act's tile: the round picture (or the name's first letter), the name, how many albums. @param {any} a */
  function tile(a) {
    const b = /** @type {HTMLButtonElement} */ (el("button", "album artist-tile"));
    b.type = "button";
    b.setAttribute("aria-label", a.name);
    const art = el("div", "album-art-wrap is-round");
    const letter = () => art.appendChild(el("span", "artist-tile-letter", String(a.name || "?").trim().charAt(0).toUpperCase()));
    if (a.image_key) {
      const img = /** @type {HTMLImageElement} */ (el("img"));
      img.loading = "lazy"; img.alt = ""; img.decoding = "async";
      img.src = "/api/image/" + encodeURIComponent(a.image_key) + "?size=" + SIZE;
      img.onerror = () => { img.remove(); letter(); };
      art.appendChild(img);
    } else letter();
    const meta = el("div", "album-meta");
    meta.append(el("div", "album-title", a.name), el("div", "album-artist", a.albumCount === 1 ? "1 album" : a.albumCount + " albums"));
    b.append(art, meta);
    b.addEventListener("click", () => { if (w.__showArtistAlbums) w.__showArtistAlbums(a.name); });
    return b;
  }

  /** The find field and the Sort button, across the top of the grid. */
  function tools() {
    const row = el("div", "artists-tools");
    input = /** @type {HTMLInputElement} */ (el("input", "artists-find"));
    input.type = "search"; input.placeholder = "Find an artist…"; input.setAttribute("aria-label", "Find an artist");
    input.autocomplete = "off"; input.spellcheck = false; input.value = find;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => { const q = input ? input.value.trim() : ""; if (q !== find) { find = q; more(true); } }, 250);
    });
    sortBtn = /** @type {HTMLButtonElement} */ (el("button", "lib-ctl artists-sort", WORD[/** @type {"az"} */ (sort)]));
    sortBtn.type = "button";
    sortBtn.addEventListener("click", () => {
      sort = SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length];
      if (sort === "random") seed = 1 + Math.floor(Math.random() * 100000);
      try { localStorage.setItem("mallard-artists-sort", sort); } catch (e) { /* optional */ }
      if (sortBtn) sortBtn.textContent = WORD[/** @type {"az"} */ (sort)];
      more(true);
    });
    row.append(input, sortBtn);
    return row;
  }

  /** The next page, or the first ([fresh]: a new order or find starts the wall again). @param {boolean} fresh */
  async function more(fresh) {
    if (!fresh && (!active() || loading || (total >= 0 && have >= total))) return;
    const mine = fresh ? ++seq : seq;
    if (fresh) { have = 0; total = -1; grid.querySelectorAll(".artist-tile, .artists-none").forEach((t) => t.remove()); }
    loading = true;
    try {
      const r = await fetch("/api/artists?sort=" + sort + "&offset=" + have + "&limit=" + PAGE + (sort === "random" ? "&seed=" + seed : "") + (find ? "&q=" + encodeURIComponent(find) : ""));
      const j = await r.json();
      if (mine !== seq || !grid.querySelector(".artists-tools")) return;
      if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      const frag = document.createDocumentFragment();
      for (const a of j.artists || []) frag.appendChild(tile(a));
      grid.appendChild(frag);
      have += (j.artists || []).length;
      total = typeof j.total === "number" ? j.total : have;
      heading();
      if (find && total === 0) grid.appendChild(el("div", "artists-none", "No artist matches “" + find + "”"));
    } catch (e) {
      if (mine === seq && w.__showToast) w.__showToast("Couldn't load artists: " + (e instanceof Error ? e.message : String(e)), "error");
    } finally {
      if (mine === seq) loading = false;
    }
    // A page that doesn't fill the screen: the next at once.
    if (mine === seq && main && have < total && main.scrollHeight <= main.clientHeight + 600) more(false);
  }
  if (main) main.addEventListener("scroll", () => {
    if (main.scrollTop + main.clientHeight >= main.scrollHeight - 600) more(false);
  }, { passive: true });

  /** The wall: the grid taken (app.js enterFullWall: every other screen left), the tools, the first page. */
  function showArtists() {
    if (!w.__enterFullWall) return;
    if (active()) { if (main) main.scrollTo({ top: 0, behavior: "smooth" }); return; }
    w.__enterFullWall("Artists");
    seq++; loading = false; find = "";
    grid.appendChild(tools());
    root.classList.add("tn-artists");
    more(true);
  }
  // Lit while the wall is the screen: another screen taking the grid, or an artist's page over it, puts it out.
  new MutationObserver(() => root.classList.toggle("tn-artists", active())).observe(grid, { childList: true });
  w.__showArtists = showArtists;   // the bottom bar's Artists (touch-nav.js)
})();
