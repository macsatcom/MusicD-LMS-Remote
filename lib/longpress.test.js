"use strict";
// THE long press on every device (item 194, public/long-press.js): a finger, a pen or the mouse's LEFT button held half
// a second, a wobble under 10 px still holding (a trackpad), the click that ends it swallowed before any handler, and the
// release heard even when what it opened lies under the finger.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/** A stand-in page: one element, the window, a clock moved by hand. */
function page() {
  let now = 0, timers = [];
  const listeners = (o) => { o.l = []; o.addEventListener = (t, f, opt) => o.l.push({ t, f, capture: !!(opt && (opt === true || opt.capture)), once: !!(opt && opt.once) }); return o; };
  const win = listeners({});
  const el = listeners({ classList: { added: [], add(c) { this.added.push(c); } } });
  const fire = (o, t, e, capture) => { for (const h of o.l.slice()) if (h.t === t && (capture == null || h.capture === capture)) { if (h.once) o.l.splice(o.l.indexOf(h), 1); h.f(e); } };
  const ctx = {
    window: win, navigator: {}, Math,
    Date: { now: () => now },
    setTimeout: (f, ms) => { const t = { f, at: now + ms }; timers.push(t); return t; },
    clearTimeout: (t) => { timers = timers.filter((x) => x !== t); },
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "long-press.js"), "utf8"), ctx);
  let fired = 0;
  win.__addLongPress(el, () => { fired++; });
  const ev = (o) => Object.assign({ pointerId: 1, pointerType: "mouse", button: 0, clientX: 100, clientY: 100, isTrusted: true, stopped: false, prevented: false,
    stopImmediatePropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; } }, o);
  return {
    el, fired: () => fired,
    wait(ms) { now += ms; for (const t of timers.filter((x) => x.at <= now)) { timers = timers.filter((x) => x !== t); t.f(); } },
    down: (o) => fire(el, "pointerdown", ev(o)),
    move: (o) => fire(el, "pointermove", ev(o)),
    up: (o, onWindowOnly) => { const e = ev(o); fire(win, "pointerup", e, true); if (!onWindowOnly) fire(el, "pointerup", e); },
    cancel: (o) => { const e = ev(o); fire(win, "pointercancel", e, true); fire(el, "pointercancel", e); },
    /** a click as the page's handlers would get it: false when swallowed first */
    click(o) { const e = ev(o || {}); fire(win, "click", e, true); return !e.stopped; },
    menu() { const e = ev({}); fire(el, "contextmenu", e); return e.prevented; },
  };
}

test("held with the mouse: it runs once, and the click on release never reaches the page", () => {
  const p = page();
  p.down(); p.wait(499); assert.equal(p.fired(), 0, "not before half a second");
  p.wait(1); assert.equal(p.fired(), 1);
  p.up(); assert.equal(p.click(), false, "the release's click is swallowed (an album tile's click undid its selection)");
  assert.equal(p.click(), true, "the next click is a click");
  p.down(); p.wait(500);
  assert.equal(p.click({ isTrusted: false }), true, "while held, a click a script sends (the share card's download) is never swallowed");
  p.up(); assert.equal(p.click(), false);
  assert.ok(p.el.classList.added.includes("is-long-press"));
  assert.equal(p.menu(), true, "no browser menu over it");
});

test("a short press is a click; a wobble is still holding; a scroll or a drag is not", () => {
  let p = page();
  p.down(); p.wait(300); p.up(); p.wait(400);
  assert.equal(p.fired(), 0); assert.equal(p.click(), true, "a plain click passes");
  p = page();
  p.down(); p.move({ clientX: 106, clientY: 105 }); p.wait(500);
  assert.equal(p.fired(), 1, "a trackpad's wobble under 10 px still holds");
  p = page();
  p.down(); p.move({ clientX: 100, clientY: 115 }); p.wait(600);
  assert.equal(p.fired(), 0, "moved past 10 px: a scroll or a drag");
  p = page();
  p.down({ pointerType: "touch" }); p.wait(200); p.cancel({ pointerType: "touch" }); p.wait(600);
  assert.equal(p.fired(), 0, "a touch the browser took for a scroll");
});

test("only the left button; touch and pen alike", () => {
  let p = page();
  p.down({ button: 2 }); p.wait(600);
  assert.equal(p.fired(), 0, "a right button held is no long press");
  for (const pointerType of ["touch", "pen"]) {
    p = page();
    p.down({ pointerType, button: 0 }); p.wait(500);
    assert.equal(p.fired(), 1, pointerType);
  }
});

test("what it opened takes the release: heard on the window, so the next real tap there is not swallowed", () => {
  const p = page();
  p.down({ pointerType: "touch" }); p.wait(500);
  p.up({ pointerType: "touch" }, true);   // the release lands on the sheet it opened, not on the tile
  p.wait(700);                              // a touch sends no click after a long press
  assert.equal(p.click(), true, "a tap on the sheet a moment later is a tap");
});
