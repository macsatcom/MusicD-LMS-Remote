// @ts-check
/*
 * queue-edit.js — the Queue's ⋯ menu, its tick boxes and its grab pads (owner, 4 Dec, item 193: "for those who could be
 * struggling with long press on the queue screen, add an overflow menu and add select tracks to it … tick boxes to the
 * track lines … Click with a mouse or trackpad will add a tick … similar options to what Roon has"; "On all screen types I
 * want a grab pad … Hold to grab and move up or down the queue … Multi-select activated and multiple tracks selected, grab
 * to hold would work on any grab pad and move them together. If selected tracks have tracks in between not selected, they
 * remain where they are and the group moves as one"). Mallard's QueueScreen.kt draws the same, from core QueueMenu (the
 * same table as QueueMenu here: lib/queueedit.test.js / QueueMenuTest).
 *
 * app.js's loadQueue draws the rows and calls window.__queueDrawn({ list, items, cur, zone, reload }) after each draw:
 * the rows are the list's <li>s but its "Now playing" divider, one per item. The playing track (the first) never moves and
 * nothing lands above it; every other row has a grab pad (⠿). Selecting: a tap or a click on a row ticks it (not Play from
 * here, not ✕). Every change goes to the server (/api/queue/move, /api/queue/clear, /api/queue/remove) and the queue is
 * read again.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;

  /** The ⋯ menu's rows: what the screen offers for what is chosen. Mallard's core QueueMenu.rows is the same table. */
  const QueueMenu = {
    LABELS: /** @type {Record<string, string>} */ ({ select: "Select tracks", clear: "Clear upcoming tracks", "play-now": "Play now", "play-next": "Play next",
      "move-end": "Move to end", remove: "Remove from queue", "select-all": "Select all", done: "Done" }),
    /** @param {boolean} selecting @param {number} picked @param {number} upcoming the tracks after the playing one @returns {string[]} */
    rows(selecting, picked, upcoming) {
      if (!selecting) return upcoming > 0 ? ["select", "clear"] : [];
      const all = picked < upcoming ? ["select-all"] : [];
      return picked > 0 ? ["play-now", "play-next", "move-end", "remove", ...all, "done"] : [...all, "done"];
    },
    /** @param {boolean} selecting @param {number} picked */
    heading(selecting, picked) {
      if (!selecting) return "Queue";
      return picked === 0 ? "Tap tracks to select them" : `${picked} track${picked === 1 ? "" : "s"} selected`;
    },
  };
  w.QueueMenu = QueueMenu;

  const DOTS = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const toast = (/** @type {string} */ m, /** @type {string} [k] */ k) => { if (w.__showToast) w.__showToast(m, k); };

  /** The queue as last drawn. @type {{ list: HTMLElement, items: any[], cur: number|null, zone: string, reload: () => any }|null} */
  let q = null;
  let selecting = false;
  /** @type {Set<number>} */ const picked = new Set();

  /** The rows, one per item (the divider left out). @returns {HTMLElement[]} */
  const rows = () => (q ? /** @type {HTMLElement[]} */ ([...q.list.children]).filter((li) => !li.classList.contains("q-divider")) : []);
  const qidOf = (/** @type {HTMLElement} */ li) => Number(li.dataset.qid);
  const upcoming = () => (q ? Math.max(0, q.items.length - 1) : 0);

  /** The head: the summary, the selection's count, Done and ⋯ (made once, around app.js's #queue-summary). */
  function head() {
    const summary = document.getElementById("queue-summary");
    if (!summary) return null;
    let box = document.getElementById("queue-head");
    if (!box) {
      box = document.createElement("div"); box.id = "queue-head"; box.className = "queue-head";
      /** @type {HTMLElement} */ (summary.parentNode).insertBefore(box, summary);
      box.appendChild(summary);
      const count = document.createElement("div"); count.id = "queue-picked"; count.className = "queue-picked hidden";
      const done = document.createElement("button"); done.type = "button"; done.id = "queue-done"; done.className = "queue-done hidden"; done.textContent = "Done";
      done.addEventListener("click", () => setSelecting(false));
      const more = document.createElement("button"); more.type = "button"; more.id = "queue-more"; more.className = "queue-more";
      more.setAttribute("aria-label", "Queue options"); more.innerHTML = DOTS;
      more.addEventListener("click", () => openMenu(more));
      box.append(count, done, more);
    }
    return box;
  }

  /** The head and the rows as the selection is. */
  function paint() {
    const box = head();
    if (!box || !q) return;
    /** @type {HTMLElement} */ (document.getElementById("queue-more")).classList.toggle("hidden", !QueueMenu.rows(selecting, picked.size, upcoming()).length);
    /** @type {HTMLElement} */ (document.getElementById("queue-done")).classList.toggle("hidden", !selecting);
    const count = /** @type {HTMLElement} */ (document.getElementById("queue-picked"));
    count.classList.toggle("hidden", !selecting);
    count.textContent = QueueMenu.heading(true, picked.size);
    /** @type {HTMLElement} */ (document.getElementById("queue-summary")).classList.toggle("hidden", selecting);
    q.list.classList.toggle("is-selecting", selecting);
    for (const li of rows()) {
      const on = picked.has(qidOf(li));
      li.classList.toggle("is-picked", on);
      const c = li.querySelector(".q-check");
      if (c) c.setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  /** @param {boolean} on */
  function setSelecting(on) { selecting = on; picked.clear(); paint(); }

  /** A POST to the server, then the queue read again (also after a failure: the rows go back as they are). */
  async function send(/** @type {string} */ path, /** @type {any} */ body, /** @type {string} */ said) {
    if (!q) return;
    const reload = q.reload;
    try {
      const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ zone_or_output_id: q.zone, ...body }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      if (said) toast(said);
    } catch (e) { toast("Couldn't change the queue: " + /** @type {Error} */ (e).message, "error"); }
    selecting = false; picked.clear();
    reload();
  }
  /** The queue's length as drawn, when the server can check it (the playing track's place known). */
  const count = () => (q && Number.isInteger(q.cur) ? /** @type {number} */ (q.cur) + q.items.length : undefined);
  /** The chosen tracks, in the queue's order. */
  const chosen = () => rows().map(qidOf).filter((id) => picked.has(id));

  /** @param {string} id */
  async function run(id) {
    if (!q) return;
    const ids = chosen();
    if (id === "select") return setSelecting(true);
    if (id === "done") return setSelecting(false);
    if (id === "select-all") { for (const li of rows().slice(1)) picked.add(qidOf(li)); return paint(); }
    if (id === "clear") {
      if (!window.confirm("Clear the upcoming tracks? The playing track carries on.")) return;
      return send("/api/queue/clear", {}, "Upcoming tracks cleared");
    }
    if (!ids.length) return;
    if (id === "play-now") return send("/api/queue/move", { queue_item_ids: ids, place: "next", play: true, count: count() }, "");
    if (id === "play-next") return send("/api/queue/move", { queue_item_ids: ids, place: "next", count: count() }, ids.length === 1 ? "Playing next" : `${ids.length} tracks playing next`);
    if (id === "move-end") return send("/api/queue/move", { queue_item_ids: ids, place: "end", count: count() }, "Moved to the end");
    if (id === "remove") {
      const names = rows().filter((li) => picked.has(qidOf(li))).map((li) => (li.querySelector(".q-title") || {}).textContent || "");
      if (!window.confirm(`Remove ${names.length === 1 ? `"${names[0] || "this track"}"` : names.length + " tracks"} from the queue?`)) return;
      const reload = q.reload, zone = q.zone;
      try {
        for (const i of ids.slice().sort((a, b) => b - a)) {   // the highest first: none shifts
          const r = await fetch("/api/queue/remove", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ zone_or_output_id: zone, queue_item_id: i }) });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
        }
      } catch (e) { toast("Couldn't remove: " + /** @type {Error} */ (e).message, "error"); }
      selecting = false; picked.clear();
      reload();
    }
  }

  /** @param {HTMLElement} btn */
  function openMenu(btn) {
    if (!w.__openOptionsMenu) return;
    w.__openOptionsMenu(btn, (/** @type {HTMLElement} */ menu) => {
      menu.textContent = "";
      const h = document.createElement("div"); h.className = "page-menu-head"; h.textContent = QueueMenu.heading(selecting, picked.size);
      menu.appendChild(h);
      for (const id of QueueMenu.rows(selecting, picked.size, upcoming())) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "lib-sort-row"; b.setAttribute("role", "menuitem"); b.dataset.queue = id;
        const l = document.createElement("div"); l.className = "lib-sort-label"; l.textContent = QueueMenu.LABELS[id];
        b.appendChild(l);
        b.addEventListener("click", () => { if (w.__closeOptionsMenu) w.__closeOptionsMenu(); run(id); });
        menu.appendChild(b);
      }
    }, "Queue options");
  }

  // ---- the grab pads -------------------------------------------------------------------------------------------------

  /** The scroller the queue sits in (the modal's body). @param {HTMLElement} el */
  function scrollerOf(el) {
    for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p; }
    return /** @type {HTMLElement} */ (document.scrollingElement || document.documentElement);
  }

  /**
   * A drag from [li]'s grab pad: it alone, or — when it is chosen — every chosen row, gathered round it as one block
   * (the rows between them stay where they are); the block follows the pointer over the other upcoming rows and drops
   * where it is let go. @param {HTMLElement} li @param {PointerEvent} e
   */
  function drag(li, e) {
    if (!q) return;
    e.preventDefault();
    const list = q.list, all = rows();
    const block = selecting && picked.has(qidOf(li)) ? all.filter((r) => picked.has(qidOf(r)) && !r.classList.contains("is-now")) : [li];
    const beforeOf = () => { const last = block[block.length - 1]; let n = /** @type {HTMLElement|null} */ (last.nextElementSibling); return n ? qidOf(n) : null; };
    const startOrder = all.map(qidOf).join();
    // gathered round the held row, in the queue's order
    const at = block.indexOf(li);
    for (let i = at - 1; i >= 0; i--) list.insertBefore(block[i], block[i + 1]);
    for (let i = at + 1; i < block.length; i++) list.insertBefore(block[i], block[i - 1].nextSibling);
    for (const b of block) b.classList.add("is-dragging");
    const scroller = scrollerOf(list);
    let y = e.clientY, raf = 0, live = true;
    const place = () => {
      const others = rows().filter((r) => !block.includes(r) && !r.classList.contains("is-now"));
      const next = others.find((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; }) || null;
      const after = block[block.length - 1].nextElementSibling;
      if (next === after) return;   // already there
      for (const b of block) list.insertBefore(b, next);
    };
    const tick = () => {   // near an edge of the scroller: it scrolls, and the block keeps its place under the pointer
      if (!live) return;
      const r = scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
      const step = y < r.top + 56 ? -10 : y > r.bottom - 56 ? 10 : 0;
      if (step) { scroller.scrollTop += step; place(); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const move = (/** @type {PointerEvent} */ ev) => { y = ev.clientY; place(); };
    const up = () => {
      live = false; cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      for (const b of block) b.classList.remove("is-dragging");
      if (rows().map(qidOf).join() === startOrder) return;   // let go where it was
      send("/api/queue/move", { queue_item_ids: block.map(qidOf), before: beforeOf(), count: count() }, "");
    };
    // on the window, not the pad: moving the row in the page releases a pointer captured by it, and the rest of the drag was lost
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }

  /** After each draw (app.js loadQueue): the rows named, ticked and given their pads. */
  w.__queueDrawn = (/** @type {any} */ drawn) => {
    q = drawn;
    selecting = false; picked.clear();
    rows().forEach((li, i) => {
      const it = drawn.items[i] || {};
      li.dataset.qid = String(it.queue_item_id);
      if (i === 0) {   // the playing track: no tick, no pad — their places kept, so its length lines up with the rest (item 196)
        for (const [k, at] of [["q-check", li.firstChild], ["q-grip", null]]) { const b = document.createElement("span"); b.className = k + " q-blank"; b.setAttribute("aria-hidden", "true"); li.insertBefore(b, at); }
        return;
      }
      const c = document.createElement("button"); c.type = "button"; c.className = "q-check"; c.innerHTML = TICK;
      c.setAttribute("aria-label", "Select " + (it.title || "this track")); c.setAttribute("aria-pressed", "false");
      li.insertBefore(c, li.firstChild);
      const g = document.createElement("span"); g.className = "q-grip"; g.textContent = "⠿"; g.setAttribute("role", "button");
      g.setAttribute("aria-label", "Hold and drag to move " + (it.title || "this track"));
      g.addEventListener("pointerdown", (e) => { e.stopPropagation(); drag(li, e); });   // a pad's hold is a drag, never the row's long press
      li.appendChild(g);
      // a long press on the row starts choosing with it, as Mallard's (item 194; its click is swallowed, long-press.js)
      if (w.__addLongPress) w.__addLongPress(li, () => { if (selecting) return; selecting = true; picked.clear(); picked.add(qidOf(li)); paint(); });
    });
    paint();
  };

  // Selecting, a tap or click on a row ticks it; a grab pad never plays (caught before app.js's own handlers).
  document.addEventListener("click", (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (!q || !t || !t.closest || !q.list.contains(t)) return;
    if (t.closest(".q-grip")) { e.stopPropagation(); e.preventDefault(); return; }
    if (!selecting) {
      if (t.closest(".q-check")) { e.stopPropagation(); const li = /** @type {HTMLElement} */ (t.closest("li")); selecting = true; picked.clear(); picked.add(qidOf(li)); paint(); }
      return;
    }
    const li = /** @type {HTMLElement|null} */ (t.closest("li"));
    e.stopPropagation(); e.preventDefault();
    if (!li || li.classList.contains("is-now") || li.classList.contains("q-divider")) return;
    const id = qidOf(li);
    if (picked.has(id)) picked.delete(id); else picked.add(id);
    paint();
  }, true);
})();
