/*
 * artist-page.js — an artist's page as Mallard draws it (ArtistScreen.kt, ArtistHero.kt; bug-list item 86): under the
 * heading, their picture, round and centred (min(200, 46% of the width)); Play and Shuffle (their own albums, else
 * those they appear on; Shuffle is Play with Lyrion's song shuffle on); then the tabs — Overview (their albums in one
 * row, See all opening Discography), Discography (every album, under its small headings, with the order pill), About
 * (the biography, a band's members or a person's bands: app.js's .artist-head). Every page opens on Overview.
 *
 * Built around what app.js draws (#content-count says "N albums · Name" once the albums came, the tiles and
 * .artist-head go into #album-grid), never instead of it: the hero and the row are put in front, and the tab chosen is
 * <html data-artist-tab>, which touch-layout.css reads — only on a phone or a tablet in the Mallard theme; anywhere else
 * the page is as it was. A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  const count = document.getElementById("content-count"), grid = document.getElementById("album-grid");
  if (!count || !grid) return;
  const root = document.documentElement;
  let built = "";   // the artist the page is built for ("" none)
  let ask = 0;

  /** The artist a count line names ("3 albums · Name"), or "" while it is loading or says something else. */
  function nameOf(text) {
    const m = /^\s*\d+\s+albums?\s+·\s+(.+?)\s*$/.exec(String(text || ""));
    return m ? m[1] : "";
  }
  window.__artistPage = { nameOf };

  function tab(t) {
    root.dataset.artistTab = t;
    for (const b of grid.querySelectorAll(".artist-tab")) b.classList.toggle("is-on", b.dataset.tab === t);
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  async function build(name) {
    built = name;
    const mine = ++ask;
    tab("overview");
    const hero = el("div", "artist-hero");
    const portrait = el("img", "artist-hero-photo"); portrait.alt = ""; portrait.hidden = true;
    portrait.addEventListener("load", () => { portrait.hidden = false; });
    portrait.addEventListener("error", () => { portrait.hidden = true; });
    hero.appendChild(portrait);
    const buttons = el("div", "artist-hero-play");
    const play = el("button", "artist-hero-btn is-play", "Play"); play.type = "button";
    const shuffle = el("button", "artist-hero-btn is-shuffle", "Shuffle"); shuffle.type = "button";
    buttons.append(play, shuffle);
    hero.appendChild(buttons);
    if (window.__tagPillsArtist) window.__tagPillsArtist(buttons, name);   // their tags under Play / Shuffle (item 165)
    const tabs = el("div", "artist-tabs");
    for (const [t, label] of [["overview", "Overview"], ["discography", "Discography"], ["about", "About"]]) {
      const b = el("button", "artist-tab" + (t === "overview" ? " is-on" : ""), label);
      b.type = "button"; b.dataset.tab = t;
      b.addEventListener("click", () => tab(t));
      tabs.appendChild(b);
    }
    const overview = el("div", "artist-overview");
    grid.prepend(hero, tabs, overview);

    let albums = { primary: [], featured: [] };
    try {
      const sort = window.__artistSortParam ? window.__artistSortParam() : "";
      const r = await fetch("/api/artist-albums?artist=" + encodeURIComponent(name) + sort);
      if (r.ok) albums = await r.json();
    } catch (e) { /* the grid app.js drew stands */ }
    if (mine !== ask) return;
    const playable = (albums.primary || []).length ? albums.primary : (albums.featured || []);
    const go = (kind) => { if (window.__albumAction) window.__albumAction(playable, kind).catch((e) => window.__showToast && window.__showToast(e.message, "error")); };
    play.addEventListener("click", () => go("play_now"));
    shuffle.addEventListener("click", () => go("shuffle"));
    buttons.hidden = !playable.length;
    if (playable.length && window.__buildAlbumTile) {
      const row = el("div", "artist-overview-row");
      for (const a of playable) row.appendChild(window.__buildAlbumTile(a));
      const head = el("div", "artist-overview-head");
      head.appendChild(el("span", "", "Albums"));
      const all = el("button", "artist-overview-all", "See all"); all.type = "button";
      all.addEventListener("click", () => { tab("discography"); const m = document.querySelector("main"); if (m) m.scrollTo({ top: 0 }); });
      head.appendChild(all);
      overview.append(head, row);
    }
    try {
      const r = await fetch("/api/artist-info?artist=" + encodeURIComponent(name));
      const info = r.ok ? await r.json() : null;
      if (mine === ask && info && info.photo) portrait.src = info.photo;
    } catch (e) { /* no picture: none drawn */ }
  }

  function sync() {
    const on = !count.classList.contains("hidden");
    const name = on ? nameOf(count.textContent) : "";
    if (!name) {
      if (!on && built) { built = ""; ask++; delete root.dataset.artistTab; }
      return;
    }
    if (name !== built || !grid.querySelector(".artist-hero")) build(name);
  }
  new MutationObserver(sync).observe(count, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });
  new MutationObserver(() => { if (built && !grid.querySelector(".artist-hero")) sync(); }).observe(grid, { childList: true });
})();
