// @ts-check
/*
 * screen-keep.js — what a screen already shows is not drawn again (owner, bug-list item 56: "Lots of UI is refreshing
 * repeatedly when returning to screens that don't need to readily refresh"). A row or list asked again as a screen
 * comes back keeps its tiles, their pictures and its scroll when the answer is the same as what it shows, and is
 * rebuilt only when something in it changed. The signature is what the person SEES (names, covers, places), never the
 * engine's tokens, which are minted afresh on every answer.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  /** @type {WeakMap<Element, string>} */ const shown = new WeakMap();
  /**
   * Whether [el] already shows what [sig] describes (and has something in it); if not, it is marked as showing it now,
   * for the caller to draw. @param {Element} el @param {any} sig
   */
  w.__showsAlready = (el, sig) => {
    const s = typeof sig === "string" ? sig : JSON.stringify(sig);
    if (shown.get(el) === s && el.childElementCount > 0) return true;
    shown.set(el, s);
    return false;
  };
  /** Forget what [el] shows, so the next answer draws it whatever it is. @param {Element} el */
  w.__forgetShown = (el) => { shown.delete(el); };

  /**
   * A screen's list as last drawn, kept to be put back at once when the screen opens again (Playlists, Dynamic Playlists,
   * Favourites): [show] puts it back (instead of "Loading…"), [same] says the fresh answer is what it already shows,
   * [keep] holds what was just drawn. The nodes are the very ones drawn: their tiles, listeners and pictures.
   */
  w.__listKeeper = () => {
    /** @type {Node[]} */ let nodes = []; let sig = "";
    return {
      /** @param {Element} body @returns {boolean} whether it was put back */
      show(body) { if (!nodes.length) return false; body.innerHTML = ""; for (const n of nodes) body.appendChild(n); return true; },
      /** Whether [body] shows the kept list now. @param {Element} body */
      showing(body) { return nodes.length > 0 && nodes[0].parentNode === body; },
      /** @param {Element} body @param {any} data */
      same(body, data) { return this.showing(body) && sig === JSON.stringify(data); },
      /** @param {Element} body @param {any} data */
      keep(body, data) { nodes = Array.from(body.childNodes); sig = JSON.stringify(data); },
      forget() { nodes = []; sig = ""; },
    };
  };
})();
