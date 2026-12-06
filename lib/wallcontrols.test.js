"use strict";
/* The wall display's zone chooser (bug-list item 247, the owner: "This only changes which zone the display is for. It
 * does nothing more"): public/display-controls.js run on a stand-in page. A choice pins the display (display.js's
 * window.__wall.pin) and writes ?zone= into the address; Follow the music lets it follow the playing zone again; the
 * only request it ever makes is GET /api/zones. */
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const pub = (f) => fs.readFileSync(path.join(__dirname, "..", "public", f), "utf8");

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log("ok - " + name); }
  catch (e) { failed++; console.log("not ok - " + name + "\n  " + e.message); }
}

/** A stand-in element: what display-controls.js touches. */
function el(id) {
  const classes = new Set(), on = {}, attrs = {};
  const e = {
    id, children: [], textContent: "", type: "", parent: null,
    get className() { return [...classes].join(" "); },
    set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), toggle: (c, v) => (v ?? !classes.has(c)) ? classes.add(c) : classes.delete(c) },
    setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: (k) => attrs[k],
    addEventListener: (t, fn) => { (on[t] = on[t] || []).push(fn); },
    fire: (t, ev = {}) => (on[t] || []).forEach((fn) => fn({ stopPropagation() {}, target: e, ...ev })),
    appendChild: (c) => { c.parent = e; e.children.push(c); return c; },
    contains: (n) => { for (let x = n; x; x = x.parent) if (x === e) return true; return false; },
  };
  Object.defineProperty(e, "textContent", { get() { return e._t || ""; }, set(v) { e._t = v; if (v === "") e.children.length = 0; } });
  return e;
}

function page({ zones, pinned = null, shown = null, url = "http://wall/display" }) {
  const ids = {};
  for (const id of ["ctl-modes", "ctl-zone", "ctl-zone-name", "zone-pop", "zone-list"]) ids[id] = el(id);
  ids["zone-pop"].classList.add("hidden");
  const docOn = {}, requests = [], pins = [];
  const loc = new URL(url);
  const wall = { kinds: () => new Set(["art", "bio"]), mode: () => "auto", setMode() {}, zone: () => shown, pinned: () => pinned,
    pin(id) { pins.push(id); pinned = id; shown = id; } };
  const win = { __wall: wall };
  const sandbox = {
    window: win, location: { get href() { return loc.href; } }, URL,
    history: { state: null, replaceState: (s, t, u) => { const n = new URL(u, loc.href); loc.href = n.href; } },
    document: {
      getElementById: (id) => ids[id], createElement: () => el(""),
      body: el("body"), addEventListener: (t, fn) => { (docOn[t] = docOn[t] || []).push(fn); },
    },
    fetch: async (u, o) => { requests.push(((o && o.method) || "GET") + " " + u); return { ok: true, json: async () => ({ zones }) }; },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0,
  };
  vm.runInNewContext(pub("display-controls.js"), sandbox);
  const rows = () => ids["zone-list"].children.filter((c) => c.className.includes("np-device-item")).map((c) => c.textContent + (c.classList.contains("is-current") ? "*" : ""));
  const row = (label) => ids["zone-list"].children.find((c) => c.textContent === label);
  const tick = () => new Promise((r) => setImmediate(r));
  return { ids, win, wall, requests, pins, rows, row, tick, url: () => loc.search, pinned: () => pinned };
}

const ZONES = [{ zone_id: "aa:01", display_name: "Kitchen" }, { zone_id: "aa:02", display_name: "Den" }];

(async () => {
  await test("the mode chips: Auto and the screens this album has, the chosen one marked", async () => {
    const p = page({ zones: ZONES });
    assert.deepStrictEqual(p.ids["ctl-modes"].children.map((c) => c.textContent + (c.className.includes("active") ? "*" : "")), ["Auto*", "Art", "Bio"]);
    assert.ok(p.win.WallControls && typeof p.win.WallControls.redraw === "function", "display.js redraws them through WallControls");
  });

  await test("the button says the zone on screen", async () => {
    const p = page({ zones: ZONES, shown: "aa:02" });
    await p.tick();
    assert.strictEqual(p.ids["ctl-zone-name"].textContent, "Den");
  });

  await test("the list: Follow the music, then every zone; following, Follow the music is the one marked", async () => {
    const p = page({ zones: ZONES, shown: "aa:01" });
    await p.tick();
    p.ids["ctl-zone"].fire("click");
    await p.tick();
    assert.ok(!p.ids["zone-pop"].classList.contains("hidden"), "the list opens");
    assert.deepStrictEqual(p.rows(), ["Follow the music*", "Kitchen", "Den"]);
  });

  await test("a zone chosen: the display is pinned to it and the address says so; the list closes", async () => {
    const p = page({ zones: ZONES, shown: "aa:01" });
    await p.tick();
    p.ids["ctl-zone"].fire("click"); await p.tick();
    p.row("Den").fire("click");
    assert.deepStrictEqual(p.pins, ["aa:02"]);
    assert.strictEqual(p.url(), "?zone=aa%3A02");
    assert.ok(p.ids["zone-pop"].classList.contains("hidden"));
    p.ids["ctl-zone"].fire("click"); await p.tick();
    assert.deepStrictEqual(p.rows(), ["Follow the music", "Kitchen", "Den*"]);
  });

  await test("Follow the music: the pin and ?zone= go, the rest of the address stays", async () => {
    const p = page({ zones: ZONES, pinned: "aa:02", shown: "aa:02", url: "http://wall/display?zone=aa%3A02&x=1" });
    await p.tick();
    p.ids["ctl-zone"].fire("click"); await p.tick();
    p.row("Follow the music").fire("click");
    assert.deepStrictEqual(p.pins, [null]);
    assert.strictEqual(p.url(), "?x=1");
  });

  await test("it does nothing more: the only request is GET /api/zones", async () => {
    const p = page({ zones: ZONES, shown: "aa:01" });
    await p.tick();
    p.ids["ctl-zone"].fire("click"); await p.tick();
    p.row("Den").fire("click"); await p.tick();
    p.ids["ctl-zone"].fire("click"); await p.tick();
    p.row("Follow the music").fire("click"); await p.tick();
    assert.ok(p.requests.length > 0 && p.requests.every((r) => r === "GET /api/zones"), JSON.stringify(p.requests));
  });

  await test("display.js: a choice is a pin, and an answer for the zone before it is dropped", async () => {
    const js = pub("display.js");
    assert.ok(/pin\(id\) \{ pinned = id \|\| null; zoneId = pinned; zoneGen\+\+;/.test(js), "pin() moves the zone and its generation");
    assert.ok(/const j = await jget\("\/api\/zone-state\?zone=" \+ encodeURIComponent\(zoneId\)\);\s*if \(gen !== zoneGen\) return;/.test(js), "a zone-state answer after a choice is dropped");
    const html = pub("display.html");
    assert.ok(html.indexOf('src="/display.js"') < html.indexOf('src="/display-controls.js"'), "display-controls.js follows display.js");
    assert.ok(html.includes('href="/zone-picker.css"'), "the rows are the mini player's (zone-picker.css)");
  });

  if (failed) { console.log(`${failed} failed`); process.exit(1); }
})();
