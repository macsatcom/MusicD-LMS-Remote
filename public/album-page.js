// @ts-check
/*
 * album-page.js — the parts of the album page Mallard has and style.css doesn't (owner, 2026-11-29: the phone web page
 * "exactly as the Mallard android app in every way"; the tablet's album view the Shelf's three columns). album-page.css
 * lays them out. app.js calls in at four places, each a window hook so app.js doesn't grow:
 *   __albumOpening(album, other)  an album opens (other: Now playing or a Qobuz catalogue album — none of this applies)
 *   __albumShown(j)               /api/album's answer, its rows built: the facts line, each track's length, the artist's
 *                                 other albums
 *   __albumExtrasShown(extras)    /api/album/extras: the label and score move from under the title to About
 *   __albumButtons(main, items)   the row: Play Now, Queue and ⋯ (Mallard's), in place of the split pill
 * Mallard: AlbumScreen.kt / AlbumPhone.kt (the facts, the row, the tabs), AlbumAbout.kt (More by, Appears on),
 * AlbumWide.kt (About the artist, in the middle column). lib/albumpage.test.js runs the pure parts.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  /** Three columns: as album-page.css's media query (and Mallard's AlbumWords.wide). */
  const WIDE = "(min-aspect-ratio: 9/10) and (min-width: 700px) and (min-height: 600px)";
  const DOTS = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>';
  const QUEUE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h12M4 11h12M4 16h7M17 14v6M14 17h6"/></svg>';

  /** "47:01", or "1:02:15" past an hour. @param {number} s seconds */
  function clock(s) {
    const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
    const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
    return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
  }

  /**
   * The facts line, as Mallard's CentredFacts: the year, the rate (hi-res marked), the whole length and the main genre,
   * each only when known. @param {any} album /api/album's album @param {any[]} tracks its tracks
   * @returns {{ text: string, q?: boolean }[]} the parts in order; q marks the rate's chip
   */
  /** A release date as the facts line writes it: "20 Nov 2006", "Nov 2006", "2006"; "" when there is none. */
  function dateText(/** @type {any} */ raw) {
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(raw || ""));
    if (!m) return "";
    const mo = m[2] ? Number(m[2]) : 0, d = m[3] ? Number(m[3]) : 0;
    if (mo < 1 || mo > 12) return m[1];
    return (d >= 1 && d <= 31 ? d + " " : "") + MONTHS[mo - 1] + " " + m[1];
  }

  function facts(album, tracks) {
    const out = [];
    if (album && (album.released || album.year)) out.push({ text: dateText(album.released) || String(album.year) });   // the day it came out (item 85), else its year
    if (album && album.quality) out.push({ text: String(album.quality), q: true, hires: !!album.hires });
    const secs = (tracks || []).reduce((n, t) => n + (Number(t.length) > 0 ? Number(t.length) : 0), 0);
    if (secs > 0) out.push({ text: clock(secs) });
    const genre = album && (album.genre || (Array.isArray(album.genres) && album.genres[0]));   // its main genre, beside the time (item 78)
    if (genre) out.push({ text: String(genre) });
    return out;
  }

  /** How many nodes renderExtras added after the artists (year; label; score and BNM), so they can be moved to About. @param {any} extras */
  function extrasNodes(extras) {
    const a = (extras && extras.album) || {};
    const year = extras && (extras.year || (a.year ? String(a.year) : ""));
    const scored = typeof a.score === "number" && !isNaN(a.score);
    return (year ? 1 : 0) + (a.label ? 2 : 0) + (scored ? 2 + (a.isBestNewMusic ? 1 : 0) : 0);
  }

  w.AlbumPage = { clock, facts, extrasNodes };
  if (typeof document === "undefined" || !document.getElementById("album-modal")) return;

  const modal = $("album-modal");
  /** @type {{ album: any, lead: string, more: any, bio: boolean, told?: boolean }|null} */
  let cur = null;
  const wide = w.matchMedia ? w.matchMedia(WIDE) : null;

  function setTab(/** @type {string} */ t) {
    modal.classList.toggle("album-tab-about", t === "about"); modal.classList.toggle("album-tab-versions", t === "versions");   // Versions: album-versions.js
    if (t === "versions" && w.__albumVersionsOpen) w.__albumVersionsOpen();
    document.querySelectorAll("#album-tabs .album-tab").forEach((b) => {
      const on = /** @type {HTMLElement} */ (b).dataset.atab === t;
      b.classList.toggle("is-on", on); b.setAttribute("aria-selected", String(on));
    });
    if (t === "about") showMore();
    empty();
    clip();
  }
  /** About with nothing in it says so, once the album's facts are in (Rouen's album-phone.md §3, Mandarin's words). */
  function empty() {
    const none = modal.classList.contains("album-tab-about") && !$("album-about-head").childNodes.length && !$("album-more").childNodes.length && !$("album-app-facts").childNodes.length
      && $("album-bio-section").classList.contains("hidden") && !!(cur && cur.told);
    $("album-tab-empty").classList.toggle("hidden", !none);
  }
  // "Show more" under the review: app.js measures it as it lands, which is while About is shut (Tracks opens first), so
  // nothing looks cut; measured again here, once About is open.
  function showMore() {
    const text = $("album-bio-text"), more = $("album-bio-toggle");
    if (!text.textContent || text.dataset.clipped !== "true" || text.scrollHeight <= text.clientHeight + 4) return;
    more.classList.remove("hidden"); more.textContent = "Show more";
    if (!more.onclick) more.onclick = () => {
      const shut = text.dataset.clipped === "true";
      text.dataset.clipped = shut ? "false" : "true"; more.textContent = shut ? "Show less" : "Show more";
    };
  }
  const body = /** @type {HTMLElement} */ (modal.querySelector(".modal-body"));
  const tabs = $("album-tabs");
  /** One column on the album page (not Now playing, not the three columns): where the tabs are. */
  const oneColumn = () => !modal.classList.contains("np-mode") && !modal.classList.contains("hidden") && !(wide && wide.matches);
  /** The tabs held at the top (the page scrolled past their own place). */
  const held = () => tabs.getBoundingClientRect().top <= body.getBoundingClientRect().top + 1;
  /** Where the tabs stand in the page, scrolled to the top: under the buttons' row and its margin. */
  const tabsAt = () => { const r = /** @type {HTMLElement} */ (modal.querySelector(".modal-action-row")); return r.getBoundingClientRect().bottom + parseFloat(getComputedStyle(r).marginBottom || "0") - body.getBoundingClientRect().top + body.scrollTop; };
  $("album-tabs").addEventListener("click", (e) => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest(".album-tab"));
    if (!b || !b.dataset.atab) return;
    const was = oneColumn() && held();
    setTab(b.dataset.atab);
    // a tab tapped with the page scrolled past the tabs: its start under them, not partway down (Rouen's album-phone.js)
    if (was) body.scrollTop = Math.min(body.scrollTop, tabsAt());
    clip();
  });
  // What scrolls up past the held tabs is clipped away, so the tabs need no ground of their own and the glow shows
  // behind their words, never a track (Mallard's clipUnderTabs; Mandarin's items 358, 375; Rouen's album-phone.js).
  const PARTS = [".modal-art", "#album-facts", "#modal-title", "#modal-subtitle", ".modal-action-row", ".track-list-wrap",
    "#album-about-head", ".album-words", "#album-more", "#album-tab-empty"];
  /** @type {Map<HTMLElement, string>} */
  let clipped = new Map();
  function clip() {
    /** @type {Map<HTMLElement, string>} */
    const want = new Map();
    if (oneColumn() && held()) {
      const line = tabs.getBoundingClientRect().bottom;
      for (const sel of PARTS) {
        const e = /** @type {HTMLElement|null} */ (modal.querySelector(sel));
        if (!e) continue;
        const r = e.getBoundingClientRect();
        if (r.height && r.top < line) want.set(e, `inset(${Math.round(Math.min(r.height, line - r.top))}px 0 0 0)`);
      }
    }
    for (const [e] of clipped) if (!want.has(e)) e.style.clipPath = "";
    for (const [e, v] of want) if (clipped.get(e) !== v) e.style.clipPath = v;   // written only where it changed
    clipped = want;
  }
  let queued = false;
  body.addEventListener("scroll", () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; clip(); });
  }, { passive: true });
  // The heart's word, shown only in the three columns' buttons (album-page.css)
  const fav = $("modal-fav-btn");
  if (fav && !fav.querySelector(".lbl")) { const l = document.createElement("span"); l.className = "lbl"; l.textContent = "Favourite"; fav.appendChild(l); }

  w.__albumOpening = (/** @type {any} */ album, /** @type {boolean} */ other) => {
    cur = other ? null : { album, lead: "", more: null, bio: false };
    // a playlist's sleeve is its first four albums' covers (ListenBrainz's, item 75: apps-browser.js __coverMosaic)
    const art = modal.querySelector(".modal-art"), was = art && art.querySelector(".modal-mosaic");
    if (was) was.remove();
    if (art && album && Array.isArray(album.covers) && album.covers.length > 1 && w.__coverMosaic) {
      const m = w.__coverMosaic(album.covers, "modal-mosaic");
      m.querySelectorAll("img").forEach((i) => { i.src = i.src.replace(/size=120$/, "size=400"); });
      art.appendChild(m);
    }
    // its service's mark at the cover's top right, as every tile's (item 206): a library album's own source, a plugin
    // album's by its row, a Qobuz catalogue album Qobuz's; Now playing's own follows the poll (cover-mark.js __npSource)
    if (w.__putCoverMark && art) w.__putCoverMark(art, album && (album.source || (album.app && w.__rowSource ? w.__rowSource(album.app) : null)));
    setTab("tracks");
    if (w.__tagPillsAlbum) w.__tagPillsAlbum(other ? null : album);   // its tags under Play Now / Queue (item 165)
    $("album-facts").textContent = "";
    $("album-about-head").textContent = "";
    $("album-app-facts").textContent = "";   // a plugin album's facts (app-album.js, item 113)
    $("album-more").textContent = "";
    const bio = $("album-artist-bio"); bio.textContent = ""; bio.classList.add("hidden");
    $("album-tab-empty").classList.add("hidden");
    // every scroller from the top: the page, and in three columns About's and the tracks' (Rouen's album-view.js)
    for (const e of [body, modal.querySelector(".album-words"), modal.querySelector(".track-list-wrap")]) if (e) e.scrollTop = 0;
    clip();
  };

  /** The lead artist: the first of the title's artist links (app.js splits the credit as Mallard does). */
  function leadArtist() {
    const b = document.querySelector("#modal-subtitle .modal-artist-link");
    return b ? String(b.textContent || "").trim() : "";
  }

  /** The facts line (#album-facts) for [album] and its [tracks] (each with a length): a library album's, and a Qobuz or
   *  TIDAL album's from the plugin (app-album.js, item 137). @param {any} album @param {any[]} tracks */
  function drawFacts(album, tracks) {
    const f = $("album-facts");
    f.textContent = "";
    facts(album, tracks).forEach((p, i) => {
      if (i) { const s = document.createElement("span"); s.textContent = "·"; f.appendChild(s); }
      const e = document.createElement("span");
      e.textContent = p.text;
      if (p.q) e.className = "q" + (/** @type {any} */ (p).hires ? " hires" : "");
      f.appendChild(e);
    });
  }
  w.__albumFacts = drawFacts;

  w.__albumShown = (/** @type {any} */ j) => {
    if (!cur) return;
    drawFacts(j.album, j.tracks);
    // each track's length at its row's right, before the selection ring
    const tracks = j.tracks || [];
    document.querySelectorAll("#modal-tracks li.t-row").forEach((li) => {
      const t = tracks[Number(/** @type {HTMLElement} */ (li).dataset.trackIdx)];
      if (!t || !(Number(t.length) > 0) || li.querySelector(".t-len")) return;
      const len = document.createElement("span"); len.className = "t-len"; len.textContent = clock(Number(t.length));
      li.insertBefore(len, li.querySelector(".t-check"));
    });
    cur.lead = leadArtist();
    loadMore(cur);
    if (wide && wide.matches) loadBio(cur);
  };

  // A screen turned or a fold opened into three columns: the artist's bio, read then (it is shown only there)
  if (wide) {
    // and Show more measured again (cut one way, whole the other), and the clip, which only one column has
    const turned = () => { if (wide.matches && cur && cur.lead) loadBio(cur); if (!wide.matches && modal.classList.contains("album-tab-about")) showMore(); clip(); };
    if (wide.addEventListener) wide.addEventListener("change", turned); else if (wide.addListener) wide.addListener(turned);
  }

  /** More by the lead artist and what they appear on (/api/artist-albums), three of each and More (AlbumAbout.kt). @param {any} c */
  async function loadMore(c) {
    if (!c.lead) return;
    let j;
    try { const r = await fetch("/api/artist-albums?artist=" + encodeURIComponent(c.lead)); j = r.ok ? await r.json() : null; } catch (e) { j = null; }
    if (!j || cur !== c) return;
    const off = c.album.offset;
    const box = $("album-more");
    box.textContent = "";
    section(box, "More by " + c.lead, (j.primary || []).filter((a) => a.offset !== off));
    section(box, c.lead + " appears on", (j.featured || []).filter((a) => a.offset !== off));
  }

  /** @param {HTMLElement} box @param {string} head @param {any[]} albums */
  function section(box, head, albums) {
    if (!albums.length) return;
    const sec = document.createElement("div"); sec.className = "album-more-sec";
    const h = document.createElement("h3"); h.className = "section-label"; h.textContent = head;
    const grid = document.createElement("div"); grid.className = "album-more-grid";
    sec.append(h, grid);
    let open = false;
    const draw = () => {
      grid.textContent = "";
      for (const a of open ? albums : albums.slice(0, 3)) grid.appendChild(tile(a));
    };
    draw();
    if (albums.length > 3) {
      const more = document.createElement("button"); more.type = "button"; more.className = "album-more-toggle"; more.textContent = "More";
      more.addEventListener("click", () => { open = !open; more.textContent = open ? "Less" : "More"; draw(); });
      sec.appendChild(more);
    }
    box.appendChild(sec);
    empty();
  }

  /** An album of the library's: its cover, its title in two lines, its artist; a tap opens it here. @param {any} a */
  function tile(a) {
    const b = document.createElement("button"); b.type = "button"; b.className = "album-more-tile";
    const art = document.createElement("span"); art.className = "art";
    if (a.image_key) { const img = document.createElement("img"); img.loading = "lazy"; img.alt = ""; img.src = `/api/image/${encodeURIComponent(a.image_key)}?size=300`; art.appendChild(img); }
    const t = document.createElement("span"); t.className = "t"; t.textContent = a.title || "";
    const ar = document.createElement("span"); ar.className = "a"; ar.textContent = a.subtitle || "";
    b.append(art, t, ar);
    b.addEventListener("click", () => { if (w.__openAlbum) w.__openAlbum(a, { source: "album", filter: null }); });
    return b;
  }

  /** About the artist, LMS's own (its Music & Artist Information plugin), in the middle column (AlbumWide.kt). @param {any} c */
  async function loadBio(c) {
    if (c.bio || !c.lead) return;
    c.bio = true;
    let j;
    try { const r = await fetch("/api/artist-info?artist=" + encodeURIComponent(c.lead)); j = r.ok ? await r.json() : null; } catch (e) { j = null; }
    const text = j && j.bio && j.bio.text;
    if (!text || cur !== c) return;
    const box = $("album-artist-bio");
    box.textContent = "";
    const h = document.createElement("h3"); h.className = "section-label"; h.textContent = "About " + c.lead;
    const p = document.createElement("div"); p.className = "bio-text"; p.textContent = text;
    box.append(h, p);
    if (j.bio.attribution) { const s = document.createElement("div"); s.className = "album-bio-attrib"; s.textContent = (j.bio.origin ? "(Source: " + j.bio.origin + ")\n" : "") + "Bio: " + j.bio.attribution; box.appendChild(s); }
    box.classList.remove("hidden");
  }

  w.__albumExtrasShown = (/** @type {any} */ extras, /** @type {any} */ album) => {
    if (!cur || cur.album !== album) return;
    // The year is in the facts line; the label and the score are About's (Mallard's aboutHead)
    const sub = $("modal-subtitle");
    const n = Math.min(extrasNodes(extras), sub.childNodes.length);
    const moved = Array.from(sub.childNodes).slice(sub.childNodes.length - n);
    moved.forEach((x) => x.remove());
    const head = $("album-about-head");
    head.textContent = "";
    const label = moved.find((x) => x instanceof HTMLButtonElement);
    if (label) {
      const chips = document.createElement("div"); chips.className = "album-chips";
      label.className = "album-chip"; chips.appendChild(label); head.appendChild(chips);
    }
    const score = moved.find((x) => x instanceof HTMLElement && x.classList.contains("pitchfork-score"));
    if (score) {
      const line = document.createElement("div"); line.className = "album-score";
      const bnm = moved.find((x) => x instanceof HTMLElement && x.classList.contains("bnm-badge"));
      line.textContent = (score.textContent || "") + (bnm ? " BNM" : "");
      head.appendChild(line);
    }
    if (!$("album-facts").textContent && extras.year) $("album-facts").textContent = String(extras.year);
    cur.told = true;   // what's known about it is in: an empty About may say so
    empty();
  };

  /**
   * The row's buttons, as Mallard's: Play Now and Queue in brass, then ⋯ with the rest (Play next, the plugins' rows,
   * Add to playlist, Go to the artist). Listen Later and Wish List also get buttons of their own, shown only in the
   * three columns, as the Shelf's album view has them.
   * @param {{ label: string, onClick: (b: HTMLElement) => any }} main
   * @param {{ label: string, note?: string, hidden?: boolean, onClick: (b: HTMLElement) => any }[]} items
   */
  w.__albumButtons = (main, items) => {
    const frag = document.createDocumentFragment();
    const make = (/** @type {string} */ cls, /** @type {string} */ html, /** @type {(b: HTMLElement) => any} */ go) => {
      const b = document.createElement("button"); b.type = "button"; b.className = cls; b.innerHTML = html;
      b.addEventListener("click", () => go(b)); frag.appendChild(b); return b;
    };
    make("action-btn primary album-play", `<span class="ico">${PLAY}</span><span>${main.label === "Play Now" ? "Play Now" : esc(main.label)}</span>`, main.onClick);
    const rest = (items || []).filter(Boolean);
    const queue = rest.find((it) => /^add to queue$/i.test(it.label));
    if (queue) make("action-btn primary album-queue", `<span class="ico">${QUEUE}</span><span>Queue</span>`, queue.onClick);
    for (const it of rest) {
      const m = /^Add to (Listen Later|Wish List)$/.exec(it.label);
      if (m) make("action-btn album-ll", "＋ " + m[1], it.onClick);
    }
    const menu = rest.filter((it) => it !== queue);
    const album = cur && cur.album;
    if (album && Number.isInteger(album.offset) && w.__addToPlaylistSheet)
      menu.push({ label: "Add to playlist", onClick: () => w.__addToPlaylistSheet({ offsets: [album.offset] }, "Every track from this album.") });
    const lead = leadArtist();
    if (lead) menu.push({ label: "Go to " + lead, onClick: () => { const b = /** @type {HTMLElement|null} */ (document.querySelector("#modal-subtitle .modal-artist-link")); if (b) b.click(); } });
    if (menu.length) {
      const more = make("album-dots", DOTS + '<span class="lbl">More</span>', (b) => w.__openOptionsMenu(b, (/** @type {HTMLElement} */ m) => {
        for (const it of menu) {
          if (it.hidden) continue;   // an item not (yet) offered: streaming-lib.js's while it asks the service
          const r = document.createElement("button"); r.type = "button"; r.className = "lib-sort-row"; r.setAttribute("role", "menuitem");
          const l = document.createElement("div"); l.className = "lib-sort-label"; l.textContent = it.label;
          r.appendChild(l);
          // a stand-in button: an action writes its progress into the button it is given, which would wipe ⋯
          r.addEventListener("click", () => { if (w.__closeOptionsMenu) w.__closeOptionsMenu(); it.onClick(document.createElement("button")); });
          m.appendChild(r);
        }
      }, "More actions"));
      more.setAttribute("aria-label", "More actions"); more.setAttribute("aria-haspopup", "menu");
    }
    return frag;
  };

  /** @param {string} s */
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c); }
})();
