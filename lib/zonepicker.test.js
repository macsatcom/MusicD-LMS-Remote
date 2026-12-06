"use strict";

/* The Shelf's zone picker and volume panel ARE the remote's (bug-list item 245, the owner: "the shelfs zone selector
 * and volume bar … to match that of the mini transport bar"). One stylesheet (public/zone-picker.css) and one script
 * (public/zone-views.js: Group zones, Device power and the All zones row) serve both pages, so the two can't drift:
 * this holds the pages to the same markup and the rules to one copy.
 */
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const pub = (f) => fs.readFileSync(path.join(__dirname, "..", "public", f), "utf8");
const index = pub("index.html"), shelf = pub("shelf.html");

let failed = 0;
function test(name, fn) {
  try { fn(); console.log("ok - " + name); }
  catch (e) { failed++; console.log("not ok - " + name + "\n  " + e.message); }
}

/** The element with [id] and everything inside it, from a page's markup. */
function element(html, id) {
  const start = html.search(new RegExp(`<div [^>]*id="${id}"`));
  assert.ok(start >= 0, `#${id} not found`);
  let depth = 0;
  const re = /<\/?div\b[^>]*>/g;
  re.lastIndex = start;
  for (let m; (m = re.exec(html));) {
    depth += m[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index + m[0].length);
  }
  throw new Error(`#${id} never closes`);
}
const squash = (s) => s.replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " ").replace(/> </g, "><").trim();
/** The classes in [html], in order: the shape of the markup, whatever its ids. */
const classes = (html) => [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1].split(/\s+/).filter((c) => !/^(hidden|zone-picker|zones|vol|mt-zone-popover|mt-vol-popover)$/.test(c)).join(" "));

test("both pages load the shared picker stylesheet and its views", () => {
  for (const [name, html] of [["index.html", index], ["shelf.html", shelf]]) {
    assert.ok(html.includes('href="/zone-picker.css"'), `${name} does not load zone-picker.css`);
    assert.ok(html.includes('href="/zone-views.css"'), `${name} does not load zone-views.css`);
    assert.ok(html.includes('src="/zone-views.js"'), `${name} does not load zone-views.js`);
  }
  // straight after style.css on the remote, so its cascade is the one the rules had inside style.css
  assert.ok(/href="\/style\.css">\s*<link rel="stylesheet" href="\/zone-picker\.css">/.test(index), "zone-picker.css must follow style.css");
});

test("the Shelf's zone picker is the mini player's, row for row", () => {
  const remote = element(index, "mt-zone-popover"), own = element(shelf, "zones");
  const allRow = (h) => squash(h.slice(h.indexOf('<div class="zone-all-row">'), h.indexOf('<div class="np-popover-title">Play on</div>')));
  assert.strictEqual(allRow(own), allRow(remote), "the All zones row differs");
  assert.deepStrictEqual(classes(own), classes(remote));
});

test("the Shelf's volume sheet is the mini player's panel", () => {
  const remote = element(index, "mt-vol-popover"), own = element(shelf, "vol");
  assert.deepStrictEqual(classes(own), classes(remote));
  for (const label of ["Volume level", "Volume down", "Volume up"]) assert.ok(own.includes(`aria-label="${label}"`), label);
});

test("the rules live once, in zone-picker.css", () => {
  const shared = pub("zone-picker.css");
  for (const sel of [".vol-panel", ".vol-range", ".vol-round", ".np-device-item", ".np-popover-title", ".zone-all-btn", ".zone-all-row"]) {
    const at = new RegExp(`^\\${sel}(?![-\\w])`, "m");   // a rule of its own (".np-vol-popover .vol-panel" is the remote's)
    assert.ok(at.test(shared), `${sel} missing from zone-picker.css`);
    assert.ok(!at.test(pub("style.css")), `${sel} is styled in style.css again`);
    assert.ok(!at.test(pub("shelf-bar.css")), `${sel} has a Shelf copy in shelf-bar.css`);
  }
});

test("All zones is answered once, by zone-views.js", () => {
  assert.ok(/closest\?\.\("\[data-all\]"\)/.test(pub("zone-views.js")), "zone-views.js does not answer [data-all]");
  assert.ok(!pub("app.js").includes('"[data-all]"'), "app.js answers [data-all] again");
  assert.ok(/__zoneViews\.attach\(zonesEl/.test(pub("shelf-player.js")), "the Shelf's picker has no Group zones / Device power");
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
