"use strict";
// Listen Later (lib/listenlater.js): an album page's "Add to Listen Later / Wish List", sent as the plugin's own
// `listenlater add` (SimonArnold002's Plugin.pm _addCommand: source:library albumid:<LMS album id>, list:later|wishlist).
const { mountListenLater, addWords, albumFinder, rowNames } = require("./listenlater");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok("a library album by its LMS album id, with the names LMS scanned", same(addWords({ id: 812, title: "Edited", origTitle: "Both Sides of the Sky", artist: "Jimi Hendrix", year: 2018 }, "later"),
  ["listenlater", "add", "source:library", "albumid:812", "artist:Jimi Hendrix", "album:Both Sides of the Sky", "year:2018", "list:later"]));
ok("a merged set by its first part", addWords({ id: 9, partIds: [40, 41], title: "Set", artist: "A" }, "wishlist").includes("albumid:40"));
ok("no LMS album id: nothing to send", addWords({ title: "Catalogue only", artist: "X" }, "later") === null && addWords({ id: "qobuz:1" }, "later") === null);

// A saved row opens the app's own album page: which library album it is.
ok("a row's names, the year off and on", JSON.stringify(rowNames("Agnes Obel \u2013 Aventine (Deluxe Version) (2013)")) === JSON.stringify({ artist: "Agnes Obel", titles: ["Aventine (Deluxe Version)", "Aventine (Deluxe Version) (2013)"] })
  && rowNames("No dash here") === null);
{
  const recs = [{ offset: 4, title: "Aventine (Deluxe Version)", artist: "Agnes Obel" }, { offset: 9, title: "In Rainbows", artist: "Radiohead", extid: "qobuz:album:0060253" },
    { offset: 11, title: "Live (1971)", artist: "X" }];
  const byName = (t, a) => recs.find((r) => r.title === t && r.artist === a) || null;
  const find = albumFinder({ records: () => recs, findRecordByName: byName });
  ok("a library album by its names", find("listenlater", { type: "playlist", text: "Agnes Obel \u2013 Aventine (Deluxe Version) (2013)" }).offset === 4);
  ok("a title ending in a year of its own", find("listenlater", { type: "playlist", text: "X \u2013 Live (1971)" }).offset === 11);
  ok("a streaming release by its extid", find("listenlater", { type: "playlist", extid: "qobuz:album:0060253", text: "Radiohead \u2013 In Rainbows (2007)" }).offset === 9);
  ok("not in the library, another plugin's row, or a track: none", find("listenlater", { type: "playlist", text: "Nobody \u2013 Nothing (2000)" }) === null
    && find("qobuz", { type: "playlist", text: "Agnes Obel \u2013 Aventine (Deluxe Version) (2013)" }) === null && find("listenlater", { type: "audio", text: "Agnes Obel \u2013 Aventine (Deluxe Version)" }) === null);
}

(async () => {
  const routes = {};
  const app = { get: (p, f) => { routes["GET " + p] = f; }, post: (p, f) => { routes["POST " + p] = f; } };
  const sent = [];
  let has = 1, refuse = false;
  const lms = { request: async (pid, words) => { sent.push([pid, words]); if (words[0] === "can") return { _can: has }; return { count: refuse ? 0 : 1 }; } };
  const recs = new Map([[3, { id: 812, title: "Both Sides of the Sky", artist: "Jimi Hendrix", year: 2018 }]]);
  mountListenLater(app, { lms: () => lms, notConnected: (res) => res.status(503).json({}), record: (o) => recs.get(o), log: { debug() {}, info() {}, warn() {} } });
  const call = async (route, body) => { let code = 200, out = null; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } }; await routes[route]({ body, query: {} }, res); return { code, out }; };

  ok("it says whether LMS has the plugin (LMS's own `can`)", (await call("GET /api/listenlater")).out.installed === true && same(sent[0], ["", ["can", "listenlater", "add", "?"]]));
  const added = await call("POST /api/listenlater/add", { offset: 3, list: "wishlist" });
  ok("an add is the plugin's verb, with no player, to the list chosen (" + added.out.said + ")", added.code === 200 && added.out.said === "Added to Wish List"
    && sent.some(([pid, w]) => pid === "" && w.join(" ") === "listenlater add source:library albumid:812 artist:Jimi Hendrix album:Both Sides of the Sky year:2018 list:wishlist"));
  ok("an unknown list is Listen Later", (await call("POST /api/listenlater/add", { offset: 3, list: "bogus" })).out.list === "later");
  refuse = true;
  ok("the plugin refusing it (count 0) is said, not reported as saved", (await call("POST /api/listenlater/add", { offset: 3 })).code === 409);
  ok("an album no longer in the library: 404", (await call("POST /api/listenlater/add", { offset: 99 })).code === 404);
  ok("no offset: 400", (await call("POST /api/listenlater/add", {})).code === 400);

  console.log(`\n${pass}/${pass + fail} Listen Later tests passed.`);
  process.exit(fail ? 1 : 0);
})();
