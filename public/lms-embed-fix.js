// @ts-check
"use strict";
// Lyrion's settings pages in the app's frames, made to fit (Step 6, item 70). On the server, its proxy adds the fixes to
// each page it passes on (index.js lmsProxy). Served by the plugin, a frame shows Lyrion's page on the app's own origin,
// so the app adds the same things itself each time a frame loads — every page clicked to inside it too: the viewport
// (Lyrion's pages have none: a phone would lay them out desktop-wide), lms-embed-fix.css, and, except on Material's own
// pages, lms-embed.css (the app's look). A page the proxy already fixed carries #musicd-embed-fix and is left alone.
(function lmsEmbedFix() {
  /** @param {HTMLIFrameElement} frame */
  function fix(frame) {
    let doc = null;
    try { doc = frame.contentDocument; } catch (e) { return; }   // another origin (a video): not ours
    if (!doc || !doc.head || doc.getElementById("musicd-embed-fix")) return;
    const path = (doc.location && doc.location.pathname) || "";
    if (!/^\/(?:material|settings|plugins|Default|DarkLogic)\//.test(path)) return;   // only Lyrion's own pages
    const add = (/** @type {string} */ tag, /** @type {Record<string, string>} */ attrs) => {
      const el = doc.createElement(tag);
      for (const k of Object.keys(attrs)) el.setAttribute(k, attrs[k]);
      doc.head.appendChild(el);
    };
    if (!doc.querySelector('meta[name="viewport"]')) add("meta", { name: "viewport", content: "width=device-width, initial-scale=1" });
    add("link", { rel: "stylesheet", href: "/lms-embed-fix.css", id: "musicd-embed-fix" });
    if (!/^\/material\//.test(path)) add("link", { rel: "stylesheet", href: "/lms-embed.css" });   // Material draws itself
  }
  // A frame's load does not bubble; caught on the way down, for every frame the app makes.
  document.addEventListener("load", (e) => { const t = /** @type {any} */ (e.target); if (t && t.tagName === "IFRAME") fix(t); }, true);
})();
