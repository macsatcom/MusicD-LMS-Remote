/*
 * file-tags.js — Settings → LMS server's "Tags from your music files" (owner, bug-list item 157: "we need to adopt
 * support for all tags"): the Mallard Plugin reads these fields from the music files (ROONALBUMTAG, STYLE at the album;
 * ROONTRACKTAG, MOOD, GROUPING, TAGS at the track; and any of the owner's own) and the album or track wears each value
 * as a tag. The plugin's /api/settings/file-tags; Mallard's Settings → LMS server reads the same one. Hidden where
 * nothing answers (a Lyrion without the Mallard Plugin). A file of its own because app.js only shrinks.
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 */
(() => {
  const block = document.getElementById("file-tags-block");
  const toggle = /** @type {HTMLInputElement|null} */ (document.getElementById("file-tags-toggle"));
  const album = /** @type {HTMLInputElement|null} */ (document.getElementById("file-tags-album"));
  const track = /** @type {HTMLInputElement|null} */ (document.getElementById("file-tags-track"));
  const status = document.getElementById("file-tags-status");
  if (!block || !toggle || !album || !track) return;
  /** @type {{ album: string[], track: string[] }} */
  let defaults = { album: [], track: [] };

  /** "Last looked …: 12 albums and 40 tracks tagged from 3,210 files." — what the plugin's last look found. */
  function said(j) {
    const s = j.status || {};
    if (!j.on) return "Off: no tags are read from your files.";
    if (s.busy) return "Reading your files… " + (s.read || 0).toLocaleString() + " read so far.";
    if (!s.at) return "Your files are read a minute after Lyrion starts, and after every scan.";
    const n = (x, one) => x.toLocaleString() + " " + one + (x === 1 ? "" : "s");
    return n(s.albums || 0, "album") + " and " + n(s.tracks || 0, "track") + " tagged from " + n(s.files || 0, "file") + ".";
  }
  function show(j) {
    toggle.checked = !!j.on;
    album.value = (j.album || []).join(", ");
    track.value = (j.track || []).join(", ");
    if (j.defaults) defaults = j.defaults;
    if (status) status.textContent = said(j);
  }
  async function load() {
    try {
      const r = await fetch("/api/settings/file-tags", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      show(await r.json());
      block.classList.remove("hidden");
      document.getElementById("file-tags-divider")?.classList.remove("hidden");
    } catch (e) {
      block.classList.add("hidden");
      document.getElementById("file-tags-divider")?.classList.add("hidden");
    }
  }
  /** @param {object} body */
  async function save(body) {
    try {
      const r = await fetch("/api/settings/file-tags", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "Couldn’t save that");
      show(j);
      if (window.__showToast) window.__showToast(j.on ? "Saved: your files are read again now" : "Saved", "success");
    } catch (e) {
      if (window.__showToast) window.__showToast(e instanceof Error ? e.message : String(e), "error");
      load();
    }
  }
  toggle.addEventListener("change", () => save({ on: toggle.checked }));
  document.getElementById("file-tags-save")?.addEventListener("click", () => save({ album: album.value, track: track.value }));
  document.getElementById("file-tags-defaults")?.addEventListener("click", () => save({ album: defaults.album, track: defaults.track }));
  // read again each time Settings → LMS server opens (the look moves on while the page is open)
  document.addEventListener("click", (e) => {
    const t = e.target instanceof Element ? e.target.closest(".settings-nav-item[data-pane=\"lms\"]") : null;
    if (t) setTimeout(load, 50);
  });
  load();
})();
