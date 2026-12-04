// @ts-check
/*
 * album-works.js — A CLASSICAL ALBUM SET OUT AS WORKS AND MOVEMENTS (owner, 3 Dec, bug-list item 131; Mandarin's
 * album-works.js): /api/album's `works` (lib/works.js) over the Tracks list app.js has drawn. Each work gets its row — a
 * brass ring that plays it, its name, who it is by (where the album has several composers) and who performs it, its
 * length; a tap opens Play now / Play next / Queue for the whole work — and its movements stay the list's own track rows
 * (play, select and the rest as ever), indented and named as movements. A one-track work is its row alone; a set's discs
 * head the list. The head names the composers (each a tap to their page) over who performs it, the conductor as such.
 * An album with no works is the plain list it always was. Mallard draws the same (AlbumWorks.kt, ComposerLines).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const modal = $("album-modal"), rows = $("modal-tracks"), sub = $("modal-subtitle");
  if (!modal || !rows || !sub) return;
  const head = /** @type {HTMLElement|null} */ (document.querySelector(".track-list-wrap .section-label"));
  const PLAY = '<svg viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M2.5 1.2v7.6L8.4 5z" fill="currentColor"/></svg>';

  /** "1:02:03" or "41:05". @param {number} s */
  function clock(s) {
    const n = Math.max(0, Math.round(s)), h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), x = String(n % 60).padStart(2, "0");
    return h ? h + ":" + String(m).padStart(2, "0") + ":" + x : m + ":" + x;
  }

  /** The work's tracks played in the album's order, as a selection of them would be. @param {any} album @param {number[]} idx @param {string} kind @param {string} title */
  async function playWork(album, idx, kind, title) {
    const zone = w.__selectedZoneId && w.__selectedZoneId();
    const toast = (/** @type {string} */ m, /** @type {string} [k] */ k) => w.__showToast && w.__showToast(m, k);
    if (!zone) return toast("Pick a zone first", "error");
    try {
      const r = await fetch("/api/play-tracks", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offset: album.offset, tracks: idx, zone_or_output_id: zone, kind }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      toast((kind === "play_now" ? "Playing " : kind === "play_next" ? "Playing next: " : "Queued ") + title);
    } catch (e) { toast(/** @type {Error} */ (e).message, "error"); }
  }

  /** One open row at a time, as the track rows. @param {Element} li */
  function close(li) { li.classList.remove("is-open"); const a = li.querySelector(".t-actions"); if (a) a.remove(); }
  /** @param {HTMLElement} li @param {any} album @param {number[]} idx @param {string} title */
  function toggle(li, album, idx, title) {
    const was = li.classList.contains("is-open");
    rows.querySelectorAll("li.is-open").forEach(close);
    if (was) return;
    li.classList.add("is-open");
    const row = document.createElement("div"); row.className = "t-actions";
    for (const [label, kind] of [["Play now", "play_now"], ["Play next", "play_next"], ["Queue", "queue"]]) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "action-btn t-act" + (kind === "play_now" ? " primary" : ""); b.textContent = label;
      b.addEventListener("click", (e) => { e.stopPropagation(); close(li); playWork(album, idx, kind, title); });
      row.appendChild(b);
    }
    li.appendChild(row);
  }

  /** A work's row. @param {any} work @param {number[]} idx @param {boolean} several @param {any} album */
  function workRow(work, idx, several, album) {
    const li = document.createElement("li");
    li.className = "t-row t-work"; li.dataset.trackIdx = String(idx[0]);   // its first movement's place: the Discs tab files it there
    const play = document.createElement("button");
    play.type = "button"; play.className = "t-work-play"; play.setAttribute("aria-label", "Play " + work.title); play.innerHTML = PLAY;
    play.addEventListener("click", (e) => { e.stopPropagation(); playWork(album, idx, "play_now", work.title); });
    const tx = document.createElement("div"); tx.className = "t-text";
    const ti = document.createElement("span"); ti.className = "t-title"; ti.textContent = work.title;
    const su = document.createElement("span"); su.className = "t-sub";
    const who = (Array.isArray(work.performers) ? work.performers : []).concat(work.conductor ? [work.conductor] : []);
    if (several && work.composer) { const c = document.createElement("span"); c.className = "t-composer"; c.textContent = work.composer + (who.length ? " · " : ""); su.appendChild(c); }
    if (who.length) su.appendChild(document.createTextNode(who.join(", ")));
    tx.append(ti, su);
    const len = document.createElement("span"); len.className = "t-len"; len.textContent = clock(Number(work.length) || 0);
    li.append(play, tx, len);
    li.addEventListener("click", (e) => { if (!(/** @type {HTMLElement} */ (e.target)).closest(".t-actions")) toggle(li, album, idx, work.title); });
    return li;
  }

  /** The head: the composers in the artists' place, who performs it under them. @param {any} a */
  function setHead(a) {
    const old = $("modal-classical"); if (old) old.remove();
    const composers = Array.isArray(a && a.composers) ? a.composers : [];
    sub.classList.toggle("hidden", !!composers.length);
    if (!composers.length) return;
    const line = document.createElement("div"); line.id = "modal-composers"; line.className = "modal-composers";
    composers.forEach((/** @type {string} */ name, /** @type {number} */ i) => {
      if (i) line.appendChild(Object.assign(document.createElement("span"), { className: "modal-subtitle-year", textContent: " · " }));
      const b = document.createElement("button"); b.type = "button"; b.className = "modal-artist-link"; b.textContent = name;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const back = /** @type {HTMLElement|null} */ (modal.querySelector("[data-close]")); if (back) back.click();
        if (w.__showArtistAlbums) w.__showArtistAlbums(name);
      });
      line.appendChild(b);
    });
    // no performer named: the album's artist (the orchestra, mostly) leads, unless a composer or the conductor (core AlbumWorks.performers)
    const same = (/** @type {string} */ x, /** @type {any} */ y) => !!y && x.trim().toLowerCase() === String(y).trim().toLowerCase();
    const named = Array.isArray(a.performers) && a.performers.length ? a.performers
      : a.subtitle && !(a.composers || []).some((/** @type {string} */ c) => same(a.subtitle, c)) && !same(a.subtitle, a.conductor) ? [a.subtitle] : [];
    const who = named.concat(a.conductor ? [a.conductor + ", conductor"] : []);
    const perf = document.createElement("div"); perf.id = "modal-performers"; perf.className = "modal-performers";
    perf.textContent = who.length ? who.join(" · ") : a.subtitle || "";
    const box = document.createElement("div"); box.id = "modal-classical"; box.className = "modal-classical";   // one cell of the three columns' grid
    box.append(line, perf);
    sub.before(box);
  }

  /** The Tracks list set out as works. @param {any} j */
  function apply(j) {
    const works = Array.isArray(j && j.works) && j.works.some((/** @type {any} */ x) => x && x.title) ? j.works : null;
    if (head) head.textContent = works ? "Works" : "Tracks";
    modal.classList.toggle("album-works", !!works);
    if (!works) return;
    /** @type {Map<number, HTMLElement>} */ const byIdx = new Map();
    rows.querySelectorAll("li.t-row").forEach((li) => {
      const i = Number(/** @type {HTMLElement} */ (li).dataset.trackIdx);
      if (Number.isInteger(i)) byIdx.set(i, /** @type {HTMLElement} */ (li));
    });
    const discs = new Set(works.map((/** @type {any} */ x) => x.disc).filter((/** @type {any} */ d) => d != null)).size > 1;
    const several = new Set(works.map((/** @type {any} */ x) => x.composer).filter(Boolean)).size > 1;
    /** @type {any} */ let disc = null;
    for (const work of works) {
      const ms = (Array.isArray(work.movements) ? work.movements : []).filter((/** @type {any} */ m) => byIdx.has(m.track));
      if (!ms.length) continue;
      const first = /** @type {HTMLElement} */ (byIdx.get(ms[0].track));
      if (discs && work.disc != null && work.disc !== disc) {
        disc = work.disc;
        const d = document.createElement("li"); d.className = "t-disc"; d.textContent = "Disc " + disc;
        first.before(d);
      }
      if (!work.title) continue;
      const idx = ms.map((/** @type {any} */ m) => m.track);
      const row = workRow(work, idx, several, j.album);
      first.before(row);
      if (ms.length === 1) { first.classList.add("t-work-solo"); row.classList.add("t-work-one"); continue; }   // a one-track work is its row alone
      for (const m of ms) {
        const li = /** @type {HTMLElement} */ (byIdx.get(m.track));
        li.classList.add("t-movement");
        const t = li.querySelector(".t-title"); if (t) { if (!li.dataset.name) li.dataset.name = t.textContent || ""; t.textContent = m.title; }   // its own name kept: the disc on the track playing (now-disc.js)
      }
    }
  }

  const shown = w.__albumShown;
  w.__albumShown = (/** @type {any} */ j) => {
    if (shown) shown(j);
    setHead(j && j.album);
    apply(j);
  };
  const opening = w.__albumOpening;
  w.__albumOpening = (/** @type {any} */ album, /** @type {boolean} */ other) => {
    if (opening) opening(album, other);
    setHead(null);
    modal.classList.remove("album-works");
    if (head) head.textContent = "Tracks";
  };
})();
