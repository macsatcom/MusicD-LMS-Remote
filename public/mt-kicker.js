/*
 * mt-kicker.js — the mini player's kicker, "ROOM · FORMAT" above the title (bug-list item 86: the web page as Mallard's
 * MiniPlayer.kt draws it). The room is the zone picker's chosen name; the format is the server's own words for the
 * playing track (lib/nowquality.js, /api/zone-state now_playing.format) cut as Mallard's core NowPlayingView.formatWord
 * cuts them: the format alone, "FLAC 24/96", "Opus 256" (no kbps, nothing after " · "). Shown only in the Mallard theme
 * (hifi.css; empty, it takes no room). Repainted when the bar's words change, and when the room is chosen.
 * A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  /** The format as the kicker reads it. @param {any} f @returns {string} */
  function formatWord(f) {
    if (!f || !f.text) return "";
    let text = String(f.text);
    if (f.kind === "opus" && !text.startsWith("Opus")) text = ("Opus " + text).trim();
    return text.split(" · ")[0].replace(/\s*kbps$/i, "").trim();
  }
  /** "ROOM · FORMAT" (upper case by the stylesheet) from the room's name and the playing track's format. */
  function kicker(room, format) { return [room, formatWord(format)].filter(Boolean).join(" · "); }
  window.__mtKicker = { formatWord, kicker };

  const el = document.getElementById("mt-kicker");
  if (!el) return;
  const zone = document.getElementById("zone-select");
  function paint() {
    const opt = zone && zone.selectedIndex >= 0 ? zone.options[zone.selectedIndex] : null;
    const np = window.__getCurrentNp ? window.__getCurrentNp() : null;
    const text = np ? kicker(opt ? opt.textContent.trim() : "", np.format) : "";
    if (el.textContent !== text) el.textContent = text;
  }
  for (const id of ["mt-title", "mt-artist"]) {
    const t = document.getElementById(id);
    if (t) new MutationObserver(paint).observe(t, { childList: true, characterData: true, subtree: true });
  }
  if (zone) zone.addEventListener("change", () => setTimeout(paint, 0));
  paint();
})();
