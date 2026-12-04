// @ts-check
/*
 * app-album.js — a plugin's album or playlist (Qobuz, TIDAL, any; the MPP's `album_page` rows) as the app's own album
 * page (owner, 2026-11-29: "make the albums open to the Mallard album view screen type/layouts"). One in the library
 * opens the library's album page (apps-browser.js, row.album); any other opens here: the album modal in its token mode
 * (app.js isQobuz, album.app), drawn by album-page.css as every album page is — the sleeve, the facts, the title and
 * artist, Play Now, Queue and ⋯ (Play next) — its tracks the plugin's own rows, read through /api/apps/browse, each a
 * tap to play. Every action is one of the row's tokens sent to /api/apps/act: the page holds no command.
 * Mallard's AppAlbumPage.kt draws the same page.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const zone = () => { const z = document.getElementById("zone-select"); return z ? /** @type {HTMLSelectElement} */ (z).value : ""; };
  const toast = (/** @type {string} */ m, /** @type {string} [k] */ k) => { if (w.__showToast) w.__showToast(m, k); };

  /** A row's token run on the chosen player, what came of it said. @param {string|undefined} token @param {string} said */
  async function act(token, said) {
    if (!token) return;
    if (!zone()) { toast("Pick a player first", "error"); return; }
    try {
      const r = await fetch("/api/apps/act", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, zone_or_output_id: zone() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "The plugin didn't answer");
      toast(j.message || said);
    } catch (e) { toast(/** @type {Error} */ (e).message, "error"); }
  }

  /** Open [r], a plugin's album row, as the album page. @param {any} r */
  // a playlist with its albums' covers (ListenBrainz's, item 75): its 2x2 as the sleeve, and no About (its second line isn't an artist)
  w.__openAppAlbum = (r) => w.__openAlbum({ app: r, token: r.go, title: r.title || "", subtitle: r.subtitle || "", image_key: r.image_key || null,
    covers: r.covers && r.covers.length > 1 ? r.covers : null, year: r.year || null, can_queue: !!r.add, about_artist: r.covers && r.covers.length > 1 ? "" : aboutArtist(r.subtitle) }, { source: "apps" });

  /**
   * A release with its streaming matches on its page (ListenBrainz Fresh Releases', the MPP's `release` rows; owner, 4 Dec,
   * item 192: "open the album using the user's preferred streaming service"): its page read, its FIRST match — the plugin
   * orders them by its own service priority — handed to [onMatch] (a library album or an album page); none, or the page
   * not read: [onNone] (the plugin's page). One tap at a time. Mallard's core AppRow.firstMatch is the same rule.
   * @param {any} r @param {(m: any) => any} onMatch @param {() => any} onNone
   */
  let looking = false;
  w.__openRelease = async (r, onMatch, onNone) => {
    if (looking) return;
    looking = true;
    const slow = setTimeout(() => toast("Finding " + (r.title || "it") + "…"), 700);   // the plugin may search its services first
    let hit = null;
    try {
      const res = await fetch(`/api/apps/browse?token=${encodeURIComponent(r.go)}&zone=${encodeURIComponent(zone())}&start=0&count=100`, { cache: "no-store" });
      const j = res.ok ? await res.json() : null;
      hit = ((j && j.rows) || []).find((/** @type {any} */ m) => !m.line && ((m.album && Number.isInteger(m.album.offset)) || (m.album_page && m.go))) || null;
    } catch (e) { /* not read: its page */ }
    clearTimeout(slow);
    looking = false;
    return hit ? onMatch(hit) : onNone();
  };

  /**
   * The artist its About is looked up by (the album's review, through /api/album/extras as a library album's): the
   * subtitle before what a plugin adds to it (Pitchfork Reviews' " · 9.0", ListenBrainz Fresh Releases' " · EP"); none
   * without one (a playlist), and then no About. Mallard's core AppRow.aboutArtist is the same rule.
   * @param {any} subtitle @returns {string}
   */
  function aboutArtist(subtitle) { return String(subtitle || "").split(" \u00b7 ")[0].trim(); }
  /** [album]'s About artist, kept on it (`about_artist`, which app.js's fetchAlbumExtras sends): a Qobuz album's "Artist
   *  (Year)" without its year, as Mallard's QobuzItem.artist. @param {any} album @returns {string} */
  w.__aboutArtistOf = (album) => {
    if (album.about_artist == null) album.about_artist = aboutArtist(String(album.subtitle || "").replace(/\s*\(\d{4}\)\s*$/, ""));
    return album.about_artist;
  };

  /** The facts atop About (#album-app-facts, emptied as any album opens). @param {string[][]} found */
  function showFacts(found) {
    const box = document.getElementById("album-app-facts");
    if (!box) return;
    box.textContent = "";
    for (const m of found) {
      const dt = document.createElement("dt"); dt.textContent = m[0];
      const dd = document.createElement("dd"); dd.textContent = m[1];
      box.append(dt, dd);
    }
  }

  /** The page's buttons and tracks (app.js calls it in place of the Qobuz album's). @param {any} album */
  w.__appAlbumDetail = async (album) => {
    const r = album.app;
    const acts = /** @type {HTMLElement} */ (document.getElementById("modal-actions"));
    acts.innerHTML = "";
    const rest = [r.add && { label: "Add to queue", onClick: () => act(r.add, "Added to the queue") }, r.insert && { label: "Play next", onClick: () => act(r.insert, "Playing next") }]
      .filter(Boolean).concat(w.__laterForApp ? w.__laterForApp(r) : []);   // Listen Later, Wish List (listen-later.js; item 100)
    if (w.__albumButtons) acts.appendChild(w.__albumButtons({ label: "Play Now", onClick: () => act(r.play || r.add, "Playing") }, rest));
    const facts = document.getElementById("album-facts");
    if (facts && r.year) facts.textContent = String(r.year);
    const wrap = /** @type {HTMLElement} */ (document.querySelector(".track-list-wrap"));
    const list = /** @type {HTMLElement} */ (document.getElementById("modal-tracks"));
    list.innerHTML = "";
    wrap.classList.remove("hidden");
    const res = await fetch(`/api/apps/browse?token=${encodeURIComponent(r.go)}&zone=${encodeURIComponent(zone())}&start=0&count=300`, { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (album !== w.__currentAlbum) return;   // another album opened meanwhile
    if (!res.ok) throw new Error(j.error || "The plugin didn't answer");
    // the tracks, and the plugin's facts about the album ("Genre: …", "Duration: …"), which are About's (item 113;
    // Mallard's core AppAlbumFacts holds the same rule: change one, change both)
    const rules = w.__appAlbumRules;
    const { rows, facts: found } = rules.split(j.rows || []);
    showFacts(found);
    if (!rows.length) {
      wrap.classList.add("hidden");
      if (j.notice) { const d = document.createElement("div"); d.className = "qb-modal-notice"; d.textContent = j.notice; (document.getElementById("tab-album") || wrap).appendChild(d); }
      return;
    }
    // a classical album as its works and movements (item 138: app-album-rules.js works, album-works.css's look)
    const set = rules.works(rows) || rows.map((/** @type {any} */ _r, /** @type {number} */ i) => ({ i, movement: false }));
    /** @type {HTMLElement[]} */ const lis = [];
    /** @type {any[]} */ const heads = [];
    const several = new Set(set.filter((/** @type {any} */ l) => l.work && l.work.composer).map((/** @type {any} */ l) => l.work.composer)).size > 1;
    for (const l of set) {
      if (l.disc != null) { const d = document.createElement("li"); d.className = "t-disc"; d.textContent = "Disc " + l.disc; list.appendChild(d); continue; }
      if (l.work) { const li = workRow(l, rows, album, several); heads.push({ li, l }); list.appendChild(li); continue; }
      const t = rows[l.i];
      const li = document.createElement("li"); li.className = "t-row" + (l.movement ? " t-movement" : ""); lis[l.i] = li;
      const tx = document.createElement("div"); tx.className = "t-text";
      const ti = document.createElement("span"); ti.className = "t-title"; ti.textContent = t.title || "";
      tx.appendChild(ti);
      // its artist where it isn't the album's, never the album's name (item 137); a movement's is on its work's row
      const line = l.movement ? "" : rules.trackLine(t, album);
      if (line) { const su = document.createElement("span"); su.className = "t-sub"; su.textContent = line; tx.appendChild(su); }
      li.appendChild(tx);
      if (t.play || t.add) li.addEventListener("click", () => act(t.play || t.add, "Playing " + (t.title || "")));
      list.appendChild(li);
    }
    known(album, rows, lis, heads);
  };

  /**
   * A work's row (album-works.css's): the brass ring that plays it, its name, its composer where the album has several and
   * who plays its movements, its length once known; a tap opens Play now / Play next / Queue — the work's own row's.
   * @param {any} l @param {any[]} rows @param {any} album @param {boolean} several
   */
  function workRow(l, rows, album, several) {
    const work = l.work, rules = w.__appAlbumRules;
    const li = document.createElement("li"); li.className = "t-row t-work";
    const tx = document.createElement("div"); tx.className = "t-text";
    const ti = document.createElement("span"); ti.className = "t-title"; ti.textContent = work.title;
    const su = document.createElement("span"); su.className = "t-sub";
    const who = [...new Set(l.tracks.map((/** @type {number} */ i) => rules.trackLine(rows[i], album, work.title)).filter(Boolean))];
    if (several && work.composer) { const c = document.createElement("span"); c.className = "t-composer"; c.textContent = work.composer + (who.length ? " · " : ""); su.appendChild(c); }
    if (who.length) su.appendChild(document.createTextNode(who.join(", ")));
    tx.append(ti, su);
    if (work.play || work.add) {
      const play = document.createElement("button");
      play.type = "button"; play.className = "t-work-play"; play.setAttribute("aria-label", "Play " + work.title);
      play.innerHTML = '<svg viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M2.5 1.2v7.6L8.4 5z" fill="currentColor"/></svg>';
      play.addEventListener("click", (e) => { e.stopPropagation(); act(work.play || work.add, "Playing " + work.title); });
      li.appendChild(play);
      li.addEventListener("click", (e) => {
        if ((/** @type {HTMLElement} */ (e.target)).closest(".t-actions")) return;
        const was = li.classList.contains("is-open");
        list().querySelectorAll("li.is-open").forEach((o) => { o.classList.remove("is-open"); const a = o.querySelector(".t-actions"); if (a) a.remove(); });
        if (was) return;
        li.classList.add("is-open");
        const box = document.createElement("div"); box.className = "t-actions";
        for (const [label, token, said] of [["Play now", work.play || work.add, "Playing "], ["Play next", work.insert, "Playing next: "], ["Queue", work.add, "Queued "]]) {
          if (!token) continue;
          const b = document.createElement("button");
          b.type = "button"; b.className = "action-btn t-act" + (label === "Play now" ? " primary" : ""); b.textContent = label;
          b.addEventListener("click", (ev) => { ev.stopPropagation(); li.classList.remove("is-open"); box.remove(); act(token, said + work.title); });
          box.appendChild(b);
        }
        li.appendChild(box);
      });
    }
    li.appendChild(tx);
    const len = document.createElement("span"); len.className = "t-len"; li.appendChild(len);
    return li;
  }
  const list = () => /** @type {HTMLElement} */ (document.getElementById("modal-tracks"));

  /**
   * What the library page says of an album, for this Qobuz or TIDAL one (owner, 3 Dec, item 137: "All must display
   * release date, format, album time, genre"): the facts line and each track's length, from /api/streaming/album (the
   * plugin's ApiStreamingAlbum.pm); album-versions.js lists its Versions by the same names. Mallard's AppAlbumPage the same.
   * @param {any} album @param {any[]} rows @param {HTMLElement[]} lis @param {any[]} heads
   */
  async function known(album, rows, lis, heads) {
    const rules = w.__appAlbumRules, ref = rules && rules.refOf(album.app);
    if (!ref) return;
    /** @type {any} */ let j;
    try { const res = await fetch("/api/streaming/album?" + new URLSearchParams(ref), { cache: "no-store" }); j = res.ok ? await res.json() : null; } catch (e) { j = null; }
    if (!j || album !== w.__currentAlbum) return;
    if (w.__albumFacts) w.__albumFacts({ released: j.released, year: j.year || album.year, quality: j.quality, hires: j.hires, genre: j.genre }, [{ length: j.length }]);
    const secs = rules.seconds(rows, j.tracks || []);
    secs.forEach((/** @type {number|null} */ n, /** @type {number} */ i) => {
      if (n == null || !lis[i] || lis[i].querySelector(".t-len")) return;
      const s = document.createElement("span"); s.className = "t-len"; s.textContent = rules.clock(n); lis[i].appendChild(s);
    });
    for (const { li, l } of heads) {   // a work's length: its movements'
      const all = l.tracks.map((/** @type {number} */ i) => secs[i]);
      const len = li.querySelector(".t-len");
      if (len && all.length && all.every((/** @type {any} */ n) => n != null)) len.textContent = rules.clock(all.reduce((a, b) => a + b, 0));
    }
  }
})();
