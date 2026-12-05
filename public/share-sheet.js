/*
 * share-sheet.js — the Share card sheet: opened from the album screen's and Now playing's Share button.
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 * Mallard's ShareSheet.kt is this sheet natively, and they behave alike: the card is drawn AT ONCE from what is on
 * screen (title, artist, the cover the page already has), then drawn again once /api/album/extras brings the year,
 * the review (LMS's Music & Artist Information plugin, with whose words they are) and the genres. That answer
 * can take seconds — the review lookup has a 15 s deadline — and a sheet that sat on a spinner for it read as broken.
 */
(() => {
  const overlay = document.getElementById("share-overlay");
  const frame = document.getElementById("share-frame");
  const actions = document.getElementById("share-actions");
  const hintEl = document.getElementById("share-hint");
  const errEl = document.getElementById("share-err");
  const modalBtn = document.getElementById("modal-share-btn");
  if (!overlay || !frame) return;
  const L = ShareCardLayout;
  const LOGO_URL = "/icons/duck-tile.png";
  // The size the album screen and Now playing already show: the browser's copy, not a second render on the server.
  const coverUrlOf = (key) => (key ? `/api/image/${encodeURIComponent(key)}?size=800` : "");
  const PLACEHOLDER = `<div class="share-placeholder"><div class="share-spinner"></div><div>Generating card…</div></div>`;
  // Which open is current: what a superseded open would paint is dropped.
  let seq = 0;
  let cardUrl = null;
  // A long press on the card downloads it, as Mallard's (ShareSheet.kt; item 194): its Download, on every device.
  if (window.__addLongPress) window.__addLongPress(frame, () => { const a = actions && actions.querySelector("a[download]"); if (cardUrl && a) a.click(); });

  // Bounded: a font that never arrives must not hold the card up for ever.
  async function ensureFont() {
    if (!document.fonts || !document.fonts.load) return;
    const loaded = Promise.all([...[600, 700, 400].map((w) => document.fonts.load(`${w} 32px Manrope`)), document.fonts.load('400 32px "Young Serif"')])
      .then(() => document.fonts.ready).catch(() => {});
    await Promise.race([loaded, new Promise((r) => setTimeout(r, 2000))]);
  }

  function close() {
    seq++;
    overlay.classList.add("hidden");
    frame.innerHTML = PLACEHOLDER;
    actions.innerHTML = "";
    hintEl.textContent = "";
    errEl.textContent = "";
  }
  overlay.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("[data-share-close]")) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !overlay.classList.contains("hidden")) close();
  });

  /** What the card shows, from an /api/album/extras answer (or none). The twin of CardFields.parse in Mallard. */
  function cardFields(j) {
    const f = { releaseRaw: "", review: "", reviewSource: "", genres: [], source: "" };
    const a = j && j.album;
    if (j && j.release_date) f.releaseRaw = String(j.release_date);   // the day it came out (item 85), else its year
    else if (j && j.year != null) f.releaseRaw = String(j.year);
    else if (a && a.year != null) f.releaseRaw = String(a.year);
    // The review only while Settings → Artwork & metadata has it on the card (j.card, lib/sharecardprefs.js).
    if (a && a.description && !(j.card && j.card.review === false)) {
      f.review = L.trimReview(a.description);
      f.reviewSource = a.descriptionOrigin ? "(Source: " + a.descriptionOrigin + ")" : "";   // where its words are from, not the plugin (item 200)
    }
    // The genres only while Appearance puts them on the card (j.card.genres, off unless switched on; item 199).
    if (j && j.card && j.card.genres === true && Array.isArray(j.genres)) f.genres = j.genres.map(String).filter(Boolean).slice(0, 4);
    // Where the album is from (the cover's mark, item 201): the library's own record's service, when the sheet wasn't told.
    if (j && (j.source === "qobuz" || j.source === "tidal")) f.source = j.source;
    f.signature = [f.releaseRaw, f.review, f.reviewSource, f.genres.join("/"), f.source].join("|");
    return f;
  }

  async function paint(f, input, mySeq) {
    // the cover's mark (item 201): what the screen knows plays or is shown (Now playing's track, the album page's album) first
    const blob = await ShareCard.render(Object.assign({ coverUrl: coverUrlOf(input.image_key), logoUrl: LOGO_URL, title: input.title, artist: input.artist }, f,
      { source: input.source || f.source }));
    if (mySeq !== seq) return;
    if (cardUrl) URL.revokeObjectURL(cardUrl);
    cardUrl = URL.createObjectURL(blob);
    frame.innerHTML = "";
    const img = document.createElement("img");
    img.src = cardUrl;
    img.alt = "Share card";
    frame.appendChild(img);
    buildActions(blob);
  }

  async function open(input) {
    const title = input.title || "";
    const artist = input.artist || "";
    if (!title) return;
    const mySeq = ++seq;
    actions.innerHTML = "";
    hintEl.textContent = "";
    errEl.textContent = "";
    frame.innerHTML = PLACEHOLDER;
    overlay.classList.remove("hidden");
    const card = { title, artist, image_key: input.image_key, source: input.source || "" };
    try {
      const extras = fetch("/api/album/extras?" + new URLSearchParams({ title, artist }), { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null);
      await ensureFont();
      if (mySeq !== seq) return;
      const first = cardFields(null);
      await paint(first, card, mySeq);
      const later = cardFields(await extras);
      if (mySeq !== seq) return;
      if (later.signature !== first.signature) await paint(later, card, mySeq).catch(() => {});
    } catch (e) {
      if (mySeq !== seq) return;
      frame.innerHTML = `<div class="share-placeholder">Could not generate the card.</div>`;
      errEl.textContent = (e && e.message) ? e.message : String(e);
    }
  }
  window.__openShareCard = open;

  /*
   * Copy image (the accent) and Download, as Mallard's sheet has them. The app is served over plain http, where a
   * browser offers no clipboard API and no Web Share: there Copy image is left out rather than drawn and broken, and
   * Share… stands in for it where a browser does have that.
   */
  function buildActions(blob) {
    actions.innerHTML = "";
    const name = L.fileName(new Date());
    const canCopy = typeof window.ClipboardItem !== "undefined" && navigator.clipboard && typeof navigator.clipboard.write === "function";
    const canShare = (() => {
      try {
        return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File([new Uint8Array([0])], "p.png", { type: "image/png" })] }));
      } catch (e) { return false; }
    })();
    if (canCopy) {
      const b = button("primary", "copy", "Copy image");
      b.onclick = async () => {
        try {
          await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
          label(b, "Copied!");
          setTimeout(() => label(b, "Copy image"), 2000);
        } catch (e) { errEl.textContent = "Couldn’t copy the card"; }
      };
      actions.appendChild(b);
    } else if (canShare) {
      const b = button("primary", "share", "Share…");
      b.onclick = async () => {
        try { await navigator.share({ files: [new File([blob], name, { type: "image/png" })] }); }
        catch (e) { if (e && e.name !== "AbortError") errEl.textContent = e.message || String(e); }
      };
      actions.appendChild(b);
    }
    const a = document.createElement("a");
    a.href = cardUrl;
    a.download = name;
    a.innerHTML = `${icon("download")}<span>Download</span>`;
    actions.appendChild(a);
    hintEl.textContent = (canCopy || canShare) ? "Tap a button above, or long-press the card to save." : "Long-press the card to save, or tap Download.";
  }

  function button(cls, iconName, text) {
    const b = document.createElement("button");
    b.className = cls;
    b.type = "button";
    b.innerHTML = `${icon(iconName)}<span></span>`;
    label(b, text);
    return b;
  }
  function label(btn, text) {
    const s = btn.querySelector("span");
    if (s) s.textContent = text;
  }
  function icon(name) {
    const I = {
      share: '<polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
      copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
      download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    };
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name] || ""}</svg>`;
  }

  // The Share button: on Now playing the card is what plays now (the album, by the track's artist), read live.
  if (modalBtn) {
    modalBtn.addEventListener("click", () => {
      const modal = document.getElementById("album-modal");
      const np = modal && modal.classList.contains("np-mode") && window.__getCurrentNp && window.__getCurrentNp();
      if (np) return open({ title: np.line3 || "", artist: np.line2 || "", image_key: np.image_key, source: np.source || "" });
      const a = window.__currentAlbum;
      if (a) open({ title: a.title || "", artist: a.subtitle || "", image_key: a.image_key, source: a.source || "" });
    });
  }
})();
