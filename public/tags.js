/*
 * tags.js — Mallard's own TAGS on albums (owner, 2 Dec, bug-list item 83: Roon's — Lyrion has none). Three ways in:
 *   - an album's ⋯ menu → "Tags…": its tags ticked, every other tag to tick, and a field for a new one; each tick is
 *     saved at once (POST /api/tags/set);
 *   - a selection's Options menu → "Tags…": each tag with Add / Remove for every album chosen, and a new one;
 *   - the side menu's Tags row (under Smart Picks and Bookmarks): the Tags SCREEN (item 153, marks-screen.js), each
 *     tag with its first four albums' covers and how many albums wear it — a tap opens the Library on that tag (its
 *     Focus group "Tags", so Dynamic Playlists and bookmarks can use it too); Rename, Delete.
 * The server keeps them (lib/tags.js; the plugin's ApiTags.pm); Mallard draws the same. app.js lends its sheet
 * (__openLibSheet), the Library (__openLibraryView) and the two menu hooks (__albumMenuExtras, __albumSelectExtras).
 * A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  const toast = (t, kind) => { if (window.__showToast) window.__showToast(t, kind); };
  const NAME_MAX = 40;

  /** How many albums, said as Mallard says it (core Tags.albums). */
  function albums(n) { return n === 1 ? "1 album" : (n || 0).toLocaleString("en-GB") + " albums"; }
  /** What a tag is on (item 156; core Tags.counts): "3 albums · 1 artist · 5 tracks", the kinds it is on only. */
  function counts(t) {
    const say = (n, one) => (n === 1 ? "1 " + one : Number(n).toLocaleString("en-GB") + " " + one + "s");
    const out = [];
    if (t && t.count) out.push(say(t.count, "album"));
    if (t && t.artists) out.push(say(t.artists, "artist"));
    if (t && t.tracks) out.push(say(t.tracks, "track"));
    return out.length ? out.join(" · ") : "Nothing yet";
  }
  /** A typed name as the server keeps it (lib/tags.js clean). */
  function clean(v) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim(); }
  window.__tags = { albums, counts, clean, keep };
  if (typeof document === "undefined" || !document.body) return;

  async function get(path) {
    const r = await fetch(path, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ("HTTP " + r.status));
    if (window.__tagPillsRefresh) window.__tagPillsRefresh();   // the page's tag pills (item 165)
    return j;
  }
  async function post(path, body) {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ("HTTP " + r.status));
    return j;
  }
  /** [all] with every name this sheet has shown kept in it (count 0 once no album wears it): unticking a tag's last
   *  album must not take the row away before it can be ticked again. [seen] is the sheet's own list. */
  function keep(seen, all) {
    const out = all.slice();
    for (const n of seen) if (!out.some((t) => t.name.toLowerCase() === n.toLowerCase())) out.push({ name: n, count: 0, artists: 0, tracks: 0 });
    for (const t of out) if (!seen.some((n) => n.toLowerCase() === t.name.toLowerCase())) seen.push(t.name);
    return out.sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0));
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /** The "new tag" field: [onAdd] gets the cleaned name. */
  function newField(onAdd) {
    const row = el("form", "tg-new");
    const input = el("input"); input.type = "text"; input.maxLength = NAME_MAX; input.placeholder = "New tag"; input.setAttribute("aria-label", "New tag");
    const go = el("button", "bm-act", "Add"); go.type = "submit";
    row.append(input, go);
    row.addEventListener("submit", (e) => { e.preventDefault(); const n = clean(input.value); if (!n) return; input.value = ""; onAdd(n); });
    return row;
  }

  // ---- one album, one artist or one track: each tag ticked or not ------------------------------------------------------
  /** The sheet for one thing: [head] and [sub] name it, [read]() answers { mine, all }, [change](add, remove) saves. */
  function tickSheet(head, sub, read, change, empty) {
    if (!window.__openLibSheet) return;
    window.__openLibSheet("Tags", (body) => {
      const top = el("p", "tg-for", head || ""); if (sub) top.appendChild(el("span", "bm-sub", sub));
      const list = el("div", "bm-list");
      body.append(top, newField((n) => go([n], [])), list);
      const seen = [];
      async function go(add, remove) {
        try { await change(add, remove); } catch (e) { toast(e.message, "error"); }
        draw();
      }
      async function draw() {
        let mine, all, fixed;
        try { const j = await read(); mine = j.mine || []; all = keep(seen, j.all || []); fixed = new Set((j.file || []).map((t) => t.toLowerCase())); }
        catch (e) { list.textContent = "Couldn't read the tags: " + e.message; return; }
        list.textContent = "";
        if (!all.length) { list.appendChild(el("p", "bm-empty", empty)); return; }
        const on = new Set(mine.map((t) => t.toLowerCase()));
        for (const t of all) {
          const row = el("label", "tg-check");
          const box = el("input"); box.type = "checkbox"; box.checked = on.has(t.name.toLowerCase());
          // a tag the music file carries (item 157) is the file's: ticked, and changed only in the file
          const file = fixed.has(t.name.toLowerCase()); box.disabled = file;
          box.addEventListener("change", () => go(box.checked ? [t.name] : [], box.checked ? [] : [t.name]));
          const words = el("span", "tg-words"); words.append(el("span", "bm-name", t.name), el("span", "bm-sub", file ? "From the music file · " + counts(t) : counts(t)));
          row.append(box, words);
          list.appendChild(row);
        }
      }
      draw();
    });
  }
  function albumSheet(album) {
    tickSheet(album.title, album.subtitle,
      async () => { const j = await get("/api/tags/album?offset=" + encodeURIComponent(album.offset)); return { mine: j.tags, all: j.all, file: j.file }; },
      (add, remove) => post("/api/tags/set", { offsets: [album.offset], add, remove }),
      "No tags yet. Type one above to tag this album — your tags become a group in the Library's Focus.");
  }
  /** An artist's tags (item 156): their page's ⋯ → Tag this artist…. */
  function artistSheet(name) {
    tickSheet(name, "Artist",
      async () => { const j = await get("/api/tags/artist?name=" + encodeURIComponent(name)); return { mine: j.tags, all: j.all }; },
      (add, remove) => post("/api/tags/set", { artists: [name], add, remove }),
      "No tags yet. Type one above to tag this artist.");
  }
  /** One track's tags (item 156): its row's Tags… on the album page. [index] is its place on the album. */
  function trackSheet(album, index, title) {
    tickSheet(title, album.title,
      async () => { const j = await get("/api/tags/tracks?offset=" + encodeURIComponent(album.offset)); return { mine: (j.tracks || [])[index] || [], all: j.all, file: (j.file || [])[index] || [] }; },
      (add, remove) => post("/api/tags/set", { tracks: [{ offset: album.offset, index }], add, remove }),
      "No tags yet. Type one above to tag this track.");
  }
  window.__tagsForArtist = (name) => { if (name) artistSheet(name); };
  const beforeMenu = window.__albumMenuExtras;
  window.__albumMenuExtras = (album) => (beforeMenu ? beforeMenu(album) : []).concat(album && Number.isInteger(album.offset)
    ? [{ label: "Tags…", onClick: () => albumSheet(album) }] : []);
  /** A track row's open actions gain Tags… (app.js toggleTrackActions): a library album's tracks only. */
  window.__trackActionExtras = (album, index, track) => {
    if (!album || !Number.isInteger(album.offset) || !Number.isInteger(index)) return [];
    const b = el("button", "action-btn t-act", "Tags…"); b.type = "button";
    b.addEventListener("click", (e) => { e.stopPropagation(); trackSheet(album, index, (track && track.title) || ""); });
    return [b];
  };
  /** The chosen tracks' Options menu gains Tags… (app.js buildTrackOptionsMenu). */
  window.__trackSelectExtras = (sel) => (sel && Number.isInteger(sel.offset) && sel.tracks && sel.tracks.length
    ? [{ label: "Tags…", onClick: () => setSheet({ tracks: sel.tracks.map((index) => ({ offset: sel.offset, index })) },
      "For the " + (sel.tracks.length === 1 ? "track" : sel.tracks.length + " tracks") + " you chose", (n) => (n === 1 ? "1 track" : n + " tracks")) }] : []);

  // ---- a selection: its Options menu ----------------------------------------------------------------------------------
  function selectionSheet(chosen) {
    const offsets = chosen.map((a) => a.offset).filter((o) => Number.isInteger(o));
    if (offsets.length) setSheet({ offsets }, "For the " + albums(offsets.length) + " you chose");
  }
  /** A whole page's albums (item 155, an album grid's ⋯ with nothing chosen): [p] { offsets } or { view } (a Library
   *  view's query: every album it shows, loaded or not), [p.count] how many. */
  window.__tagsForPage = (p) => { if (p && (p.view || (p.offsets && p.offsets.length))) setSheet(p.view ? { view: p.view } : { offsets: p.offsets }, "For all " + albums(p.count) + " on this page"); };
  /** Several artists at once (item 163, the Artists wall's ⋯ and its chosen artists' Options): [names], headed [words]. */
  window.__tagsForArtists = (names, words) => {
    const list = (names || []).filter((n) => typeof n === "string" && n);
    if (list.length) setSheet({ artists: list }, words, (n) => (n === 1 ? "1 artist" : Number(n || 0).toLocaleString("en-GB") + " artists"));
  };
  /** The sheet that tags or untags [target] ({ offsets }, { view } or { tracks }), headed [words]; [said] words a count. */
  function setSheet(target, words, said) {
    const many = said || albums;
    if (!window.__openLibSheet) return;
    window.__openLibSheet("Tags", (body) => {
      const list = el("div", "bm-list");
      body.append(el("p", "tg-for", words), newField((n) => change([n], [], n)), list);
      const seen = [];
      async function change(add, remove, name) {
        try {
          const j = await post("/api/tags/set", Object.assign({ add, remove }, target));
          toast((add.length ? "Tagged " : "Untagged ") + many(j.count) + " “" + name + "”");
        } catch (e) { toast(e.message, "error"); }
        draw();
      }
      async function draw() {
        let all;
        try { all = keep(seen, (await get("/api/tags")).tags || []); } catch (e) { list.textContent = "Couldn't read the tags: " + e.message; return; }
        list.textContent = "";
        if (!all.length) { list.appendChild(el("p", "bm-empty", "No tags yet. Type one above to tag them all.")); return; }
        for (const t of all) {
          const row = el("div", "bm-row");
          const words = el("div", "bm-open"); words.append(el("span", "bm-name", t.name), el("span", "bm-sub", counts(t)));
          const add = el("button", "bm-act", "Add"); add.type = "button"; add.addEventListener("click", () => change([t.name], [], t.name));
          const off = el("button", "bm-act", "Remove"); off.type = "button"; off.addEventListener("click", () => change([], [t.name], t.name));
          row.append(words, add, off);
          list.appendChild(row);
        }
      }
      draw();
    });
  }
  const beforeSelect = window.__albumSelectExtras;
  window.__albumSelectExtras = (chosen) => (beforeSelect ? beforeSelect(chosen) : []).concat([{ label: "Tags…", onClick: () => selectionSheet(chosen) }]);

  // ---- every tag: the side menu's Tags row -----------------------------------------------------------------------------
  /** The Tags SCREEN (item 153: as the album walls are, each tag with its first four albums' covers): a tap opens the
   *  Library on that tag; Rename (into another tag merges them) and Delete beside it. */
  let shown = null;   // the list as last drawn: the screen comes back as it was, then is read again (item 56)
  const tagView = (name) => ({ sort: "album", dir: "asc", tag: [name] });
  function listScreen() {
    const M = window.__marks;
    const page = M && M.screen("Tags");
    if (!page) return;
    const list = el("div", "bm-list");
    page.appendChild(list);
    function paint(all) {
      list.textContent = "";
      if (!all.length) { list.appendChild(el("p", "bm-empty", "No tags yet. Tag an album, an artist or a track from its ⋯ menu or its Tags…, or several at once from a selection's Options.")); return; }
      for (const t of all) list.appendChild(M.row({ name: t.name, sub: counts(t), view: tagView(t.name),
        onOpen: () => { if (window.__openTagPage) window.__openTagPage(t.name, listScreen); else if (window.__openLibraryView) window.__openLibraryView(tagView(t.name)); },
        onRename: async () => {
          const name = clean(window.prompt("Rename the tag “" + t.name + "”", t.name));
          if (!name || name === t.name) return;
          try { await post("/api/tags/rename", { from: t.name, to: name }); } catch (e) { toast(e.message, "error"); }
          draw();
        },
        onDelete: async () => {
          if (!window.confirm("Delete the tag “" + t.name + "” from " + counts(t).replace(/ · /g, ", ") + "? They stay where they are.")) return;
          try { await post("/api/tags/delete", { name: t.name }); } catch (e) { toast(e.message, "error"); }
          draw();
        } }));
    }
    async function draw() {
      let all;
      try { all = (await get("/api/tags")).tags || []; } catch (e) { if (!shown) list.textContent = "Couldn't read the tags: " + e.message; return; }
      if (!page.isConnected) return;
      if (shown && JSON.stringify(shown) === JSON.stringify(all) && list.childElementCount) return;
      shown = all; paint(all);
    }
    if (shown) paint(shown);
    draw();
  }
  const menuRow = document.getElementById("menu-item-tags");   // the side menu's Tags, under Bookmarks (owner)
  if (menuRow) menuRow.addEventListener("click", listScreen);
  window.__openTags = listScreen;
})();
