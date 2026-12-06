"use strict";
/* The wall display's ways out (bug-list item 249, the owner: "top left corner put a button like those on the shelf to go
 * back to the Shelf. Top right corner add Remote. Same style as the shelfs"): public/display-ways.js run on a stand-in
 * page, and its pills held to shelf.css's own. */
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const pub = (f) => fs.readFileSync(path.join(__dirname, "..", "public", f), "utf8");

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log("ok - " + name); }
  catch (e) { failed++; console.log("not ok - " + name + "\n  " + e.message); }
}

function el(rect) {
  const classes = new Set(), on = {};
  return {
    rect, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), toggle: (c, v) => (v ?? !classes.has(c)) ? classes.add(c) : classes.delete(c) },
    addEventListener: (t, fn) => { (on[t] = on[t] || []).push(fn); }, fire: (t) => (on[t] || []).forEach((fn) => fn({ stopPropagation() {} })),
    getBoundingClientRect() { return this.classList.contains("hidden") ? { left: 0, right: 0, width: 0 } : this.rect; },
  };
}
const R = (left, width) => ({ left, right: left + width, width });

async function page({ shelfOn = true, pinned = null, home = null, bar = R(352, 476), shelf = R(16, 78), remote = R(1071, 93) } = {}) {
  const ids = { "to-shelf": el(shelf), "to-remote": el(remote), controls: el(bar) };
  ids["to-shelf"].classList.add("hidden");
  const body = el(null), went = [], requests = [];
  const sandbox = {
    window: { __wall: { pinned: () => pinned }, addEventListener() {} },
    document: { getElementById: (id) => ids[id], body, querySelector: (s) => (s.includes("mallard-home") && home ? { content: home } : null) },
    location: { replace: (u) => went.push("replace " + u), assign: (u) => went.push("assign " + u) },
    fetch: async (u, o) => { requests.push(((o && o.method) || "GET") + " " + u); return { ok: true, json: async () => ({ enabled: shelfOn }) }; },
    setInterval: () => 0, ResizeObserver: undefined,
  };
  vm.runInNewContext(pub("display-ways.js"), sandbox);
  await new Promise((r) => setImmediate(r));
  return { ids, body, went, requests, low: () => body.classList.contains("controls-low") };
}

(async () => {
  await test("Shelf is offered only while the Shelf is switched on", async () => {
    assert.ok(!(await page({ shelfOn: true })).ids["to-shelf"].classList.contains("hidden"));
    assert.ok((await page({ shelfOn: false })).ids["to-shelf"].classList.contains("hidden"));
  });

  await test("Shelf replaces the wall display (no history grows), taking the zone only when one was given", async () => {
    let p = await page({ pinned: "aa:01" });
    p.ids["to-shelf"].fire("click");
    assert.deepStrictEqual(p.went, ["replace /shelf?zone=aa%3A01"]);
    p = await page();
    p.ids["to-shelf"].fire("click");
    assert.deepStrictEqual(p.went, ["replace /shelf"]);
  });

  await test("Remote loads the remote: / from the server, the plugin's /mallard/ when its page says so", async () => {
    let p = await page();
    p.ids["to-remote"].fire("click");
    assert.deepStrictEqual(p.went, ["assign /"]);
    p = await page({ home: "/mallard/" });
    p.ids["to-remote"].fire("click");
    assert.deepStrictEqual(p.went, ["assign /mallard/"]);
  });

  await test("the bar sits between the pills while it fits, and drops below them where it would run under one", async () => {
    assert.ok(!(await page()).low(), "a tablet: between them");
    assert.ok((await page({ bar: R(12, 369), shelf: R(16, 73), remote: R(290, 87) })).low(), "a phone: below them");
    assert.ok(!(await page({ shelfOn: false, bar: R(12, 300), shelf: R(16, 73), remote: R(330, 50) })).low(), "a hidden Shelf pill is in nobody's way");
  });

  await test("it reads only the Shelf's switch", async () => {
    const p = await page();
    p.ids["to-shelf"].fire("click"); p.ids["to-remote"].fire("click");
    assert.deepStrictEqual(p.requests, ["GET /api/settings/shelf"]);
  });

  await test("the pills are the Shelf's: its sizes, its edge and ink, Shelf at the top left and Remote at the top right", () => {
    const shelf = pub("shelf.css"), css = pub("display.css"), html = pub("display.html");
    const corner = (src) => src.match(/\n\.corner \{([^}]*)\}/)[1];
    const tok = (n) => shelf.match(new RegExp(`--${n}: ([^;]+);`))[1];
    const mine = corner(css), theirs = corner(shelf);
    assert.ok(/height: 2\.6rem/.test(theirs) && /height: calc\(var\(--r\) \* 2\.6\)/.test(mine), "height");
    assert.ok(/font-size: \.85rem/.test(theirs) && /calc\(var\(--r\) \* \.85\)/.test(mine), "type size");
    assert.ok(mine.includes(`border: 1px solid ${tok("pill-edge")}`) && mine.includes(`color: ${tok("pill-text")}`), "edge and ink");
    assert.ok(mine.includes(shelf.match(/font-size: (clamp\([^;]+\));/)[1]), "the Shelf's root size");
    assert.ok(/<button id="to-shelf" class="corner corner-l/.test(html) && /<button id="to-remote" class="corner corner-r/.test(html));
    assert.ok(/\.corner \{[^}]*opacity: 0; pointer-events: none;/.test(css) && /body\.show-ui \.corner \{ opacity: 1; pointer-events: auto; \}/.test(css), "shown with the controls");
    assert.ok(html.indexOf('src="/display.js"') < html.indexOf('src="/display-ways.js"'));
  });

  if (failed) { console.log(`${failed} failed`); process.exit(1); }
})();
