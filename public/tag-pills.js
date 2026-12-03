/*
 * tag-pills.js — the tags an album or an artist wears, as Roon shows them (owner, 3 Dec, bug-list item 165): a row of
 * pills, brass outline, the page's own colour inside and the tag's name in brass, centred under the album page's Play
 * Now / Queue and under an artist page's Play / Shuffle, with room above and below. Every tag it wears, the owner's and
 * its music files' (item 157). A tap opens the tag's page (tag-page.js). No tags, no row.
 * Read from GET /api/tags/album?offset= and /api/tags/artist?name= (lib/tag-routes.js; the plugin's ApiTags.pm), and
 * read again whenever the tags sheet changes something (tags.js calls __tagPillsRefresh).
 * Mallard draws the same (TagPills.kt, core Tags.pillsOf: one rule, lib/tagpills.test.js and TagsTest).
 * A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  /** The names a row shows: [mine] then [file], each once (case aside), in the order given. */
  function pillsOf(mine, file) {
    const seen = new Set(), out = [];
    for (const n of [].concat(mine || [], file || [])) {
      if (typeof n !== "string" || !n.trim()) continue;
      const k = n.trim().toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(n.trim()); }
    }
    return out;
  }
  window.__tagPills = { pillsOf };
  if (typeof document === "undefined" || !document.body) return;

  /** @type {{ row: HTMLElement, path: string } | null} */ let shown = null;
  let ask = 0;

  function paint(row, names) {
    row.textContent = "";
    for (const n of names) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tag-pill"; b.textContent = n;
      b.setAttribute("aria-label", "Tag " + n);
      b.addEventListener("click", () => {
        if (!window.__openTagPage) return;
        // over the album page, the page goes first: the tag's page is a screen of its own
        const modal = document.getElementById("album-modal");
        if (modal && row.closest("#album-modal")) { const back = modal.querySelector(".modal-close[data-close]"); if (back) /** @type {HTMLElement} */ (back).click(); }
        window.__openTagPage(n);
      });
      row.appendChild(b);
    }
    row.hidden = !names.length;
  }

  async function fill(row, path) {
    const mine = ++ask;
    shown = { row, path };
    try {
      const r = await fetch(path, { cache: "no-store" });
      const j = r.ok ? await r.json() : null;
      if (mine !== ask || !row.isConnected) return;
      paint(row, j ? pillsOf(j.tags, j.file) : []);
    } catch (e) { if (mine === ask) paint(row, []); }
  }

  /** The row [after] the given element (made once, kept), filled for [path]; null/empty path: no row. */
  function place(after, id, path) {
    if (!after) return;
    let row = document.getElementById(id);
    if (!row) { row = document.createElement("div"); row.id = id; row.className = "tag-pills"; row.hidden = true; }
    if (after.nextElementSibling !== row) after.after(row);
    if (!path) { ask++; paint(row, []); return; }
    fill(row, path);
  }

  /** An album page: [album] with a library offset; any other (Now playing, a catalogue album) has none. */
  window.__tagPillsAlbum = (album) => place(document.querySelector("#album-modal .modal-action-row"), "album-tag-pills",
    album && Number.isInteger(album.offset) && album.offset >= 0 ? "/api/tags/album?offset=" + album.offset : "");
  /** An artist page: under [buttons] (its Play / Shuffle), the artist [name]'s. */
  window.__tagPillsArtist = (buttons, name) => place(buttons, "artist-tag-pills", name ? "/api/tags/artist?name=" + encodeURIComponent(name) : "");
  /** Read the row on screen again (a tag added or taken off). */
  window.__tagPillsRefresh = () => { if (shown && shown.row.isConnected) fill(shown.row, shown.path); };
})();
