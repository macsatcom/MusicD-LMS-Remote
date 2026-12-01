// @ts-check
/*
 * settings-move.js — Settings → System → Move to Lyrion (bug-list item 70, Step 80; Mallard's SettingsMove.kt, the same
 * words as its core Moved.words — change one, change both). Shown while this page is the Mallard SERVER's: until Lyrion
 * runs Mallard's plugin, new enough, Add to Lyrion puts the plugin's repository in Lyrion's list (then the plugin is
 * installed from Lyrion's Plugins and Lyrion restarted); once it does, a release build moves by itself and a test build
 * offers Move now. When the move is done the server retires and this page follows (moved.js).
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
  const block = $("move-block");
  if (!block) return;
  const toast = (/** @type {string} */ m, /** @type {boolean} */ bad = false) => { if (w.__showToast) w.__showToast(m, bad ? "error" : undefined); };

  /** What the row says (Mallard core Moved.words). @param {any} s */
  function words(s) {
    if (s.ready && s.auto) return `Lyrion runs Mallard ${s.plugin}. Mallard moves into Lyrion by itself shortly: your settings, favourites, playlists, covers and away-from-home come with it.`;
    if (s.ready) return `Lyrion runs Mallard ${s.plugin}. Move now to bring your settings, favourites, playlists, covers and away-from-home into Lyrion; this server then retires.`;
    if (s.plugin) return `Lyrion runs Mallard ${s.plugin}; ${s.min} or newer is needed. Update it in Lyrion's Plugins, then come back.`;
    return "First add Mallard to Lyrion: add its repository, install Mallard from Lyrion's Plugins, and restart Lyrion. Then the move can start.";
  }

  async function call(/** @type {string} */ url, /** @type {any} */ opts) {
    const r = await fetch(url, opts);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
    return j;
  }
  const post = (/** @type {string} */ url, /** @type {any} */ body) => call(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  /** @type {any} */ let state = null;
  async function load() {
    const st = await call("/api/status").catch(() => null);
    if (!st || st.app === "mallard") { block.classList.add("hidden"); return; }   // Mallard in Lyrion already: nothing to move
    state = await call("/api/move").catch(() => null);
    if (!state) { block.classList.add("hidden"); return; }   // a server without the move
    block.classList.remove("hidden");
    $("move-note").textContent = words(state) + (state.last && state.last.ok === false && state.last.error ? "\nLast try: " + state.last.error : "");
    const btn = $("move-btn");
    btn.classList.toggle("hidden", state.ready && state.auto);
    btn.textContent = state.ready ? "Move now" : "Add to Lyrion";
  }

  $("move-btn").addEventListener("click", async () => {
    if (!state) return;
    const btn = $("move-btn");
    btn.disabled = true;
    try {
      if (state.ready) {
        await post("/api/move", {});
        toast("Moving — this page follows to Lyrion by itself in a minute or two");
      } else {
        // the move's own choice first (a release build: the website's, which outlives this container)
        const helper = state.repo ? null : await call("/api/lms/helper").catch(() => null);
        await post("/api/lms/plugins/repos", { add: state.repo || (helper && helper.repo) });
        toast("Added — now install Mallard in Lyrion's Plugins, and restart Lyrion");
      }
    } catch (e) { toast(/** @type {Error} */ (e).message, true); }
    btn.disabled = false;
  });

  // read as the System pane opens (Settings' panes are drawn once and shown and hidden)
  const pane = block.closest("[data-pane]");
  if (pane) new MutationObserver(() => { if (!pane.classList.contains("hidden")) load(); }).observe(pane, { attributes: true, attributeFilter: ["class"] });
  load();
})();
