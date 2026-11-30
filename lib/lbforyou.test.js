"use strict";
// Home's ListenBrainz For You row (lib/lbforyou.js): the plugin's own For You list, walked through the real engine and
// the MPP's hooks from its top page (headers as folders) to the tile named For You, with rows as Browse.pm makes them.
const test = require("node:test");
const assert = require("node:assert/strict");
const makeApps = require("./apps");
const { mppHooks } = require("./mpphooks");
const { mountLbForYou } = require("./lbforyou");

const log = { debug() {}, warn() {}, info() {}, trace: null };
const RECS = [{ offset: 4, title: "Mezzanine", subtitle: "Massive Attack", image_key: "mz" }];
const deps = { records: () => RECS, findRecordByName: (t, a) => RECS.find((r) => r.title === t && r.subtitle === a) || null };
const I = (n) => "plugins/ListenBrainzFreshReleases/html/images/" + n;
const go = (id, extra) => ({ go: Object.assign({ cmd: ["listenbrainzfreshreleases", "items"], params: { item_id: id } }, extra || {}) });
const HEAD = (t) => ({ text: t, type: "text", image: I("ListenBrainzFreshReleasesIcon_svg.png") });
const TOP = { item_loop: [HEAD("Erstellt für dich"),   // the headers are translated: the tile is known by its picture
  { text: "1 – 14 December 2026\n2 releases", type: "link", image: I("menu-new-releases.png"), actions: go("1") },
  HEAD("Settings"), { text: "Plugin Settings", type: "link", weblink: "/plugins/x/settings.html", image: I("lbf-cog_MTL_icon_settings.png") }] };
const FORYOU = { item_loop: [{ text: "Options", type: "text" },
  { text: "Sorted by Release Date (tap to change)", type: "link", image: I("lbf-sort_MTL_icon_sort.png"), actions: go("1.1", { nextWindow: "refresh" }) },
  { text: "W/C 1 December 2026", type: "text", image: I("ListenBrainzFreshReleasesIcon_svg.png") },
  { text: "Massive Attack – Mezzanine (1998)\nAlbum / Remaster · Electronic", type: "link", image: "https://coverartarchive.org/release/0000/front-250.jpg", actions: go("1.3") },
  { text: "Someone New – Debut EP\nEP · Rock", type: "link", image: "https://coverartarchive.org/release/1111/front-250.jpg", actions: go("1.4") }] };

function setup(installed) {
  const sent = [];
  const engine = makeApps({ log, ...mppHooks(deps), request: async (pid, words) => {
    sent.push(pid + " " + words.join(" "));
    if (words[0] === "myapps") return { item_loop: installed ? [{ text: "ListenBrainz Fresh Releases", actions: { go: { cmd: ["listenbrainzfreshreleases", "items"], params: { menu: "listenbrainzfreshreleases" } } } }] : [] };
    if (words[0] === "apps" || words[0] === "radios") return { item_loop: [] };
    const id = (words.find((w) => String(w).startsWith("item_id:")) || "").slice(8);
    return id === "" ? TOP : id === "1" ? FORYOU : { item_loop: [] };
  } });
  const routes = {};
  mountLbForYou({ get: (p, f) => { routes[p] = f; } }, { apps: () => engine, player: (z) => z || "aa:bb", notConnected: (res) => res.status(503).json({}), log });
  const get = async (zone) => { let out = null, code = 200; const res = { status(c) { code = c; return res; }, json(j) { out = j; return res; } };
    await routes["/api/home/lbforyou"]({ query: { zone } }, res); return { code, out }; };
  return { get, sent, engine };
}

test("the row is the plugin's For You releases, found inside its folders; one the library has opens the album page", async () => {
  const { get } = setup(true);
  const { code, out } = await get("aa:bb");
  assert.equal(code, 200);
  assert.equal(out.installed, true);
  assert.deepEqual(out.rows.map((r) => [r.title, r.subtitle]), [["Mezzanine", "Massive Attack · Remaster"], ["Debut EP", "Someone New · EP"]], "no sort line, divider or header");
  assert.equal(out.rows[0].album_offset, 4);
  assert.ok(out.rows[1].go && !out.rows[1].album_offset, "the release the library lacks keeps its token: the plugin's page for it");
  assert.ok(typeof out.page === "string" && out.page.length > 0, "the whole list's token, for the row's title");
});

test("no plugin: installed false and no rows (the row hides itself)", async () => {
  const { out } = await setup(false).get("aa:bb");
  assert.deepEqual([out.installed, out.rows.length], [false, 0]);
});

test("kept a while per player: a second visit asks LMS nothing", async () => {
  const s = setup(true);
  await s.get("aa:bb");
  const n = s.sent.length;
  await s.get("aa:bb");
  assert.equal(s.sent.length, n);
  await s.get("cc:dd");
  assert.ok(s.sent.length > n, "another player is its own");
});

test("New Releases: the All Releases week the plugin marks This Week, by its picture (its words are a date)", async () => {
  const top = { item_loop: [HEAD("Created for You"), { text: "1 – 14 December 2026\n2 releases", type: "link", image: I("menu-new-releases.png"), actions: go("1") },
    HEAD("Alle Veröffentlichungen"),
    { text: "W/C 23 November 2026", type: "link", image: I("allrel-last-week.png"), actions: go("2") },
    { text: "W/C 30 November 2026", type: "link", image: I("allrel-this-week.png"), actions: go("3") }] };
  const week = { item_loop: [{ text: "Someone New – Debut EP\nEP · Rock", type: "link", image: "https://coverartarchive.org/release/1111/front-250.jpg", actions: go("3.1") },
    { text: "Massive Attack – Mezzanine (1998)\nAlbum", type: "link", image: "https://coverartarchive.org/release/0000/front-250.jpg", actions: go("3.2") }] };
  const engine = makeApps({ log, ...mppHooks(deps), request: async (pid, words) => {
    if (words[0] === "myapps") return { item_loop: [{ text: "ListenBrainz Fresh Releases", actions: { go: { cmd: ["listenbrainzfreshreleases", "items"], params: { menu: "listenbrainzfreshreleases" } } } }] };
    if (words[0] === "apps" || words[0] === "radios") return { item_loop: [] };
    const id = (words.find((w) => String(w).startsWith("item_id:")) || "").slice(8);
    return id === "" ? top : id === "3" ? week : { item_loop: [] };
  } });
  const routes = {};
  mountLbForYou({ get: (p, f) => { routes[p] = f; } }, { apps: () => engine, player: () => "aa:bb", notConnected: () => {}, log });
  let out = null; const res = { status() { return res; }, json(j) { out = j; return res; } };
  await routes["/api/home/lbnew"]({ query: {} }, res);
  assert.equal(out.title, "New Releases");
  assert.deepEqual(out.rows.map((r) => r.title), ["Debut EP", "Mezzanine"]);
  assert.ok(out.page);
});
