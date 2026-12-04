/*
 * plugin-toast.js — Home's toast for Lyrion's plugin updates (owner, 1 Dec, item 12), as Mallard's Home shows it (core
 * HomeToasts.kt: the SAME words — lib/plugintoast.test.js runs both over one table; change one, change both). What
 * Lyrion offers (Mallard's own update among them) with Install — every update downloaded, then Lyrion restarted
 * (/api/lms/plugin-updates/apply) —, Review (the Plugins page, to see what is in each first; item 181) and Not Now, which hides it on this device for 24 hours. The Plugins page's own
 * Restart LMS is left as it is. Only Mallard in Lyrion answers /api/lms/plugin-updates; a Mallard server shows nothing.
 */
(function () {
  "use strict";
  const SNOOZE_KEY = "mallard-plugins-not-now", DAY = 24 * 60 * 60 * 1000, LOOK = 15 * 60 * 1000;

  /** The toast's head and line for an answer ({ updates: [{ title, version }], restart }) — HomeToasts.kt's words. */
  function words(a) {
    const ups = (a && a.updates) || [];
    if (!ups.length) return { head: "Lyrion needs a restart", line: "Plugin changes are downloaded: restart Lyrion to use them.", button: "Restart LMS" };
    const names = ups.map((u) => (u.version ? `${u.title || u.name} ${u.version}` : u.title || u.name));
    const list = names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
    // only on offer: many keep Lyrion's automatic updates off to see what is in one first (item 181)
    const one = names.length === 1;
    return { head: "Plugin updates available", line: `${list} ${one ? "is" : "are"} available. Install downloads ${one ? "it" : "them"} and restarts Lyrion.`, button: "Install" };
  }
  const shows = (a) => !!a && ((a.updates && a.updates.length > 0) || !!a.restart);
  const snoozed = () => { try { return Date.now() < Number(localStorage.getItem(SNOOZE_KEY) || 0); } catch (e) { return false; } };
  const snooze = () => { try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + DAY)); } catch (e) { /* this visit only */ } };
  window.__pluginToastWords = { words, shows };   // the words, for lib/plugintoast.test.js (run with no document)
  if (typeof document === "undefined") return;

  let el = null, restarting = false;
  function draw(a) {
    window.__pluginUpdates = !!a;   // in Lyrion this toast speaks for Mallard's own update too (app.js leaves it to this)
    const own = document.getElementById("update-toast"), acts = document.getElementById("update-actions");
    if (a && own && !(acts && acts.classList.contains("busy"))) own.classList.remove("open");   // ...even if it looked first
    const on = shows(a) && !snoozed() && !restarting;
    if (!on) { if (el) el.classList.remove("open"); return; }
    if (!el) {
      el = document.createElement("div");
      el.className = "update-toast plugin-toast";
      el.setAttribute("role", "status");
      el.innerHTML = '<div class="update-toast-top"><span class="update-text"><b class="pt-head"></b><br><span class="pt-line"></span></span>' +
        '<div class="update-actions"><button type="button" class="primary-btn pt-restart"><span class="pt-button">Install</span></button>' +
        '<button type="button" class="icon-btn update-later pt-review">Review</button>' +
        '<button type="button" class="icon-btn update-later pt-later">Not Now</button></div></div>';
      const anchor = document.getElementById("update-toast");
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(el, anchor.nextSibling); else document.body.appendChild(el);
      el.querySelector(".pt-later").addEventListener("click", () => { snooze(); el.classList.remove("open"); });
      el.querySelector(".pt-restart").addEventListener("click", restart);
      el.querySelector(".pt-review").addEventListener("click", () => { el.classList.remove("open"); if (window.__openPlugins) window.__openPlugins(); });
    }
    const w = words(a);
    el.querySelector(".pt-head").textContent = w.head;
    el.querySelector(".pt-line").textContent = w.line;
    el.querySelector(".pt-button").textContent = w.button;
    el.classList.add("open");
  }
  async function restart() {
    restarting = true;
    el.classList.remove("open");
    try {
      const r = await fetch("/api/lms/plugin-updates/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      if (window.__showToast) window.__showToast("Lyrion is installing the updates and restarting — Mallard is back in a minute or two");
    } catch (e) {
      restarting = false;
      if (window.__showToast) window.__showToast("Couldn't restart Lyrion: " + e.message, "error");
      look();
    }
  }
  async function look() {
    try {
      const r = await fetch("/api/lms/plugin-updates", { cache: "no-store" });
      draw(r.ok ? await r.json() : null);
    } catch (e) { /* offline: the next look */ }
  }
  look();
  setInterval(look, LOOK);
})();
