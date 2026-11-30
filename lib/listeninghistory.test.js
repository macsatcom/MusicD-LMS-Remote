"use strict";
// Listening History (SimonArnold002) as the app's own screens (lib/listeninghistory.js), on rows shaped as the plugin's
// Browse.pm makes them and XMLBrowser sends them (line1 + "\n" + line2).
const test = require("node:test");
const assert = require("node:assert/strict");
const LH = require("./listeninghistory");
const { mppHooks } = require("./mpphooks");

const RECS = [
  { offset: 1, title: "Mezzanine", subtitle: "Massive Attack", extid: null },
  { offset: 2, title: "Promises", subtitle: "Floating Points", extid: "wimp:album:123" },
  { offset: 3, title: "Greatest Hits", subtitle: "Queen", extid: "qobuz:album:9" },
];
const deps = { records: () => RECS, findRecordByName: (t, a) => RECS.find((r) => r.title === t && r.subtitle === a) || null };
const find = LH.albumFinder(deps);
const ICON = "plugins/ListeningHistory/html/images/ListeningHistoryIcon_svg.png";

test("an album played opens the library's album page: by its names", () => {
  assert.equal(find("listeninghistory", { type: "playlist", text: "Mezzanine\nMassive Attack" }).offset, 1);
});

test("…by its extid, TIDAL's under either spelling the online library uses", () => {
  assert.equal(find("listeninghistory", { type: "playlist", text: "Promises (Deluxe)\nFloating Points", extid: "tidal:album:123" }).offset, 2, "THE one: tidal: vs wimp:");
  assert.equal(find("listeninghistory", { type: "link", text: "Greatest Hits (2011)\nQueen", extid: "qobuz:album:9" }).offset, 3, "a release (a link) too");
});

test("nothing for a folder, a bare extid that names no album, another plugin, or an album the library hasn't", () => {
  assert.equal(find("listeninghistory", { type: "link", text: "Albums (12)" }), null);
  assert.equal(find("listeninghistory", { type: "playlist", text: "Unknown\nNobody", extid: "qobuz:" }), null);
  assert.equal(find("listenlater", { type: "playlist", text: "Mezzanine\nMassive Attack" }), null);
  assert.equal(find("listeninghistory", { type: "audio", text: "Angel from Mezzanine\nMassive Attack" }), null, "a track is no album");
});

const act = (params) => ({ cmd: ["listeninghistory", "items"], params });
test("the top menu is the engine's own; a list is asked as the client asks", () => {
  assert.equal(LH.lists("listeninghistory", act({ menu: "listeninghistory" }), 0, 50), null);
  assert.equal(LH.lists("pitchforkreviews", act({ item_id: "4" }), 0, 50), null);
  const h = LH.lists("listeninghistory", act({ item_id: "0" }), 100, 50);
  assert.equal(h.start, 100); assert.equal(h.count, 50);
});

test("what was played stays a list; releases are the album grid, their own titles, no plugin icon for a missing cover", () => {
  const h = LH.lists("listeninghistory", act({ item_id: "4.0" }), 0, 50);
  const entries = h.after({ item_loop: [{ type: "link", text: "Sorted by date (tap to change)", image: "plugins/ListeningHistory/html/images/sort_MTL_icon_sort.png" },
    { type: "playlist", text: "Mezzanine\nMassive Attack", image: "/music/12/cover" }, { type: "playlist", text: "Promises\nFloating Points", image: ICON }] });
  assert.equal(entries.mpp_layout, "list");
  assert.deepEqual(entries.item_loop.map((x) => x.image || null), ["plugins/ListeningHistory/html/images/sort_MTL_icon_sort.png", "/music/12/cover", null],
    "an album with no cover shows the app's blank, not the plugin's icon; the sort row keeps its own");
  const rel = h.after({ item_loop: [{ type: "link", text: "Mezzanine\nMassive Attack", image: "/music/12/cover" }, { type: "link", text: "Untitled\nSomeone", image: ICON }] });
  assert.equal(rel.mpp_layout, "albums");
  assert.deepEqual(rel.item_loop.map((x) => [x.mpp_title, x.mpp_subtitle, x.image || null]), [["Mezzanine", "Massive Attack", "/music/12/cover"], ["Untitled", "Someone", null]]);
  const folders = h.after({ item_loop: [{ type: "link", text: "Albums (12)" }, { type: "link", text: "EPs (3)" }] });
  assert.equal(folders.mpp_layout, undefined, "a list of folders: as the engine draws it");
});

test("the MPP's hooks: each plugin's finder, then any service's", () => {
  const hooks = mppHooks(deps);
  assert.equal(hooks.albumFor("listeninghistory", { type: "playlist", text: "Mezzanine\nMassive Attack" }).offset, 1);
  assert.equal(hooks.albumFor("qobuz", { type: "playlist", text: "Mezzanine\nMassive Attack (1998)" }).offset, 1, "the service finder still answers");
  assert.ok(hooks.reshape("listeninghistory", act({ item_id: "0" }), 0, 50));
  assert.equal(hooks.reshape("listenlater", act({ menu: "x" }), 0, 50) && typeof hooks.reshape("listenlater", act({ menu: "x" }), 0, 50).after, "function", "Listen Later's folders still");
});
