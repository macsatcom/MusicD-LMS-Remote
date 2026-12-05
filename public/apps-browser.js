/*
 * apps-browser.js — every LMS plugin's menus in the web app: the side menu's "Apps & radio", the twin of Mallard's
 * Apps and Radio screens (AppsScreen.kt), over the same server engine (lib/apps.js; /api/apps, /api/apps/browse,
 * /api/apps/act, /api/apps/search). The page holds only the engine's opaque tokens, never an LMS command.
 *
 * A menu's rows, as the engine shapes them (lib/apps.js shapeRow):
 *   node      opens its menu                       playable  tap plays (a touch-to-play row) or opens; ▶ and ⋯
 *   search    asks for a term in its own words    choice    a radio button or checkbox, set on a tap
 *   link      opens in a new tab                   text      just words
 * An expired token (410: menus live 30 minutes, under LMS's own cache) goes back to the list and says so; a plugin
 * that didn't answer (503) says that, rather than failing silently.
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 */
(() => {
  const overlay = document.getElementById("apps-overlay");
  const body = document.getElementById("apps-body");
  const titleEl = document.getElementById("apps-title");
  const backBtn = document.getElementById("apps-back");
  const tabsEl = document.getElementById("apps-tabs");
  const row = document.getElementById("menu-item-apps");
  if (!overlay || !body) return;

  const PAGE = 100;
  /** The Pitchfork Reviews plugin's tag (SimonArnold002): with it, the side menu's Pitchfork row opens it. */
  const PITCHFORK_APP = "pitchforkreviews";
  // The menus opened, deepest last: { title, token, term, start, menu } — Back pops one.
  let stack = [];
  let kind = "app";
  let lockWas = "";

  const zone = () => { const z = document.getElementById("zone-select"); return (z && z.value) || ""; };
  const toast = (msg, type) => { if (window.__showToast) window.__showToast(msg, type); };
  const imgSrc = (r, size) => (r.image_key ? `/api/image/${encodeURIComponent(r.image_key)}?size=${size}` : r.image_path || "");
  const CHEVRON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>';
  const PLAY = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const MORE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  // The app's own icons for the MPP's rows (row.symbol: Listen Later's folders and its Settings), in the app's colours
  // in place of the plugin's black-and-white pictures (the owner); Mallard draws the same ones (AppsScreen.kt).
  const SYM = {
    later: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    wishlist: '<circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M3 4h2l2.4 11h10.2l2-8H6.2"/>',
    played: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  };
  const symbol = (/** @type {string} */ name) => { const e = document.createElement("span"); e.className = "app-ico app-sym";
    e.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SYM[name] || SYM.later}</svg>`; return e; };

  async function call(url, body) {
    const r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || `HTTP ${r.status}`); e.status = r.status; e.expired = !!j.expired; throw e; }
    return j;
  }
  /** A failure said in words: an expired menu goes back to the list. */
  function failed(e) {
    if (e.status === 410 || e.expired) { toast("That menu has expired — opening it again"); showList(); return; }
    toast(e.message || "The plugin didn’t answer", "error");
  }

  function open() {
    lockWas = document.body.style.overflow;
    overlay.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    direct = false;
    showList();
  }
  /** One plugin opened straight to its own menu (the side menu's Pitchfork row, below): Back from its top closes. @param {any} a */
  function openApp(a) {
    lockWas = document.body.style.overflow;
    overlay.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    direct = true; stack = [];
    push(a.name, a.go);
  }
  /** Opened straight to one plugin, not to the list. */
  let direct = false;
  function close() {
    overlay.classList.add("hidden");
    document.body.style.overflow = lockWas;
    stack = [];
  }
  overlay.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-apps-close]")) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !overlay.classList.contains("hidden")) { if (stack.length) back(); else close(); } });
  if (backBtn) backBtn.addEventListener("click", back);
  if (row) row.addEventListener("click", () => { const m = document.getElementById("menu-overlay"); if (m) m.querySelector("[data-menu-close]")?.click(); open(); });
  if (tabsEl) tabsEl.addEventListener("click", (e) => { const b = e.target.closest("[data-kind]"); if (b) { kind = b.dataset.kind; showList(); } });

  function head(title) {
    titleEl.textContent = title;
    if (backBtn) backBtn.hidden = !stack.length;
    if (tabsEl) {
      tabsEl.hidden = !!stack.length;
      for (const b of tabsEl.querySelectorAll("[data-kind]")) b.setAttribute("aria-pressed", String(b.dataset.kind === kind));
    }
  }
  function say(text) { body.innerHTML = ""; const p = document.createElement("p"); p.className = "qb-notice"; p.textContent = text; body.appendChild(p); }

  // ITEM 56 (owner: "UI is refreshing repeatedly when returning to screens"): Back draws the page it left, at the place it
  // was scrolled to, at once, and reads it again quietly behind, drawing again only when what it shows changed (a list
  // whose rows are places, Listening History's, moves with each play). The apps list is drawn from the last answer too.
  const sheet = overlay.querySelector(".qobuz-sheet");
  /** @type {{ zone: string, j: any }|null} */ let listKept = null;
  /** What a menu shows (never its tokens, minted afresh each time). @param {any} m */
  const sigOf = (m) => JSON.stringify([m.title, m.notice, m.total, (m.rows || []).map((/** @type {any} */ r) => [r.title, r.subtitle, r.image_key, r.kind])]);

  /** The plugins LMS offers this player (apps) or its radio. */
  async function showList() {
    stack = [];
    head("Apps & radio");
    const z = zone(), kept = listKept && listKept.zone === z ? listKept.j : null;
    if (kept) drawList(kept); else say("Reading your server’s apps…");
    let j;
    try { j = await call("/api/apps?zone=" + encodeURIComponent(z)); } catch (e) { if (!kept) say(e.message || "Couldn’t read the apps"); return; }
    if (stack.length) return;   // a plugin opened meanwhile
    listKept = { zone: z, j };
    if (!kept || JSON.stringify(kept) !== JSON.stringify(j)) drawList(j);
  }
  /** @param {any} j */
  function drawList(j) {
    // the Radio tab only while Lyrion lists radio (owner, 2 Dec: removed the radio plugin, the tab stayed)
    const radio = tabsEl && tabsEl.querySelector('[data-kind="radio"]');
    if (radio) radio.classList.toggle("hidden", !(j.radio || []).length);
    if (kind === "radio" && !(j.radio || []).length) { kind = "app"; if (tabsEl) for (const b of tabsEl.querySelectorAll("[data-kind]")) b.setAttribute("aria-pressed", String(b.dataset.kind === kind)); }
    const list = (kind === "radio" ? j.radio : j.apps) || [];
    body.innerHTML = "";
    if (!list.length) { say(kind === "radio" ? "LMS offers no radio here." : "No apps yet — install plugins in Settings → LMS server → Plugins, then come back."); return; }
    const box = document.createElement("div"); box.className = "qb-nodes";
    for (const a of list) box.appendChild(nodeRow(a.name, imgSrc(a, 96), () => push(a.name, a.go), a.glyph));
    body.appendChild(box);
  }

  function nodeRow(title, src, onTap, glyph) {
    const b = document.createElement("button"); b.type = "button"; b.className = "qb-node app-node";
    if (src && glyph && window.Glyph) b.appendChild(window.Glyph.glyphTile(src));   // a plugin's icon, in the app's colours (glyph.js)
    else if (src) { const i = document.createElement("img"); i.className = "app-ico"; i.alt = ""; i.loading = "lazy"; i.src = src; i.onerror = () => i.remove(); b.appendChild(i); }
    const t = document.createElement("span"); t.className = "qb-node-title"; t.textContent = title || "…";
    const c = document.createElement("span"); c.className = "qb-chevron"; c.innerHTML = CHEVRON;
    b.append(t, c);
    b.addEventListener("click", onTap);
    return b;
  }

  /** Open a menu (with a search term, for a search row), one level deeper. */
  async function push(title, token, term) {
    const was = stack[stack.length - 1];
    if (was && sheet) was.scroll = sheet.scrollTop;
    stack.push({ title, token, term: term || "", start: 0, menu: null, at: 0 });
    await load(false);
  }
  async function back() {
    stack.pop();
    if (!stack.length) return direct ? close() : showList();
    const top = stack[stack.length - 1];
    if (!top.menu || Date.now() - top.at > 25 * 60 * 1000) return load(false);   // its tokens live 30 minutes
    head(top.menu.title || top.title);
    draw(top);
    if (sheet) sheet.scrollTop = top.scroll || 0;
    await load(false, true);
  }

  /** The top menu read (again, with [more]: its next page added; [quiet]: drawn already, drawn again only if it changed). */
  async function load(more, quiet) {
    const top = stack[stack.length - 1];
    if (!quiet) head(top.title);
    if (!more && !quiet) say("Reading…");
    const start = more ? top.menu.rows.length : 0, count = quiet ? Math.max(PAGE, (top.menu.rows || []).length) : PAGE;
    let j;
    try {
      j = top.term ? await call("/api/apps/search", { token: top.token, term: top.term, zone_or_output_id: zone(), start, count })
        : await call(`/api/apps/browse?token=${encodeURIComponent(top.token)}&zone=${encodeURIComponent(zone())}&start=${start}&count=${count}`);
    } catch (e) { if (quiet) return; if (!more) stack.pop(); failed(e); if (!more && stack.length) load(false); else if (!more) showList(); return; }
    if (stack[stack.length - 1] !== top) return;   // gone on meanwhile
    const m = j.menu || j;
    top.at = Date.now();
    if (quiet) { const same = sigOf(m) === sigOf(top.menu); top.menu = m; if (same) return; }   // the same rows: what is shown stays
    else if (more && top.menu) top.menu.rows = top.menu.rows.concat(m.rows || []); else top.menu = m;
    if (m.title && !more) head(m.title);
    draw(top);
  }

  function draw(top) {
    const m = top.menu;
    body.innerHTML = "";
    if (m.notice) { const p = document.createElement("p"); p.className = "qb-notice"; p.textContent = m.notice; body.appendChild(p); }
    const rows = m.rows || [];
    if (!rows.length && !m.notice) say("Nothing here.");
    // an album grid — the Library's tiles and columns for any menu that is mostly albums (the owner: "the same grid layout
    // per screen size"); "grid" is the engine's older word for it
    const albums = (m.layout === "albums" || m.layout === "grid") && !!window.__buildAlbumTile, grid = !albums && m.layout === "grid";
    // an album grid (Listen Later's folders, the owner: "as album grids like other album grid screens"): the Library's tiles
    // in a grid, what isn't an album (a plugin's "View: Genre (tap to change)", Refresh) is a line above it (r.line)
    if (albums && rows.some((r) => r.line)) { const top = document.createElement("div"); top.className = "qb-nodes app-lines"; for (const r of rows) if (r.line) top.appendChild(line(r)); body.appendChild(top); }
    const box = document.createElement("div"); box.className = albums ? "album-grid app-albums" : grid ? "qb-grid" : "qb-nodes";
    for (const r of rows) if (!(albums && r.line)) box.appendChild(albums ? albumTile(r) : grid && (r.kind === "playable" || r.kind === "node") ? tile(r) : line(r));
    body.appendChild(box);
    if (rows.length < (m.total || 0)) {
      const b = document.createElement("button"); b.type = "button"; b.className = "qb-act-btn app-more"; b.textContent = `More (${rows.length} of ${m.total})`;
      b.addEventListener("click", () => load(true));
      body.appendChild(b);
    }
  }

  /** A row's tap: open it, play it, ask for a term, set it, or follow its link. */
  function tap(r) {
    // a library album the MPP recognised (Listen Later's saved albums): the app's own album page
    // (closing the sheet first, as Favourites does: the album page sits under it otherwise)
    if (r.album && Number.isInteger(r.album.offset) && window.__openAlbum) { close(); return window.__openAlbum(r.album, { source: "apps" }); }
    // any other album or playlist: the app's album page, filled from the plugin (app-album.js), over this sheet
    if (r.album_page && r.go && window.__openAppAlbum) return window.__openAppAlbum(r);
    if (r.release && r.go && window.__openRelease) return window.__openRelease(r, tap, () => push(r.title, r.go));   // its first match (item 192)
    if (r.kind === "node" && r.go) return push(r.title, r.go);
    if (r.kind === "playable") return r.tap_plays || !r.go ? act(r.play || r.add, "Playing") : push(r.title, r.go);
    if (r.kind === "search" && r.search) {
      // the one search (owner, item 55: a plugin's search "must use the Mallard search"): this app's section first
      const here = stack[stack.length - 1], tag = here && here.menu && here.menu.tag;
      if (window.__openSearch) { window.__appSearchFirst = tag || null; close(); window.__openSearch(); return; }
      const term = window.prompt(r.prompt || r.title || "Search");
      if (term && term.trim()) push(`“${term.trim()}”`, r.search, term.trim());
      return;
    }
    if (r.kind === "choice" && r.do) return act(r.do, null).then(() => load(false));
    if (r.kind === "do" && r.do) return act(r.do, r.title);   // a context menu's command: run, said, back as the plugin asks
    if (r.kind === "link" && r.weblink) window.open(r.weblink, "_blank", "noopener");
    if (r.more) return push(r.title, r.more);
  }

  /** @param {any} r @param {(r: any) => any} [onTap] what a tap does (the search's rows open the sheet) */
  function line(r, onTap = tap) {
    const b = document.createElement("div"); b.className = "qb-node app-row" + (r.kind === "text" ? " is-text" : "");
    b.setAttribute("role", r.kind === "text" ? "note" : "button");
    if (r.kind !== "text") b.tabIndex = 0;
    const src = r.symbol ? "" : imgSrc(r, 120);
    if (r.symbol) b.appendChild(symbol(r.symbol));
    else if (r.covers && r.covers.length > 1) b.appendChild(mosaic(r.covers, "app-ico"));   // a playlist's first four albums (item 75)
    else if (src && r.glyph && window.Glyph) b.appendChild(window.Glyph.glyphTile(src));   // a plugin's icon, in brass (glyph.js)
    else if (src) { const i = document.createElement("img"); i.className = "app-ico"; i.alt = ""; i.loading = "lazy"; i.src = src; i.onerror = () => i.remove(); b.appendChild(i); }
    if (r.kind === "choice") { const c = document.createElement("span"); c.className = "app-choice" + (r.choice === "checkbox" ? " box" : "") + (r.selected ? " on" : ""); b.appendChild(c); }
    const meta = document.createElement("span"); meta.className = "app-meta";
    const t = document.createElement("span"); t.className = "qb-node-title"; t.textContent = r.title || "…"; meta.appendChild(t);
    if (r.subtitle) { const s = document.createElement("span"); s.className = "app-sub"; s.textContent = r.subtitle; meta.appendChild(s); }
    b.appendChild(meta);
    if (r.kind === "playable") b.appendChild(playButtons(r));
    else if (r.kind === "node" || r.kind === "search" || r.kind === "link") { const c = document.createElement("span"); c.className = "qb-chevron"; c.innerHTML = CHEVRON; b.appendChild(c); }
    if (r.kind !== "text") {
      b.addEventListener("click", (e) => { if (!e.target.closest(".app-btn")) onTap(r); });
      b.addEventListener("keydown", (e) => { if (e.key === "Enter") onTap(r); });
      const items = menuItems(r);   // a long press: the row's menu, as Mallard's AppListRow (item 194)
      if (items.length && window.__addLongPress) window.__addLongPress(b, () => menu(b, items));
    }
    return b;
  }

  /** A 2x2 of [keys]' covers (a ListenBrainz playlist's, item 75) as one picture, classed [cls]. @param {string[]} keys @param {string} cls */
  function mosaic(keys, cls) {
    const m = document.createElement("span"); m.className = cls + " is-mosaic"; m.dataset.mosaic = String(Math.min(4, keys.length));
    for (const k of keys.slice(0, 4)) { const i = document.createElement("img"); i.alt = ""; i.loading = "lazy"; i.src = `/api/image/${encodeURIComponent(k)}?size=120`; m.appendChild(i); }
    return m;
  }
  window.__coverMosaic = mosaic;

  function tile(r) {
    const b = document.createElement("button"); b.type = "button"; b.className = "qb-tile app-tile";
    const art = document.createElement("span"); art.className = "app-tile-art";
    const src = imgSrc(r, 300);
    if (src) { const i = document.createElement("img"); i.alt = ""; i.loading = "lazy"; i.src = src; i.onerror = () => i.remove(); art.appendChild(i); }
    const t = document.createElement("span"); t.className = "app-tile-t"; t.textContent = r.title || "";
    b.append(art, t);
    if (r.subtitle) { const s = document.createElement("span"); s.className = "app-sub"; s.textContent = r.subtitle; b.appendChild(s); }
    b.addEventListener("click", () => tap(r));
    return b;
  }

  /**
   * An album of an album grid: the Library's own tile (window.__buildAlbumTile, its cover the library's where the MPP
   * knows the album), a tap opening it as a row's tap does, ⋯ at its cover's bottom right and a long press (Mallard's AppAlbumTile,
   * item 194) with the row's menu (the plugin's Move, Remove). Built without its offset: never the Library's choosing.
   * @param {any} r @param {(r: any) => any} [onTap]
   */
  function albumTile(r, onTap = tap) {
    const t = window.__buildAlbumTile({ title: r.title, subtitle: r.subtitle || "", image_key: r.image_key || null, art: r.covers || [], source: r.album || r.album_offset != null || !window.__rowSource ? null : window.__rowSource(r) }, () => onTap(r));   // an album only in a service: its mark, top right (item 206)
    const items = menuItems(r);
    /** @type {any} */ (t).__longPress = () => { if (items.length) menu(/** @type {HTMLElement} */ (t.querySelector(".app-tile-more")), items); };   // the row's menu, else nothing (Mallard's)
    if (items.length) {
      const m = document.createElement("span"); m.className = "app-tile-more"; m.setAttribute("role", "button"); m.setAttribute("aria-label", "More"); m.innerHTML = MORE;
      m.addEventListener("click", (e) => { e.stopPropagation(); menu(m, items); });
      (t.querySelector(".album-art-wrap") || t).appendChild(m);
    }
    return t;
  }

  /** A Qobuz or TIDAL album: its plugin's own More (album info, a second Add to favourites) isn't offered (item 102; Mallard's AppRow.streamingAlbum). @param {any} r */
  const streamingAlbum = (r) => !!r.album_page && (r.service === "qobuz" || r.service === "tidal" || /^(tidal|wimp|qobuz):\/\//i.test(String(r.url || "")));
  /** A row's menu: Play now, Play next, Add to queue, the plugin's own More. @param {any} r */
  function menuItems(r) {
    const items = [];
    if (r.play) items.push({ label: "Play now", act: () => act(r.play, "Playing") });
    if (r.insert) items.push({ label: "Play next", act: () => act(r.insert, "Playing next") });
    if (r.add) items.push({ label: "Add to queue", act: () => act(r.add, "Added to the queue") });
    if (r.more && !streamingAlbum(r)) items.push({ label: "More…", act: () => push(r.title, r.more) });
    return r.album_page && window.__laterForApp ? items.concat(window.__laterForApp(r)) : items;   // an album the library hasn't: Listen Later (item 100)
  }

  /** ▶ plays now; ⋯ offers Play next, Add to queue and the plugin's own More. */
  function playButtons(r) {
    const box = document.createElement("span"); box.className = "app-btns";
    if (r.play) {
      const p = document.createElement("button"); p.type = "button"; p.className = "app-btn"; p.setAttribute("aria-label", "Play now"); p.innerHTML = PLAY;
      p.addEventListener("click", () => act(r.play, "Playing"));
      box.appendChild(p);
    }
    const items = menuItems(r).slice(r.play ? 1 : 0);   // ▶ is beside it
    if (items.length) {
      const m = document.createElement("button"); m.type = "button"; m.className = "app-btn"; m.setAttribute("aria-label", "More"); m.innerHTML = MORE;
      m.addEventListener("click", () => menu(m, items));
      box.appendChild(m);
    }
    return box;
  }

  /** The app's one dropdown (app.js openOptionsMenu: placed off the button, a backdrop, closed with the modal). */
  function menu(anchor, items) {
    if (!window.__openOptionsMenu) return items[0] && items[0].act();
    window.__openOptionsMenu(anchor, (m) => {
      for (const it of items) {
        const b = document.createElement("button"); b.type = "button"; b.className = "lib-sort-row"; b.setAttribute("role", "menuitem");
        const l = document.createElement("div"); l.className = "lib-sort-label"; l.textContent = it.label;
        const t = document.createElement("span"); t.appendChild(l); b.appendChild(t);
        b.addEventListener("click", () => { if (window.__closeOptionsMenu) window.__closeOptionsMenu(); it.act(); });
        m.appendChild(b);
      }
    }, "Play options");
  }

  /** Run a row's action on the chosen player; its answer said, and where the plugin asks to go next, gone. */
  async function act(token, said) {
    if (!token) return;
    if (!zone()) { toast("Pick a player first"); return; }
    try {
      const j = await call("/api/apps/act", { token, zone_or_output_id: zone() });
      if (j.menu) { stack.push({ title: j.menu.title || "", token, term: "", start: 0, menu: j.menu }); head(j.menu.title || ""); draw(stack[stack.length - 1]); return; }
      if (j.message || said) toast(j.message || said);
      if (j.next_window === "parent" || j.next_window === "grandparent") back();
      else if (j.next_window === "refresh" || j.next_window === "refreshOrigin") load(false);
      else if (j.next_window === "home") close();
    } catch (e) { failed(e); }
  }

  window.__openApps = open;
  // One search for everything (app-search.js, bug-list item 55): an app's results drawn with this sheet's own rows and
  // tiles; a folder (Qobuz's "Releases", TIDAL's "Albums"…) opens this sheet on it, anything else as a row's tap here.
  const searchTap = (/** @type {any} */ r) => {
    if (r.album_page || (r.album && Number.isInteger(r.album.offset)) || !r.go) return tap(r);   // an album: its page; no page: as tap does
    if (r.kind === "playable" && r.tap_plays) return tap(r);
    return (r.kind === "node" || r.kind === "playable") ? openApp({ name: r.title, go: r.go }) : tap(r);   // a page: the sheet on it
  };
  window.__appRows = { line: (/** @type {any} */ r) => line(r, searchTap), albumTile: (/** @type {any} */ r) => albumTile(r, searchTap), open: (/** @type {string} */ name, /** @type {string} */ go) => openApp({ name, go }) };
  /** One plugin page opened straight (Home's ListenBrainz For You row): Back from it closes. @param {string} name @param {string} go */
  window.__openAppPage = (name, go) => openApp({ name, go });

  // THE SIDE MENU'S PITCHFORK, QOBUZ AND TIDAL ARE THEIR PLUGINS' PAGES, as Apps opens them (owner, 2026-11-30:
  // Pitchfork "replaces Mallard's built-in pitchfork side menu item" while LMS has the plugin; "Make Qobuz look similar to
  // Tidal … Tidal must show on the side menu"). Each row's click is caught first here: with the plugin among this player's
  // apps its page opens, else the click goes on to the built-in screen (Pitchfork's, the native Qobuz browser) or, for
  // TIDAL, which has none, says so. Mallard's menuTap does the same. The apps list is kept five minutes per room (bug-list
  // item 46: no asking on every tap), well inside its tokens' 30 minutes.
  /** @type {{ zone: string, at: number, apps: any[] }|null} */ let kept = null;
  /** The plugin [tag] among this room's apps, or null. @param {string} tag */
  async function appOf(tag) {
    const z = zone();
    if (!kept || kept.zone !== z || Date.now() - kept.at >= 5 * 60 * 1000) {
      try { kept = { zone: z, at: Date.now(), apps: (await call("/api/apps?zone=" + encodeURIComponent(z))).apps || [] }; }
      catch { return null; }   // the server can't say: the built-in screen
      if (!kept.apps.length) { kept = null; return null; }   // none listed (Lyrion starting): not kept, asked again (item 57)
    }
    return kept.apps.find((/** @type {any} */ a) => a.tag === tag) || null;
  }
  /** Row [id]'s click opens plugin [tag]'s page; without it, [fallback] (or the click goes on). @param {string} id @param {string} tag @param {(() => void)|null} [fallback] */
  function standIn(id, tag, fallback) {
    const btn = document.getElementById(id);
    let own = false;
    if (btn) btn.addEventListener("click", async (e) => {
      if (own) return;
      e.stopImmediatePropagation(); e.preventDefault();
      const app = await appOf(tag);
      if (app) { openApp(app); return; }
      if (fallback) { fallback(); return; }
      own = true; try { btn.click(); } finally { own = false; }
    }, true);
  }
  standIn("pitchfork-toggle", PITCHFORK_APP);
  standIn("server-browse-toggle", "qobuz");
  standIn("menu-item-tidal", "tidal", () => toast("TIDAL isn’t answering on the server", "error"));
  // Listening History (bug-list item 39): its plugin's page, the row shown only while LMS has the plugin (asked as the menu opens)
  standIn("menu-item-history", "listeninghistory", () => toast("Listening History isn’t answering on the server", "error"));
  const showHistory = async () => { const row = document.getElementById("menu-item-history"); if (row) row.classList.toggle("hidden", !(await appOf("listeninghistory"))); };
  document.addEventListener("mallard-menu", showHistory);
  showHistory();
})();
