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

test("one rescan control: no side-menu Rescan library, no Import now, in either app", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const html = read("public/index.html");
  assert.ok(!/data-action="rescan"/.test(html) && !/menu-rescan/.test(html), "the web side menu's Rescan library is gone");
  assert.ok(!/online-lib-import/.test(html) && !/Import now/.test(html), "Import now is gone from the web page");
  assert.ok(/id="lms-rescan-mode"/.test(html) && /value="full"/.test(html), "the one rescan keeps its choices");
  const kt = (f) => read("android/app/src/main/java/com/musicd/mallard/" + f);
  assert.ok(!/menu\.rescan/.test(kt("MenuDrawer.kt")), "Mallard's side menu has no Rescan library");
  assert.ok(!/Import now/.test(kt("SettingsLms.kt")), "Mallard's LMS server page has no Import now");
  assert.ok(/CLEAR_ASK/.test(kt("SettingsLms.kt")), "Mallard asks before clearing, as the web page does");
});
