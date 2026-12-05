// @ts-check
/*
 * split-screen.js — SPLIT SCREEN MODE (owner, 5 Dec, bug-list item 218: "the Searching and building the Music Queue on
 * one Screen"; Mallard's SplitShell.kt draws the same natively). Switched on in Settings → Appearance (saved on this
 * device), it applies where split-layout.js says there is room: the page AS ON A PHONE on the left — the page itself,
 * in its own frame (?split=left), so it lays itself out and behaves exactly as on a phone — without its mini player,
 * a hairline, and Now playing with its Queue tab on the right, always there (this page's own Now playing, pinned).
 * On a computer the hairline can be dragged (kept as musicd-split-left).
 *
 * The halves keep each other in step: a zone chosen on either is the other's (rra-zone's storage event), a change of
 * what plays asks both to look at once (__pollTransport, passed on by postMessage), and an album or artist opened from
 * Now playing opens on the left.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const L = w.SplitLayout;
  if (!L) return;
  const root = document.documentElement;
  const isLeft = root.classList.contains("split-left");
  const KEY = "musicd-split", LEFT_KEY = "musicd-split-left";
  /** @param {string} k */
  const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  /** @param {string} k @param {string} v */
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode: this visit only */ } };
  const fine = w.matchMedia ? w.matchMedia("(pointer: fine)") : null;
  const real = () => w.__realScreen || { w: screen.width, h: screen.height };
  const roomy = () => L.possible(Math.min(real().w, real().h));

  /** @type {HTMLIFrameElement | null} */ let frame = null;
  /** The other half's window, if there is one. */
  const other = () => (isLeft ? w.parent : frame && frame.style.display !== "none" ? frame.contentWindow : null);

  // ---- both halves: one zone, and both look at once when what plays changes ----
  w.addEventListener("storage", (/** @type {StorageEvent} */ e) => {
    if (e.key === "rra-zone" && e.newValue && w.__loadZones) { w.__loadZones().then(() => w.__pollTransport && w.__pollTransport()); }
    if (e.key === KEY && !isLeft) apply();
  });
  const poll = w.__pollTransport;
  if (poll) w.__pollTransport = () => {
    poll();
    const o = other();
    if (o) try { o.postMessage({ mallard: "split-poll" }, location.origin); } catch (e) { /* gone */ }
  };
  w.addEventListener("message", (/** @type {MessageEvent} */ e) => {
    if (e.origin === location.origin && e.data && e.data.mallard === "split-poll" && poll) poll();
  });

  // ---- the switch, Settings → Appearance (either half) ----
  const toggle = /** @type {HTMLInputElement | null} */ (document.getElementById("split-toggle"));
  const note = document.getElementById("split-note");
  function drawSwitch() {
    if (!toggle) return;
    const can = roomy();
    toggle.checked = can && read(KEY) === "1";
    toggle.disabled = !can;
    const block = toggle.closest(".settings-block");
    if (block instanceof HTMLElement) block.style.opacity = can ? "" : "0.45";
    if (note) note.textContent = can ? L.NOTE : L.NOTE_PHONE;
  }
  if (toggle) toggle.addEventListener("change", () => {
    write(KEY, toggle.checked ? "1" : "0");
    if (!isLeft) apply();   // the left half's change reaches the page by the storage event
  });
  drawSwitch();
  w.addEventListener("resize", drawSwitch);

  if (isLeft) return;

  // ---- the page: the frame, the hairline, Now playing pinned on the right ----
  const modal = document.getElementById("album-modal");
  const line = document.createElement("div");
  line.className = "split-divider"; line.setAttribute("role", "separator"); line.setAttribute("aria-orientation", "vertical");

  function build() {
    frame = document.createElement("iframe");
    frame.className = "split-frame"; frame.title = "Mallard";
    frame.src = location.pathname + "?split=left";
    document.body.append(frame, line);
  }

  let kind = "none";
  function apply() {
    const on = read(KEY) === "1";
    kind = on ? L.kind(innerWidth, innerHeight, !!(fine && fine.matches)) : "none";
    if (kind === "none") {
      if (!root.classList.contains("split")) return;
      root.classList.remove("split", "split-desktop", "split-narrow");
      if (!on && frame) { frame.remove(); line.remove(); frame = null; }   // switched off: gone
      else if (frame) { frame.style.display = "none"; line.style.display = "none"; }   // turned upright: kept for turning back
      const close = modal && modal.querySelector("[data-close]");
      if (close instanceof HTMLElement) close.click();   // the page underneath, as it was
      return;
    }
    const lw = L.left(kind, innerWidth, Number(read(LEFT_KEY)) || 0), rw = innerWidth - lw - 1;
    root.style.setProperty("--split-left", lw + "px");
    root.classList.add("split");
    root.classList.toggle("split-desktop", kind === "desktop");
    // Now playing's two columns (np-landscape.css) only where the right side itself is that shape
    root.classList.toggle("split-narrow", !(rw * 4 >= innerHeight * 5 && rw >= 768));
    if (!frame) build();
    else { frame.style.display = ""; line.style.display = ""; }
    const settings = document.querySelector("#settings-overlay:not(.hidden) [data-settings-close]");
    if (settings instanceof HTMLElement) settings.click();
    pin();
  }

  const opening = w.__openAlbum;
  function pin() {
    if (!root.classList.contains("split") || !modal || !opening) return;
    if (!modal.classList.contains("hidden") && modal.classList.contains("np-mode")) return;
    const np = w.__getCurrentNp && w.__getCurrentNp();
    const zone = /** @type {HTMLSelectElement | null} */ (document.getElementById("zone-select"));
    opening(np ? { title: np.line3 || np.line1 || "", subtitle: np.line2 || "", image_key: np.image_key } : { title: "", subtitle: "" },
      { source: "now-playing", zoneId: zone ? zone.value : undefined });
  }
  if (modal) new MutationObserver(() => { if (root.classList.contains("split")) setTimeout(pin, 0); })
    .observe(modal, { attributes: true, attributeFilter: ["class"] });
  setInterval(pin, 3000);   // the zone list and Now playing come after the first look
  // Pinned before anything was known to play, the cover was hidden (app.js openAlbum with no image_key) and the poll
  // only changes its src: show it once it has one
  const art = /** @type {HTMLImageElement | null} */ (document.getElementById("modal-img"));
  if (art && modal) new MutationObserver(() => {
    if (art.getAttribute("src") && art.style.display === "none" && modal.classList.contains("np-mode") && root.classList.contains("split")) art.style.display = "";
  }).observe(art, { attributes: true, attributeFilter: ["src", "style"] });

  // An album or an artist opened from Now playing opens on the left
  const left = () => (frame && frame.contentWindow ? /** @type {any} */ (frame.contentWindow) : null);
  if (opening) w.__openAlbum = (/** @type {any} */ album, /** @type {any} */ opts) => {
    const f = left();
    if (root.classList.contains("split") && !(opts && opts.source === "now-playing") && f && f.__openAlbum) return f.__openAlbum(album, opts);
    return opening(album, opts);
  };
  document.addEventListener("click", (e) => {
    if (!root.classList.contains("split")) return;
    const t = /** @type {any} */ (e.target);
    const artist = t && t.closest && t.closest("#album-modal .np-artist-link, #album-modal .modal-artist-link");
    const album = t && t.closest && t.closest("#np-album");
    const f = left();
    if (!f || (!artist && !album)) return;
    e.preventDefault(); e.stopPropagation();
    if (artist && f.__showArtistAlbums) {
      const shut = f.document.querySelector("#album-modal:not(.hidden) [data-close]");
      if (shut) shut.click();   // an album open there gives way to the artist
      f.__showArtistAlbums(artist.textContent || "");
    }
    else if (album) { const there = f.document.getElementById("np-album"); if (there) there.click(); }
  }, true);
  // Now playing stays: Escape closes what is over it, never it
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("split") && !document.querySelector(".dropdown-menu")) e.stopPropagation();
  }, true);

  // ---- the hairline, dragged on a computer ----
  line.addEventListener("pointerdown", (e) => {
    if (kind !== "desktop") return;
    e.preventDefault();
    line.setPointerCapture(e.pointerId);
    root.classList.add("split-dragging");
    /** @param {PointerEvent} m */
    const move = (m) => root.style.setProperty("--split-left", L.left("desktop", innerWidth, Math.round(m.clientX)) + "px");
    const up = (/** @type {PointerEvent} */ u) => {
      line.removeEventListener("pointermove", move); line.removeEventListener("pointerup", up); line.removeEventListener("pointercancel", up);
      root.classList.remove("split-dragging");
      write(LEFT_KEY, String(L.left("desktop", innerWidth, Math.round(u.clientX))));
      apply();
    };
    line.addEventListener("pointermove", move); line.addEventListener("pointerup", up); line.addEventListener("pointercancel", up);
  });

  w.addEventListener("resize", apply);
  apply();
})();
