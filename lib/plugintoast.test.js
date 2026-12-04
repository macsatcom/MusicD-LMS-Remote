"use strict";
// Home's plugin-update toast (owner, item 12): public/plugin-toast.js says the SAME words as Mallard's core
// HomeToasts.kt — this table is HomeToastsTest's; change one, change both.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "plugin-toast.js"), "utf8"), { window: win, localStorage: undefined });
const { words, shows } = win.__pluginToastWords;

test("the toast's words, as Mallard's", () => {
  assert.equal(words({ updates: [{ name: "MallardHelper", title: "Mallard", version: "1.4.74" }], restart: false }).line, "Mallard 1.4.74 is available. Install downloads it and restarts Lyrion.");
  assert.equal(words({ updates: [{ title: "Mallard", version: "1.4.74" }, { title: "TIDAL", version: "1.2.0" }] }).line, "Mallard 1.4.74 and TIDAL 1.2.0 are available. Install downloads them and restarts Lyrion.");
  assert.equal(words({ updates: [{ title: "A", version: "1" }, { title: "B", version: "2" }, { title: "C", version: "" }], restart: true }).line, "A 1, B 2 and C are available. Install downloads them and restarts Lyrion.");
  const waiting = words({ updates: [], restart: true });   // made in the page's own context: compared field by field
  assert.equal(waiting.head, "Lyrion needs a restart");
  assert.equal(waiting.line, "Plugin changes are downloaded: restart Lyrion to use them.");
  assert.equal(words({ updates: [{ title: "A", version: "1" }] }).head, "Plugin updates available");
  // never "ready" or "downloaded" for what Lyrion only offers: its automatic updates may be off (item 181)
  assert.equal(words({ updates: [{ title: "A", version: "1" }] }).button, "Install");
  assert.equal(waiting.button, "Restart LMS");
  for (const u of [[{ title: "A", version: "1" }], [{ title: "A" }, { title: "B" }]]) assert.doesNotMatch(words({ updates: u, restart: true }).line, /ready|downloaded/);
});

test("nothing to say, nothing shown", () => {
  assert.equal(shows({ updates: [], restart: false }), false);
  assert.equal(shows(null), false);
  assert.equal(shows({ updates: [], restart: true }), true);
});
