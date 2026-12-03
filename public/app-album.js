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

  /** "Label: value", the label short and on one line: a plugin's fact about the album, not a track. */
  const FACT = /^([^:\n]{1,40}):\s+(\S.*)$/;
  const fact = (/** @type {any} */ t) => t.kind === "text" && !t.play && !t.add && FACT.test(String(t.title || "").trim());
  /** The facts atop About (#album-app-facts, emptied as any album opens). @param {RegExpExecArray[]} found */
  function showFacts(found) {
    const box = document.getElementById("album-app-facts");
    if (!box) return;
    box.textContent = "";
    for (const m of found) {
      const dt = document.createElement("dt"); dt.textContent = m[1].trim();
      const dd = document.createElement("dd"); dd.textContent = m[2].trim();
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
    const all = j.rows || [];
    const rows = all.filter((/** @type {any} */ t) => t.kind === "playable" || (t.kind === "text" && !fact(t)));
    showFacts(all.filter(fact).map((/** @type {any} */ t) => /** @type {RegExpExecArray} */ (FACT.exec(String(t.title).trim()))));
    if (!rows.length) {
      wrap.classList.add("hidden");
      if (j.notice) { const d = document.createElement("div"); d.className = "qb-modal-notice"; d.textContent = j.notice; (document.getElementById("tab-album") || wrap).appendChild(d); }
      return;
    }
    const rules = w.__appAlbumRules;
    /** @type {HTMLElement[]} */ const lis = [];
    for (const t of rows) {
      const li = document.createElement("li"); li.className = "t-row"; lis.push(li);
      const tx = document.createElement("div"); tx.className = "t-text";
      const ti = document.createElement("span"); ti.className = "t-title"; ti.textContent = t.title || "";
      tx.appendChild(ti);
      const line = rules ? rules.trackLine(t, album) : "";   // its artist where it isn't the album's, never the album's name (item 137)
      if (line) { const su = document.createElement("span"); su.className = "t-sub"; su.textContent = line; tx.appendChild(su); }
      li.appendChild(tx);
      if (t.play || t.add) li.addEventListener("click", () => act(t.play || t.add, "Playing " + (t.title || "")));
      list.appendChild(li);
    }
    known(album, rows, lis);
  };

  /**
   * What the library page says of an album, for this Qobuz or TIDAL one (owner, 3 Dec, item 137: "All must display
   * release date, format, album time, genre"): the facts line and each track's length, from /api/streaming/album (the
   * plugin's ApiStreamingAlbum.pm); album-versions.js lists its Versions by the same names. Mallard's AppAlbumPage the same.
   * @param {any} album @param {any[]} rows @param {HTMLElement[]} lis
   */
  async function known(album, rows, lis) {
    const rules = w.__appAlbumRules, ref = rules && rules.refOf(album.app);
    if (!ref) return;
    /** @type {any} */ let j;
    try { const res = await fetch("/api/streaming/album?" + new URLSearchParams(ref), { cache: "no-store" }); j = res.ok ? await res.json() : null; } catch (e) { j = null; }
    if (!j || album !== w.__currentAlbum) return;
    if (w.__albumFacts) w.__albumFacts({ released: j.released, year: j.year || album.year, quality: j.quality, hires: j.hires, genre: j.genre }, [{ length: j.length }]);
    rules.lengths(rows, j.tracks || []).forEach((/** @type {string|null} */ len, /** @type {number} */ i) => {
      if (!len || !lis[i] || lis[i].querySelector(".t-len")) return;
      const s = document.createElement("span"); s.className = "t-len"; s.textContent = len; lis[i].appendChild(s);
    });
  }
})();
