// @ts-check
/*
 * in-lyrion.js — what the page leaves out when Mallard in Lyrion serves it (/api/status app "mallard"): the label logo
 * picker, the Mallard SERVER's (Discogs' logos) — the plugin keeps no label logos (owner; item 70's audit: it was offered
 * and did nothing). Mallard's LabelScreen hides its Set logo the same way.
 */
(() => {
  "use strict";
  fetch("/api/status", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((s) => {
      if (!s || s.app !== "mallard") return;
      document.body.classList.add("in-lyrion");
      const st = document.createElement("style");   // a rule, not [hidden]: the button's own display would win over that
      st.textContent = "body.in-lyrion #labels-logo-btn { display: none !important; }";
      document.head.appendChild(st);
    })
    .catch(() => {});
})();
