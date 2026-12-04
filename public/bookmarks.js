/*
 * bookmarks.js — the Library's BOOKMARKS (owner, 2 Dec, bug-list item 82: Roon's — a bookmark saves the Library's
 * Focus + sort under a name and reopens it in a tap). A bookmark button beside Focus and Sort (after them: anything that
 * picks the controls by place still finds Focus first and Sort second) opens the Bookmarks SCREEN (item 153; Back
 * returns to the Library): "Bookmark this view" at the top, then each bookmark with its first four albums' covers — a
 * tap opens the Library as it was saved; Rename and Delete beside it. The server keeps them (/api/bookmarks;
 * lib/bookmarks.js, the plugin's ApiBookmarks.pm); Mallard draws the same. app.js lends the view (window.__libViewNow /
 * __openLibraryView); marks-screen.js the screen and its rows.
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
  /** A Home tile's name (item 183; core Bookmarks.tile): the bookmark's name and its way, ↑ or ↓ (none for a random one,
   *  nor when the name already says it). */
  function tile(b) {
    const name = String((b && b.name) || "").trim();
    const v = (b && b.view) || {};
    return v.sort === "random" || /[↑↓]/.test(name) ? name : name + (v.dir === "desc" ? " ↓" : " ↑");
  }
  window.__bookmarks = { summary, tile };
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

  /** The Bookmarks screen (item 153: a screen as the album walls are, each row with its first four albums' covers);
   *  [back] where its Back goes (the Library, when opened from its button), else Home. */
  let shown = null;   // the list as last drawn: the screen comes back as it was, then is read again (item 56)
  function open(back) {
    const M = window.__marks;
    const page = M && M.screen("Bookmarks", typeof back === "function" ? back : null);
    if (!page) return;
    const add = M.el("button", "bm-add"); add.type = "button";
    add.textContent = "Bookmark this view";
    add.appendChild(M.el("span", "bm-sub", summary(window.__libViewNow ? window.__libViewNow() : null)));
    add.addEventListener("click", async () => {
      const v = window.__libViewNow ? window.__libViewNow() : null;
      const name = window.prompt("Name this bookmark", summary(v));
      if (name === null || !name.trim()) return;
      try { await post("/api/bookmarks", { name: name.trim(), view: v }); toast("Bookmarked “" + name.trim() + "”"); draw(); }
      catch (e) { toast(e.message, "error"); }
    });
    const rows = M.el("div", "bm-list");
    page.append(add, rows);
    function paint(got) {
      rows.textContent = "";
      if (!got.length) {
        rows.appendChild(M.el("p", "bm-empty", "No bookmarks yet. Set the Library's Focus and Sort, then bookmark it here to come back to it in one tap."));
        return;
      }
      for (const b of got) rows.appendChild(M.row({ name: b.name, sub: summary(b.view), view: b.view,
        onOpen: () => { if (window.__openLibraryView) window.__openLibraryView(b.view); },
        onRename: async () => {
          const name = window.prompt("Rename this bookmark", b.name);
          if (name === null || !name.trim() || name.trim() === b.name) return;
          try { await post("/api/bookmarks", { id: b.id, name: name.trim(), view: b.view }); draw(); } catch (e) { toast(e.message, "error"); }
        },
        onDelete: async () => {
          if (!window.confirm("Delete the bookmark “" + b.name + "”? The albums stay where they are.")) return;
          try { await post("/api/bookmarks/delete", { id: b.id }); draw(); } catch (e) { toast(e.message, "error"); }
        } }));
    }
    async function draw() {
      let got;
      try { got = await list(); } catch (e) { if (!shown) rows.textContent = "Couldn't read your bookmarks: " + e.message; return; }
      if (!page.isConnected) return;
      if (shown && JSON.stringify(shown) === JSON.stringify(got) && rows.childElementCount) return;
      shown = got; paint(got);
    }
    if (shown) paint(shown);
    draw();
  }
  window.__bookmarks.open = open;   // Home's Bookmarks row title (home-bookmarks.js)

  // The button, put back each time app.js draws the row again (renderLibraryControls rebuilds it).
  function place() {
    if (controls.classList.contains("hidden") || controls.querySelector(".lib-ctl-bookmarks")) return;
    const sort = controls.querySelector(".lib-ctl-sort");
    if (!sort) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "lib-ctl lib-ctl-bookmarks";
    b.setAttribute("aria-label", "Bookmarks"); b.title = "Bookmarks";
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
    b.addEventListener("click", () => { const v = window.__libViewNow ? window.__libViewNow() : null; open(() => { if (window.__openLibraryView) window.__openLibraryView(v); }); });
    sort.after(b);
  }
  // The side menu's Bookmarks (owner, 2 Dec: under Smart Picks): the same screen, Back to Home; "Bookmark this view"
  // there is the Library's view as last set.
  const menuRow = document.getElementById("menu-item-bookmarks");
  if (menuRow) menuRow.addEventListener("click", () => open());
  new MutationObserver(place).observe(controls, { childList: true, attributes: true, attributeFilter: ["class"] });
  place();
})();
