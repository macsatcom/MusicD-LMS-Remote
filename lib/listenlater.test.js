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
{
  // item 110: an album saved without a picture wore the plugin's own icon, which the apps leave out: a blank tile
  const { albumWords, artworkOf } = require("./listenlater");
  const u = "url-" + Buffer.from("https://resources.tidal.com/images/a/b/640x640.jpg").toString("base64url");
  ok("the picture the plugin keeps: an absolute picture, a Lyrion cover, a proxied picture", artworkOf({ image_key: u }) === "https://resources.tidal.com/images/a/b/640x640.jpg"
    && artworkOf({ image_key: "1a2b3c4d" }) === "music/1a2b3c4d/cover" && artworkOf({ image_path: "/imageproxy/https%3A%2F%2Fx%2Fy.jpg/image.jpg" }) === "imageproxy/https%3A%2F%2Fx%2Fy.jpg/image.jpg");
  ok("…never a plugin's own icon, our own artwork, or a line break", artworkOf({ image_path: "/plugins/ListenLater/html/images/icon.png" }) === null
    && artworkOf({ image_key: "art-abc" }) === null && artworkOf({ image_key: "url-" + Buffer.from("https://x/a\nb").toString("base64url") }) === null && artworkOf(null) === null);
  const w = albumWords({ artist: "Orgy", album: "Candyass [E]", url: "tidal://album:77", image_key: u }, "later", null) || [];
  ok("an app's album goes with its picture and without its service's marks (" + w.join(" | ") + ")",
    w.includes("artwork:https://resources.tidal.com/images/a/b/640x640.jpg") && w.includes("album:Candyass") && w.indexOf("artwork:https://resources.tidal.com/images/a/b/640x640.jpg") < w.indexOf("list:later"));
  const lib = albumWords({ artist: "A", album: "B (Hi-Res)", image_key: u }, "later", { id: 5, title: "B", artist: "A", image_key: "0a0b0c0d" }) || [];
  ok("…a library album with the library's cover", lib.includes("artwork:music/0a0b0c0d/cover") && lib.includes("source:library"));
}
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

// Owner, 1 Dec: Listen Later's "DJ Plead – Please" was shown as Pet Shop Boys' Please, the library's only "Please" —
// a row that names its artist is that artist's album or none (lib/browse.js findAlbumByName), through the real index.
{
  const search = require("./search"), browse = require("./browse");
  const ix = search.makeIndex();
  search.loadRecords(ix, [{ id: "1", offset: 0, title: "Please", subtitle: "Pet Shop Boys" }, { id: "2", offset: 1, title: "Orphan", subtitle: "Lone" },
    { id: "3", offset: 2, title: "Funhouse", subtitle: "P!nk" }]);
  const find = albumFinder({ records: () => ix.records, findRecordByName: (t, a) => browse.findAlbumByName(ix, t, a) });
  ok("another artist's album of the same name is not it", find("listenlater", { type: "playlist", text: "DJ Plead \u2013 Please (2022)" }) === null);
  ok("the album's own artist finds it", (find("listenlater", { type: "playlist", text: "Pet Shop Boys \u2013 Please (1986)" }) || {}).offset === 0);
  ok("an artist spelled another way (P!nk, Pink) is the same artist", (find("listenlater", { type: "playlist", text: "Pink \u2013 Funhouse (2008)" }) || {}).offset === 2);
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
  {   // item 57: a `can` Lyrion didn't answer is not "no"
    const r2 = {}; let down = false, asked = 0;
    mountListenLater({ get: (p, f) => { r2["GET " + p] = f; }, post() {} }, { lms: () => ({ request: async () => { asked++; if (down) throw new Error("socket hang up"); return { _can: 1 }; } }),
      notConnected: () => {}, record: () => null, log: { debug() {}, info() {}, warn() {} } });
    const ask = async () => { let out = null; await r2["GET /api/listenlater"]({ query: {} }, { json(j) { out = j; } }); return out.installed; };
    down = true; const first = await ask(); down = false;
    ok("an unanswered `can` isn't kept as no: asked again at once", first === false && (await ask()) === true && asked === 2);
  }
  const added = await call("POST /api/listenlater/add", { offset: 3, list: "wishlist" });
  ok("an add is the plugin's verb, with no player, to the list chosen (" + added.out.said + ")", added.code === 200 && added.out.said === "Added to Wish List"
    && sent.some(([pid, w]) => pid === "" && w.join(" ") === "listenlater add source:library albumid:812 artist:Jimi Hendrix album:Both Sides of the Sky year:2018 list:wishlist"));
  ok("an unknown list is Listen Later", (await call("POST /api/listenlater/add", { offset: 3, list: "bogus" })).out.list === "later");
  refuse = true;
  ok("the plugin refusing it (count 0) is said, not reported as saved", (await call("POST /api/listenlater/add", { offset: 3 })).code === 409);
  ok("an album no longer in the library: 404", (await call("POST /api/listenlater/add", { offset: 99 })).code === 404);
  ok("no offset: 400", (await call("POST /api/listenlater/add", {})).code === 400);

  // Home's rows: a list's albums the library holds, read from the plugin's top menu (its own shape, Browse.pm topLevel).
  {
    const r2 = {};
    const app2 = { get: (p, f) => { r2["GET " + p] = f; }, post: (p, f) => { r2["POST " + p] = f; } };
    const sent2 = [];
    const lms2 = { request: async (pid, words) => { sent2.push([pid, words.join(" ")]); if (words[0] === "can") return { _can: 1 }; return { item_loop: [
      { text: "Plugin Settings", type: "link", weblink: "/plugins/ListenLater/settings.html" },
      { text: "Listen Later (2)", type: "text" },
      { text: "Jimi Hendrix \u2013 Both Sides of the Sky (2018)", type: "playlist", params: { item_id: "1.1" } },
      { text: "Somebody \u2013 Only On Qobuz (2024)", type: "playlist", params: { item_id: "1.2" }, extid: "qobuz:album:999" },
      { text: "Wish List (1)", type: "text" },
      { text: "Jimi Hendrix \u2013 Both Sides of the Sky (2018)", type: "playlist", params: { item_id: "2.1" } },
      { text: "Played (0)", type: "text" }] }; } };
    const lib = [{ offset: 5, title: "Both Sides of the Sky", artist: "Jimi Hendrix", subtitle: "Jimi Hendrix", image_key: "ab" }];
    mountListenLater(app2, { lms: () => lms2, notConnected: (res) => res.status(503).json({}), record: () => null, log: { debug() {}, info() {}, warn() {} },
      player: () => "aa:bb", records: () => lib, findRecordByName: (t, a) => lib.find((x) => x.title === t && x.artist === a) || null, albumOut: (rec) => ({ offset: rec.offset, title: rec.title }) });
    const get = async (list) => { let out = null; const res = { status() { return res; }, json(j) { out = j; return res; } }; await r2["GET /api/listenlater/albums"]({ query: { list } }, res); return out; };
    const later = await get("later");
    ok("Listen Later's row: the library's albums on it, the others counted (" + JSON.stringify(later) + ")", later.albums.length === 1 && later.albums[0].offset === 5 && later.others === 1);
    const wish = await get("wishlist");
    ok("Wish List's row: its own section", wish.albums.length === 1 && wish.others === 0 && wish.list === "wishlist");
    ok("no apps engine: no page for the title, the row as it was", later.page === null);
    // item 43: the row's title opens its list's page in Apps, the album grid — the engine's folder row, known by its icon
    const engine = { list: async () => ({ apps: [{ tag: "listenlaterX", go: "x" }, { tag: "listenlater", go: "top" }] }),
      browse: async (go) => (go === "top" ? { rows: [{ title: "Settings", symbol: "settings", go: "s" }, { title: "Listen Later (2)", symbol: "later", go: "fl" }, { title: "Wish List (1)", symbol: "wishlist", go: "fw" }] } : { rows: [] }) };
    const { folderPage } = require("./listenlater");
    const fp = await folderPage(engine, "aa:bb", "wishlist");
    ok("a list's page: its folder in Apps, its count off its name (" + JSON.stringify(fp) + ")", fp && fp.go === "fw" && fp.title === "Wish List");
    ok("…none without the plugin among the apps", (await folderPage({ list: async () => ({ apps: [] }), browse: async () => ({ rows: [] }) }, "aa:bb", "later")) === null);
    ok("the plugin's menu asked with a player, once for both rows", sent2.filter(([, w]) => w.startsWith("listenlater items")).length === 1 && sent2.some(([pid, w]) => pid === "aa:bb" && w === "listenlater items 0 500 menu:1"));
    // owner, 2 Dec: a saved album the library hasn't is shown too, as the plugin's own folder row: its artwork, its token
    const folderAsked = [];
    const engine2 = { list: engine.list, browse: async (go, pid, start, count) => { folderAsked.push(go + "@" + count);
      if (go === "top") return engine.browse(go);
      return { rows: [{ title: "Both Sides of the Sky", subtitle: "Jimi Hendrix", go: "t1", album: { offset: 5 } },
        { title: "Only On Qobuz", subtitle: "Somebody", go: "t2", image_key: "url-abc" }] }; } };
    const r3 = {};
    mountListenLater({ get: (p, f) => { r3["GET " + p] = f; }, post() {} }, { lms: () => lms2, notConnected: (res) => res.status(503).json({}), record: () => null,
      log: { debug() {}, info() {}, warn() {} }, player: () => "aa:bb", records: () => lib, findRecordByName: (t, a) => lib.find((x) => x.title === t && x.artist === a) || null,
      albumOut: (rec) => ({ offset: rec.offset, title: rec.title }), apps: () => engine2 });
    const get3 = async (list) => { let out = null; const res = { status() { return res; }, json(j) { out = j; return res; } }; await r3["GET /api/listenlater/albums"]({ query: { list } }, res); return out; };
    const later3 = await get3("later");
    ok("…and in the plugin's order, the other saved album with the plugin's artwork, opening the plugin's page (" + JSON.stringify(later3.albums) + ")",
      later3.albums.length === 2 && later3.albums[0].offset === 5 && later3.albums[1].title === "Only On Qobuz" && later3.albums[1].subtitle === "Somebody"
      && later3.albums[1].image_key === "url-abc" && later3.albums[1].app.go === "t2" && later3.albums[1].offset === undefined && later3.others === 0);
    ok("…the list's folder read whole for it", folderAsked.includes("fl@500"));
    folderAsked.length = 0;
    const wish3 = await get3("wishlist");
    ok("…and not read at all when the library holds every saved album", wish3.albums.length === 1 && !folderAsked.some((x) => x.startsWith("fw")));
    const { homeTiles } = require("./listenlater");
    const ht = homeTiles([{ type: "playlist", text: "A \u2013 X (2020)" }, { type: "audio", text: "A song" }, { type: "playlist", text: "B \u2013 Y" }],
      [null, null, null], [{ title: "X", subtitle: "A", go: "g", image_path: "/music/1a2b3c4d/cover.jpg" }]);
    ok("a row the folder doesn't show, or not an album, is counted; a Lyrion cover path is its cover id (" + JSON.stringify(ht) + ")",
      ht.albums.length === 1 && ht.albums[0].image_key === "1a2b3c4d" && ht.others === 2);
  }

  // owner, 2 Dec: a search's album, or a plugin's album page — Listen Later and Wish List in its ⋯, by its names and service
  {
    const r4 = {}; const sent4 = [];
    const lib4 = [{ offset: 5, id: 812, title: "Both Sides of the Sky", artist: "Jimi Hendrix", year: 2018 }];
    mountListenLater({ get() {}, post: (p, f) => { r4[p] = f; } }, { lms: () => ({ request: async (pid, w) => { sent4.push(w.join(" ")); return w[0] === "can" ? { _can: 1 } : { count: 1 }; } }),
      notConnected: (res) => res.status(503).json({}), record: () => null, log: { debug() {}, info() {}, warn() {} },
      findRecordByName: (t, a) => lib4.find((x) => x.title === t && x.artist === a) || null });
    const post = async (body) => { let code = 200, out = null; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } }; await r4["/api/listenlater/add-album"]({ body }, res); return { code, out }; };
    const t1 = await post({ artist: "Carl Orff", album: "Carmina Burana", url: "tidal://album:4711", year: 2015, list: "wishlist" });
    ok("a TIDAL album by its id, onto the Wish List (" + sent4[sent4.length - 1] + ")", t1.code === 200 && t1.out.said === "Added to Wish List"
      && sent4[sent4.length - 1] === "listenlater add source:tidal svc:tidal albumid:4711 artist:Carl Orff album:Carmina Burana year:2015 list:wishlist");
    await post({ artist: "Carl Orff", album: "Carmina Burana (Hi-Res)", service: "qobuz" });
    ok("a Qobuz album (no url) by its names (without the service's mark), onto Listen Later", sent4[sent4.length - 1] === "listenlater add source:qobuz svc:qobuz artist:Carl Orff album:Carmina Burana list:later");
    await post({ artist: "Jimi Hendrix", album: "Both Sides of the Sky", service: "qobuz" });
    ok("an album the library has: the library's", sent4[sent4.length - 1] === "listenlater add source:library albumid:812 artist:Jimi Hendrix album:Both Sides of the Sky year:2018 list:later");
    ok("no service to name: refused, nothing sent", (await post({ artist: "A", album: "B" })).code === 409 && sent4.filter((w) => w.startsWith("listenlater add")).length === 3);
    ok("no names: 400", (await post({ album: "B", service: "qobuz" })).code === 400);
  }

  console.log(`\n${pass}/${pass + fail} Listen Later tests passed.`);
  process.exit(fail ? 1 : 0);
})();
