/*
 * tag-page.js — a tag's own page (owner, 3 Dec, bug-list item 156: tags on artists and tracks as well as albums,
 * Roon's way). The Tags screen's row opens it: the tag's name at the head, then Albums | Artists | Tracks (only the
 * kinds it is on). Albums are the grid's tiles (a tap opens the album; Open in Library shows them all there, under the
 * Library's Focus group "Tags"); artists are round pictures (a tap opens their page); tracks are rows with their cover,
 * a tap plays the tag's tracks from that one (POST /api/tags/play), Play all and Add all to queue above them.
 * One read, GET /api/tags/page?name= (lib/tag-routes.js; the plugin's ApiTags.pm). Mallard's TagPageScreen is the same.
 * A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  const KINDS = [["albums", "Albums"], ["artists", "Artists"], ["tracks", "Tracks"]];
  /** The tabs a page shows: the kinds the tag is on, in Albums, Artists, Tracks order (core Tags.tabs). */
  function tabsOf(p) {
    const n = { albums: p ? p.album_count || 0 : 0, artists: p && p.artists ? p.artists.length : 0, tracks: p && p.tracks ? p.tracks.length : 0 };
    return KINDS.filter(([k]) => n[k] > 0).map(([k, label]) => ({ id: k, label, count: n[k] }));
  }
  /** A track's length as m:ss (h:mm:ss past an hour). */
  function clock(s) {
    s = Math.round(Number(s) || 0);
    if (s <= 0) return "";
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
    return h ? h + ":" + String(m).padStart(2, "0") + ":" + x : m + ":" + x;
  }
  window.__tagPage = { tabsOf, clock };
  if (typeof document === "undefined" || !document.body) return;

  const toast = (t, kind) => { if (window.__showToast) window.__showToast(t, kind); };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const img = (key, size) => { const i = el("img"); i.loading = "lazy"; i.decoding = "async"; i.alt = ""; i.src = "/api/image/" + encodeURIComponent(key) + "?size=" + size; return i; };
  const kept = new Map();   // name → the page as last read: it comes back as it was, then is read again (item 56)
  const tabOf = new Map();  // name → the tab last shown

  async function play(name, kind, from, one) {
    const zone = window.__selectedZoneId && window.__selectedZoneId();
    if (!zone) return toast("Pick a zone first", "error");
    try {
      const r = await fetch("/api/tags/play", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, kind, from, one: !!one, zone_or_output_id: zone }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || ("HTTP " + r.status));
      if (kind === "queue") toast(j.played === 1 ? "Added 1 track to the queue" : "Added " + j.played + " tracks to the queue");
    } catch (e) { toast(e.message, "error"); }
  }

  function albumsPane(p) {
    const box = el("div", "tp-pane");
    const grid = el("div", "tp-grid");
    for (const a of p.albums || []) if (window.__buildAlbumTile) grid.appendChild(window.__buildAlbumTile(a));
    const open = el("button", "action-btn tp-open", p.album_count > (p.albums || []).length
      ? "All " + p.album_count.toLocaleString("en-GB") + " in the Library" : "Open in the Library");
    open.type = "button";
    open.addEventListener("click", () => { if (window.__openLibraryView) window.__openLibraryView({ sort: "album", dir: "asc", tag: [p.name] }); });
    const bar = el("div", "tp-bar"); bar.appendChild(open);
    box.append(bar, grid);
    return box;
  }
  function artistsPane(p) {
    const box = el("div", "tp-pane");
    const grid = el("div", "tp-grid");
    for (const a of p.artists || []) {
      const b = el("button", "album artist-tile"); b.type = "button"; b.setAttribute("aria-label", a.name);
      const art = el("div", "album-art-wrap is-round");
      const letter = () => art.appendChild(el("span", "artist-tile-letter", String(a.name || "?").trim().charAt(0).toUpperCase()));
      if (a.image_key) { const i = img(a.image_key, 300); i.onerror = () => { i.remove(); letter(); }; art.appendChild(i); } else letter();
      const meta = el("div", "album-meta");
      meta.append(el("div", "album-title", a.name), el("div", "album-artist", a.albumCount === 1 ? "1 album" : (a.albumCount || 0) + " albums"));
      b.append(art, meta);
      b.addEventListener("click", () => { if (window.__showArtistAlbums) window.__showArtistAlbums(a.name); });
      grid.appendChild(b);
    }
    box.appendChild(grid);
    return box;
  }
  function tracksPane(p) {
    const box = el("div", "tp-pane");
    const bar = el("div", "tp-bar");
    for (const [label, kind] of [["Play all", "play_now"], ["Add all to queue", "queue"]]) {
      const b = el("button", "action-btn" + (kind === "play_now" ? " primary" : ""), label); b.type = "button";
      b.addEventListener("click", () => play(p.name, kind, 0, false));
      bar.appendChild(b);
    }
    const list = el("ol", "tp-tracks");
    (p.tracks || []).forEach((t, i) => {
      const li = el("li", "tp-track"); li.tabIndex = 0; li.setAttribute("role", "button");
      const art = el("span", "tp-art"); if (t.image_key) art.appendChild(img(t.image_key, 120));
      const words = el("span", "tp-words");
      words.append(el("span", "tp-title", t.title || ""), el("span", "tp-sub", [t.artist, t.album].filter(Boolean).join(" · ")));
      li.append(art, words, el("span", "tp-len", clock(t.length)));
      const go = () => play(p.name, "play_now", i, false);
      li.addEventListener("click", go);
      li.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
      list.appendChild(li);
    });
    box.append(bar, list);
    if (p.missing) box.appendChild(el("p", "bm-empty", p.missing === 1 ? "1 tagged track isn't in the library now." : p.missing + " tagged tracks aren't in the library now."));
    return box;
  }
  const PANES = { albums: albumsPane, artists: artistsPane, tracks: tracksPane };

  /** Opens the page of the tag [name]; Back goes to [back] (the Tags screen). */
  function open(name, back) {
    const M = window.__marks;
    const page = M && M.screen(name, back);
    if (!page) return;
    page.classList.add("tp-page");
    const tabs = el("div", "tp-tabs"), body = el("div", "tp-body");
    page.append(tabs, body);
    function paint(p) {
      tabs.textContent = ""; body.textContent = "";
      const all = tabsOf(p);
      if (!all.length) { body.appendChild(el("p", "bm-empty", "Nothing wears this tag now.")); return; }
      let on = tabOf.get(name);
      if (!all.some((t) => t.id === on)) on = all[0].id;
      for (const t of all) {
        const b = el("button", "tp-tab" + (t.id === on ? " is-on" : "")); b.type = "button"; b.dataset.tab = t.id;
        b.append(el("span", null, t.label), el("span", "tp-count", t.count.toLocaleString("en-GB")));
        b.addEventListener("click", () => { tabOf.set(name, t.id); paint(p); });
        tabs.appendChild(b);
      }
      body.appendChild(PANES[on](p));
    }
    const was = kept.get(name);
    if (was) paint(was);
    (async () => {
      let p;
      try {
        const r = await fetch("/api/tags/page?name=" + encodeURIComponent(name), { cache: "no-store" });
        p = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(p.error || ("HTTP " + r.status));
      } catch (e) { if (!was) body.textContent = "Couldn't read the tag: " + e.message; return; }
      if (!page.isConnected) return;
      if (was && JSON.stringify(was) === JSON.stringify(p)) return;
      kept.set(name, p); paint(p);
    })();
  }
  window.__openTagPage = open;
})();
