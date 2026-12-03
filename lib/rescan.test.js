"use strict";
// ONE WAY TO RESCAN (bug-list item 160): the rescan's choices send what Lyrion's own Settings → Basic sends — "Clear
// library and rescan everything" is `wipecache` (Lyrion's `rescan full` is only the everyday scan, so it cleared nothing);
// the server (lib/onlinelib.js) and the plugin (Services.pm) agree; the duplicates (the side menu's Rescan library and
// Import now) are gone from the web page and from Mallard's.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { rescanCommand } = require("./onlinelib");

const CASES = [[undefined, ["rescan"]], [null, ["rescan"]], ["", ["rescan"]], ["full", ["wipecache"]], ["playlists", ["rescan", "playlists"]],
  ["onlinelibrary", ["rescan", "onlinelibrary"]], ["wipecache", ["rescan"]], [{ x: 1 }, ["rescan"]]];

test("each choice sends Lyrion's own command: clearing is wipecache", () => {
  for (const [mode, want] of CASES) assert.deepEqual(rescanCommand(mode), want, String(mode));
});

test("the plugin sends the same", () => {
  const calls = CASES.map(([mode]) => ({ module: "Services", fn: "rescanCommand", args: [mode === undefined ? null : mode] }));
  const out = JSON.parse(execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls) }).toString("utf8"));
  assert.deepEqual(out, CASES.map((c) => c[1]));
});

test("Settings → LMS server's rescan: no Import now, in either app", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const html = read("public/index.html");
  assert.ok(!/online-lib-import/.test(html) && !/Import now/.test(html), "Import now is gone from the web page");
  assert.ok(/id="lms-rescan-mode"/.test(html) && /value="full"/.test(html), "the rescan keeps its choices");
  const kt = (f) => read("android/app/src/main/java/com/musicd/mallard/" + f);
  assert.ok(!/Import now/.test(kt("SettingsLms.kt")), "Mallard's LMS server page has no Import now");
  assert.ok(/CLEAR_ASK/.test(kt("SettingsLms.kt")), "Mallard asks before clearing, as the web page does");
});

test("the side menu's Rescan library: under the line, just above Settings, in both apps (item 162)", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const html = read("public/index.html");
  const rows = html.slice(html.indexOf('class="menu-list"')).split("</nav>")[0];
  const order = [...rows.matchAll(/class="menu-sep"|id="menu-item-rescan"|data-target="settings-toggle"/g)].map((m) => m[0]);
  assert.deepEqual(order.slice(-3), ['class="menu-sep"', 'id="menu-item-rescan"', 'data-target="settings-toggle"']);
  assert.ok(/<script src="\/menu-rescan\.js"><\/script>/.test(html), "its script is loaded");
  const drawer = read("android/app/src/main/java/com/musicd/mallard/MenuDrawer.kt");
  const list = drawer.slice(drawer.indexOf("private fun MenuList("));
  const at = (re) => list.search(re);
  const sep = list.lastIndexOf("MenuSep()", at(/menu\.settings/));
  assert.ok(sep > 0 && sep < at(/menu\.rescan/) && at(/menu\.rescan/) < at(/menu\.settings/), "Mallard: the line, Rescan library, Settings");
  assert.ok(!/MenuSep\(\)/.test(list.slice(at(/menu\.rescan/), at(/menu\.settings/))), "no line between Rescan and Settings");
});

test("both apps follow Lyrion's scan, then Mallard's library, and say it in the same words", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const web = read("public/menu-rescan.js");
  const core = read("android/core/src/main/kotlin/com/musicd/mallard/client/MenuRescan.kt");
  for (const name of ["STARTED", "DONE", "FAILED"]) {
    const w = web.match(new RegExp("const " + name + ' = "([^"]+)"'));
    const k = core.match(new RegExp("const val " + name + ' = "([^"]+)"'));
    assert.ok(w && k, name);
    assert.equal(w[1], k[1], name);
  }
  const run = read("android/app/src/main/java/com/musicd/mallard/MenuRescanRun.kt");
  const kpos = ["c.rescan()", "/api/lms/settings-info", "/api/search-status"].map((p) => run.indexOf(p));
  assert.ok(kpos.every((p) => p > 0) && kpos[0] < kpos[1] && kpos[1] < kpos[2], "Mallard: rescan, Lyrion's end, then Mallard's library");
});

test("the web's Rescan library: Lyrion's scan to its end, then Mallard's library, then Done", async () => {
  const vm = require("vm");
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "menu-rescan.js"), "utf8");
  /** @type {string[]} */ const calls = [];
  /** @type {string[]} */ const said = [];
  let click = null;
  let scans = 3, builds = 2;
  const answer = (body) => ({ ok: true, json: async () => body });
  const ctx = {
    document: { getElementById: (id) => (id === "menu-item-rescan" ? { addEventListener: (ev, fn) => { click = fn; } } : null) },
    window: { __showToast: (t) => said.push(t) },
    setTimeout: (fn) => setImmediate(fn),
    Date, Promise, Error,
    fetch: async (url, opts) => {
      calls.push((opts && opts.method === "POST" ? "POST " : "") + url);
      if (url === "/api/lms/rescan") return answer({ ok: true });
      if (url === "/api/lms/settings-info") return answer({ scanning: --scans > 0 });
      if (url === "/api/search-status") return answer({ ready: true, building: --builds > 0 });
      throw new Error("unexpected " + url);
    },
  };
  vm.runInNewContext(src, ctx);
  assert.ok(click, "the row is wired");
  await click();
  assert.deepEqual(calls, ["POST /api/lms/rescan", "/api/lms/settings-info", "/api/lms/settings-info", "/api/lms/settings-info",
    "/api/search-status", "/api/search-status"]);
  assert.equal(said.length, 2);
  assert.match(said[0], /^Lyrion is rescanning/);
  assert.match(said[1], /^Rescan finished/);
});
