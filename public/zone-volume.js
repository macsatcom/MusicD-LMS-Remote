// @ts-check
/*
 * zone-volume.js — the volume at the foot of the zone picker (owner, 6 Dec, item 257: "Add the volume bar (when not set to
 * fixed 100%) to the bottom of the zones selector. This will match across all the UI for the mini transport bars").
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 * ONE volume panel per page: the page's own .vol-panel (the remote's in #mt-vol-popover, the Shelf's in #vol) MOVES into
 * the picker while the picker is open, and back into its sheet while that is open, so its slider, − and + keep their one
 * set of handlers and the page's own painting. It shows only while the volume button says the zone has a volume (not
 * hidden, not disabled: a zone fixed at 100% has none). Mallard's PlayOnMenu (ZoneVolume.kt) draws the same. The mini
 * players' volume buttons are hidden on every screen (item 261: zone-views.css, shelf-bar.css), so the picker is where
 * their volume is; Now playing keeps its own button and sheet (the owner) and is not attached.
 *   window.__zoneVolume.attach(picker, sheet, button, { paint })   paint: draw the panel for the zone now (the Shelf's
 *                                                                  only paints an open panel), when it moves in
 */
(() => {
  "use strict";

  /** @param {Element} el */
  const shut = (el) => el.classList.contains("hidden");

  /**
   * @param {HTMLElement|null} pop      the zone picker
   * @param {HTMLElement|null} sheet    the volume sheet that holds the panel
   * @param {HTMLButtonElement|null} btn the volume button: hidden or disabled while the zone's volume is fixed
   * @param {{ paint?: () => void }} [o]
   */
  function attach(pop, sheet, btn, o = {}) {
    const panel = sheet && sheet.querySelector(".vol-panel");
    if (!pop || !sheet || !panel || !btn) return null;
    const box = document.createElement("div");
    box.className = "zone-volume hidden";
    box.innerHTML = '<div class="np-popover-title">Volume</div>';
    pop.appendChild(box);   // last: under Play on, and under Group zones and Device power
    const fixed = () => btn.classList.contains("hidden") || btn.disabled;
    function place() {
      // the sheet first: opened, the panel is its own again, and the picker gives way to it
      if (!shut(sheet) && !shut(pop)) pop.classList.add("hidden");
      const inPicker = shut(sheet) && !shut(pop) && !fixed();
      box.classList.toggle("hidden", !inPicker);
      if (inPicker && panel && panel.parentElement !== box) { box.appendChild(panel); if (o.paint) o.paint(); }
      else if (!inPicker && panel && panel.parentElement !== sheet) sheet.appendChild(panel);
    }
    const watch = new MutationObserver(place);
    for (const el of [pop, sheet, btn]) watch.observe(el, { attributes: true, attributeFilter: ["class", "disabled"] });
    place();
    return { place };
  }

  /** @type {any} */ (window).__zoneVolume = { attach };
  // the remote's mini player (the Shelf page attaches its own: shelf-player.js)
  const $ = (/** @type {string} */ id) => document.getElementById(id);
  attach($("mt-zone-popover"), $("mt-vol-popover"), /** @type {HTMLButtonElement|null} */ ($("mt-vol-btn")));
})();
