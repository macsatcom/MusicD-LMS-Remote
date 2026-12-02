/*
 * menu-rescan.js — the Lyrion the side menu's "Rescan library" rescans, named under it (Mallard's MenuDrawer: its
 * sub-line from /api/status's core_name, "Lyrion Music Server 9.2.0"; bug-list item 86). Asked as the menu opens
 * (app.js's "mallard-menu"), kept between opens; nothing shown until it is known. A file of its own: app.js only shrinks.
 */
(function () {
  "use strict";
  const sub = document.getElementById("menu-rescan-sub");
  if (!sub) return;
  let asking = false;
  async function ask() {
    if (asking) return;
    asking = true;
    try {
      const r = await fetch("/api/status", { cache: "no-store" });
      const j = r.ok ? await r.json() : null;
      const name = j && typeof j.core_name === "string" ? j.core_name.trim() : "";
      if (name && sub.textContent !== name) sub.textContent = name;
    } catch (e) { /* the menu keeps what it last said */ }
    finally { asking = false; }
  }
  document.addEventListener("mallard-menu", ask);
})();
