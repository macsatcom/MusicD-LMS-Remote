/*
 * tags.js — Mallard's own TAGS on albums (owner, 2 Dec, bug-list item 83: Roon's — Lyrion has none). Three ways in:
 *   - an album's ⋯ menu → "Tags…": its tags ticked, every other tag to tick, and a field for a new one; each tick is
 *     saved at once (POST /api/tags/set);
 *   - a selection's Options menu → "Tags…": each tag with Add / Remove for every album chosen, and a new one;
 *   - the side menu's Tags row (under Smart Picks and Bookmarks): each tag and how many albums wear it — a tap opens the
 *     Library on that tag (its Focus group "Tags", so Dynamic Playlists and bookmarks can use it too); Rename, Delete.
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
  /** A typed name as the server keeps it (lib/tags.js clean). */
  function clean(v) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim(); }
  window.__tags = { albums, clean, keep };
  if (typeof document === "undefined" || !document.body) return;

  async function get(path) {
    const r = await fetch(path, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ("HTTP " + r.status));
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
    for (const n of seen) if (!out.some((t) => t.name.toLowerCase() === n.toLowerCase())) out.push({ name: n, count: 0 });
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

  // ---- one album: its ⋯ menu ------------------------------------------------------------------------------------------
  function albumSheet(album) {
    if (!window.__openLibSheet) return;
    window.__openLibSheet("Tags", (body) => {
      const head = el("p", "tg-for", album.title || ""); if (album.subtitle) head.appendChild(el("span", "bm-sub", album.subtitle));
      const list = el("div", "bm-list");
      body.append(head, newField((n) => change([n], [])), list);
      let mine = [], all = [];
      const seen = [];
      async function change(add, remove) {
        try { await post("/api/tags/set", { offsets: [album.offset], add, remove }); } catch (e) { toast(e.message, "error"); }
        draw();
      }
      async function draw() {
        try { const j = await get("/api/tags/album?offset=" + encodeURIComponent(album.offset)); mine = j.tags || []; all = keep(seen, j.all || []); }
        catch (e) { list.textContent = "Couldn't read the tags: " + e.message; return; }
        list.textContent = "";
        if (!all.length) { list.appendChild(el("p", "bm-empty", "No tags yet. Type one above to tag this album — your tags become a group in the Library's Focus.")); return; }
        const on = new Set(mine.map((t) => t.toLowerCase()));
        for (const t of all) {
          const row = el("label", "tg-check");
          const box = el("input"); box.type = "checkbox"; box.checked = on.has(t.name.toLowerCase());
          box.addEventListener("change", () => change(box.checked ? [t.name] : [], box.checked ? [] : [t.name]));
          const words = el("span", "tg-words"); words.append(el("span", "bm-name", t.name), el("span", "bm-sub", albums(t.count)));
          row.append(box, words);
          list.appendChild(row);
        }
      }
      draw();
    });
  }
  const beforeMenu = window.__albumMenuExtras;
  window.__albumMenuExtras = (album) => (beforeMenu ? beforeMenu(album) : []).concat(album && Number.isInteger(album.offset)
    ? [{ label: "Tags…", onClick: () => albumSheet(album) }] : []);

  // ---- a selection: its Options menu ----------------------------------------------------------------------------------
  function selectionSheet(chosen) {
    if (!window.__openLibSheet || !chosen.length) return;
    const offsets = chosen.map((a) => a.offset).filter((o) => Number.isInteger(o));
    window.__openLibSheet("Tags", (body) => {
      const list = el("div", "bm-list");
      body.append(el("p", "tg-for", "For the " + albums(offsets.length) + " you chose"), newField((n) => change([n], [], n)), list);
      const seen = [];
      async function change(add, remove, name) {
        try {
          const j = await post("/api/tags/set", { offsets, add, remove });
          toast((add.length ? "Tagged " : "Untagged ") + albums(j.count) + " “" + name + "”");
        } catch (e) { toast(e.message, "error"); }
        draw();
      }
      async function draw() {
        let all;
        try { all = keep(seen, (await get("/api/tags")).tags || []); } catch (e) { list.textContent = "Couldn't read the tags: " + e.message; return; }
        list.textContent = "";
        if (!all.length) { list.appendChild(el("p", "bm-empty", "No tags yet. Type one above to tag every album you chose.")); return; }
        for (const t of all) {
          const row = el("div", "bm-row");
          const words = el("div", "bm-open"); words.append(el("span", "bm-name", t.name), el("span", "bm-sub", albums(t.count)));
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
  function listSheet() {
    if (!window.__openLibSheet) return;
    window.__openLibSheet("Tags", (body, close) => {
      const list = el("div", "bm-list");
      body.appendChild(list);
      async function draw() {
        let all;
        try { all = (await get("/api/tags")).tags || []; } catch (e) { list.textContent = "Couldn't read the tags: " + e.message; return; }
        list.textContent = "";
        if (!all.length) { list.appendChild(el("p", "bm-empty", "No tags yet. Tag an album from its ⋯ menu, or several at once from a selection's Options.")); return; }
        for (const t of all) {
          const row = el("div", "bm-row");
          const go = el("button", "bm-open"); go.type = "button";
          go.append(el("span", "bm-name", t.name), el("span", "bm-sub", albums(t.count)));
          go.addEventListener("click", () => { close(); if (window.__openLibraryView) window.__openLibraryView({ sort: "album", dir: "asc", tag: [t.name] }); });
          const ren = el("button", "bm-act", "Rename"); ren.type = "button";
          ren.addEventListener("click", async () => {
            const name = clean(window.prompt("Rename the tag “" + t.name + "”", t.name));
            if (!name || name === t.name) return;
            try { await post("/api/tags/rename", { from: t.name, to: name }); } catch (e) { toast(e.message, "error"); }
            draw();
          });
          const del = el("button", "bm-act is-del", "Delete"); del.type = "button";
          del.addEventListener("click", async () => {
            if (!window.confirm("Delete the tag “" + t.name + "” from " + albums(t.count) + "? The albums stay where they are.")) return;
            try { await post("/api/tags/delete", { name: t.name }); } catch (e) { toast(e.message, "error"); }
            draw();
          });
          row.append(go, ren, del);
          list.appendChild(row);
        }
      }
      draw();
    });
  }
  const menuRow = document.getElementById("menu-item-tags");   // the side menu's Tags, under Bookmarks (owner)
  if (menuRow) menuRow.addEventListener("click", listSheet);
  window.__openTags = listSheet;
})();
