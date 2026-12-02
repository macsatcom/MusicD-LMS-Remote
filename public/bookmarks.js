/*
 * bookmarks.js — the Library's BOOKMARKS (owner, 2 Dec, bug-list item 82: Roon's — a bookmark saves the Library's
 * Focus + sort under a name and reopens it in a tap). A bookmark button beside Focus and Sort (after them: anything that
 * picks the controls by place still finds Focus first and Sort second) opens the Library's own sheet: "Bookmark this
 * view" at the top, then each bookmark — a tap opens the Library as it was saved; Rename and Delete beside it. The
 * server keeps them (/api/bookmarks; lib/bookmarks.js, the plugin's ApiBookmarks.pm); Mallard's LibraryPills draw the
 * same. app.js lends the view (window.__libViewNow / __openLibraryView) and the sheet (__openLibSheet).
 * A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  const SORTS = { album: "Album name", artist: "Artist", genre: "Genre", year: "Release year", released: "Release date", added: "Date added",
    plays: "Most played", lastplayed: "Last played", random: "Random" };
  const NOT_FACETS = new Set(["sort", "dir", "seed", "played", "prefix"]);
  const toast = (t, kind) => { if (window.__showToast) window.__showToast(t, kind); };

  /** What a view says in a line: its sort and way, and how many Focus choices it holds. */
  function summary(v) {
    if (!v) return "";
    const sort = (SORTS[v.sort] || "Album name") + (v.sort === "random" ? "" : v.dir === "desc" ? " ↓" : " ↑");
    let n = 0;
    for (const k of Object.keys(v)) if (!NOT_FACETS.has(k) && Array.isArray(v[k])) n += v[k].length;
    if (v.played && v.played !== "any") n++;
    return sort + (n ? " · " + n + " in Focus" : "");
  }
  window.__bookmarks = { summary };
  const controls = document.getElementById("library-controls");
  if (!controls) return;

  async function list() {
    const r = await fetch("/api/bookmarks", { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return (await r.json()).bookmarks || [];
  }
  async function post(path, body) {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ("HTTP " + r.status));
    return j;
  }

  function open() {
    if (!window.__openLibSheet) return;
    window.__openLibSheet("Bookmarks", (body, close) => {
      const add = document.createElement("button");
      add.type = "button"; add.className = "bm-add";
      add.textContent = "Bookmark this view";
      const sub = document.createElement("span"); sub.className = "bm-sub";
      sub.textContent = summary(window.__libViewNow ? window.__libViewNow() : null);
      add.appendChild(sub);
      add.addEventListener("click", async () => {
        const v = window.__libViewNow ? window.__libViewNow() : null;
        const name = window.prompt("Name this bookmark", summary(v));
        if (name === null || !name.trim()) return;
        try { await post("/api/bookmarks", { name: name.trim(), view: v }); toast("Bookmarked “" + name.trim() + "”"); draw(); }
        catch (e) { toast(e.message, "error"); }
      });
      const rows = document.createElement("div"); rows.className = "bm-list";
      body.append(add, rows);
      async function draw() {
        let got;
        try { got = await list(); } catch (e) { rows.textContent = "Couldn't read your bookmarks: " + e.message; return; }
        rows.textContent = "";
        if (!got.length) {
          const p = document.createElement("p"); p.className = "bm-empty";
          p.textContent = "No bookmarks yet. Set the Library's Focus and Sort, then bookmark it here to come back to it in one tap.";
          rows.appendChild(p);
          return;
        }
        for (const b of got) {
          const row = document.createElement("div"); row.className = "bm-row";
          const go = document.createElement("button"); go.type = "button"; go.className = "bm-open";
          const n = document.createElement("span"); n.className = "bm-name"; n.textContent = b.name;
          const s = document.createElement("span"); s.className = "bm-sub"; s.textContent = summary(b.view);
          go.append(n, s);
          go.addEventListener("click", () => { close(); if (window.__openLibraryView) window.__openLibraryView(b.view); });
          const ren = document.createElement("button"); ren.type = "button"; ren.className = "bm-act"; ren.textContent = "Rename";
          ren.addEventListener("click", async () => {
            const name = window.prompt("Rename this bookmark", b.name);
            if (name === null || !name.trim() || name.trim() === b.name) return;
            try { await post("/api/bookmarks", { id: b.id, name: name.trim(), view: b.view }); draw(); } catch (e) { toast(e.message, "error"); }
          });
          const del = document.createElement("button"); del.type = "button"; del.className = "bm-act is-del"; del.textContent = "Delete";
          del.addEventListener("click", async () => {
            if (!window.confirm("Delete the bookmark “" + b.name + "”? The albums stay where they are.")) return;
            try { await post("/api/bookmarks/delete", { id: b.id }); draw(); } catch (e) { toast(e.message, "error"); }
          });
          row.append(go, ren, del);
          rows.appendChild(row);
        }
      }
      draw();
    });
  }

  // The button, put back each time app.js draws the row again (renderLibraryControls rebuilds it).
  function place() {
    if (controls.classList.contains("hidden") || controls.querySelector(".lib-ctl-bookmarks")) return;
    const sort = controls.querySelector(".lib-ctl-sort");
    if (!sort) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "lib-ctl lib-ctl-bookmarks";
    b.setAttribute("aria-label", "Bookmarks"); b.title = "Bookmarks";
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
    b.addEventListener("click", open);
    sort.after(b);
  }
  // The side menu's Bookmarks (owner, 2 Dec: under Smart Picks): the same sheet over whatever is on screen; "Bookmark
  // this view" there is the Library's view as last set.
  const menuRow = document.getElementById("menu-item-bookmarks");
  if (menuRow) menuRow.addEventListener("click", open);
  new MutationObserver(place).observe(controls, { childList: true, attributes: true, attributeFilter: ["class"] });
  place();
})();
