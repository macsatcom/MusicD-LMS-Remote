"use strict";
// ListenBrainz Fresh Releases (SimonArnold002) as the app's own screens (lib/listenbrainzfresh.js), through the real
// engine with rows shaped as its Browse.pm makes them (_buildReleaseItem, _categoryTile, _divHeader, the toggles).
const test = require("node:test");
const assert = require("node:assert/strict");
const makeApps = require("./apps");
const { mppHooks } = require("./mpphooks");
const LB = require("./listenbrainzfresh");

const log = { debug() {}, warn() {}, info() {}, trace: null };
const MBID = "1b9f8c3e-0000-4000-8000-00000000abcd";
const RECS = [
  { offset: 3, title: "Promises", subtitle: "Floating Points", mbid: MBID.toUpperCase(), image_key: "pr" },
  { offset: 4, title: "Mezzanine", subtitle: "Massive Attack", mbid: null, image_key: "mz" },
];
const deps = { records: () => RECS, findRecordByName: (t, a) => RECS.find((r) => r.title === t && r.subtitle === a) || null };
const I = (n) => "plugins/ListenBrainzFreshReleases/html/images/" + n;
const go = (id, extra) => ({ go: Object.assign({ cmd: ["listenbrainzfreshreleases", "items"], params: { item_id: id } }, extra || {}) });

const HEAD = (t) => ({ text: t, type: "text", image: I("ListenBrainzFreshReleasesIcon_svg.png") });   // Browse.pm _sectionHeader
const TOP = { count: 11, item_loop: [
  HEAD("Created for You"),
  { text: "1 – 14 December 2026\n12 releases", type: "link", image: I("menu-new-releases.png"), actions: go("1") },
  { text: "24 November – 30 November 2026", type: "link", image: I("menu-playlists.png"), actions: go("2") },
  HEAD("All Releases"),
  { text: "W/C 7 December 2026", type: "link", image: I("menu-future-releases.png"), actions: go("4") },
  HEAD("People You Follow"),
  { text: "Weekly", type: "playlist", image: I("menu-trending-tracks.png"), actions: go("6") },
  HEAD("Settings"),
  { text: "Plugin Settings", type: "link", weblink: "/plugins/ListenBrainzFreshReleases/settings.html", image: I("lbf-cog_MTL_icon_settings.png") },
  { text: "Unmatched tracks (debug)", type: "link", image: I("lbf-cog_MTL_icon_settings.png"), actions: go("9") }] };
const FORYOU = { count: 8, item_loop: [
  { text: "Options", type: "text" },
  { text: "Sorted by Release Date (tap to change)", type: "link", image: I("lbf-sort_MTL_icon_sort.png"), actions: go("1.1", { nextWindow: "refresh" }) },
  { text: "W/C 1 December 2026", type: "text", image: I("ListenBrainzFreshReleasesIcon_svg.png") },
  { text: "Floating Points – Promises (Deluxe) (2021)\nAlbum · Electronic (ambient, jazz)  ★★★", type: "link",
    image: "https://coverartarchive.org/release/" + MBID + "/front-250.jpg", actions: go("1.3") },
  { text: "Massive Attack – Mezzanine (1998)\nAlbum / Remaster · Electronic", type: "link", image: "https://coverartarchive.org/release/0000/front-250.jpg", actions: go("1.4") },
  { text: "W/C 8 December 2026", type: "text", image: I("ListenBrainzFreshReleasesIcon_svg.png") },
  { text: "Someone New – Debut EP\nEP · Rock", type: "link", image: I("ListenBrainzFreshReleasesIcon_svg.png"), actions: go("1.6") },
  { text: "Show more (14)", type: "link", image: I("lbf-more_MTL_icon_expand_more.png"), actions: go("1.7", { nextWindow: "refresh" }) }] };
const DETAIL = { count: 3, item_loop: [{ text: "Album: Debut EP", type: "text" }, { text: "Date: 2026-12-02", type: "text" },
  { text: "Debut EP\nSomeone New", type: "playlist", presetParams: { favorites_url: "qobuz://album:77?a=Someone%20New&al=Debut%20EP" }, params: { item_id: "1.6.2" },
    actions: { go: { cmd: ["listenbrainzfreshreleases", "items"], params: { item_id: "1.6.2" } }, play: { cmd: ["listenbrainzfreshreleases", "playlist", "play"], params: { item_id: "1.6.2" } } } }] };

function engine(sent) {
  return makeApps({ log, ...mppHooks(deps), request: async (pid, words) => {
    if (sent) sent.push(words.join(" "));
    if (words[0] === "myapps") return { item_loop: [{ text: "ListenBrainz Fresh Releases", actions: { go: { cmd: ["listenbrainzfreshreleases", "items"], params: { menu: "listenbrainzfreshreleases" } } } }] };
    if (words[0] === "radios") return { item_loop: [] };
    const id = (words.find((w) => String(w).startsWith("item_id:")) || "").slice(8);
    return id === "" ? TOP : id === "1" ? FORYOU : id === "1.6" ? DETAIL : { item_loop: [] };
  } });
}
async function walk(sent, ...titles) {   // the plugin's top menu, then each row named in turn
  const e = engine(sent);
  let m = await e.browse((await e.list("aa:bb")).apps[0].go, "aa:bb", 0, 100);
  for (const t of titles) m = await e.browse(m.rows.find((r) => r.title === t).go, "aa:bb", 0, 100);
  return m;
}

test("the top menu is its headers as folders, each folder its own rows (the date span under a named tile)", async () => {
  const sent = [];
  const top = await walk(sent);
  assert.deepEqual(top.rows.map((r) => [r.title, r.kind]), ["Created for You", "All Releases", "People You Follow", "Settings"].map((t) => [t, "node"]));
  const mine = await walk(sent, "Created for You");
  assert.equal(mine.title, "Created for You");
  assert.deepEqual(mine.rows.map((r) => [r.title, r.subtitle]), [["For You", "1 – 14 December 2026 · 12 releases"], ["Playlists", "24 November – 30 November 2026"]]);
  assert.deepEqual((await walk(sent, "Settings")).rows.map((r) => r.title), ["Plugin Settings", "Unmatched tracks (debug)"]);
  assert.ok(!sent.some((w) => w.includes("mpp_section")), "the folder's place is never sent to LMS: " + sent.join(" | "));
  const inner = await walk(null, "Created for You", "For You");
  assert.equal(inner.layout, "albums", "a folder's tile opens as before");
});

test("a list of releases is the album grid: album over artist (and type), dividers gone, the count what is shown", async () => {
  const sent = [];
  const m = await walk(sent, "Created for You", "For You");
  assert.equal(m.layout, "albums");
  const tiles = m.rows.filter((r) => !r.line);
  assert.deepEqual(tiles.map((r) => [r.title, r.subtitle]), [["Promises (Deluxe)", "Floating Points"], ["Mezzanine", "Massive Attack · Remaster"], ["Debut EP", "Someone New · EP"]]);
  assert.deepEqual(m.rows.filter((r) => r.line).map((r) => [r.title, r.kind]), [["Sorted by Release Date (tap to change)", "do"], ["Show more (14)", "do"]]);
  assert.equal(m.total, m.rows.length, "no \"More\" re-reading the screen (the withheld dividers)");
  assert.ok(sent.some((w) => / 0 500 /.test(w) && w.includes("item_id:1")), "read whole: " + sent.join(" | "));
  assert.equal(tiles[2].image_path, undefined, "no plugin icon for a release with no cover: the app's blank tile");
});

test("a release the library has opens its album page: by its MusicBrainz id (any case), else its names", async () => {
  const m = await walk(null, "Created for You", "For You");
  assert.equal(m.rows.find((r) => r.title === "Promises (Deluxe)").album_offset, 3, "by the release id in its cover (the names differ: only the id can say)");
  assert.equal(m.rows.find((r) => r.title === "Mezzanine").album_offset, 4, "by its names");
  assert.equal(m.rows.find((r) => r.title === "Debut EP").album_offset, undefined);
});

test("a release's own page stays as the plugin draws it; its streaming match is an album page", async () => {
  const m = await walk(null, "Created for You", "For You", "Debut EP");
  assert.notEqual(m.layout, "albums");
  const match = m.rows.find((r) => r.kind === "playable");
  assert.ok(match && match.album_page, JSON.stringify(m.rows));
});

test("names: an en-dash label, its year and type; anything else is no release", () => {
  assert.deepEqual(LB.releaseNames({ type: "link", text: "A – B (2020)\nEP / Live · Rock  ★" }), { artist: "A", album: "B", year: 2020, type: "EP / Live" });
  assert.equal(LB.releaseNames({ type: "link", text: "W/C 8 December 2026" }), null);
  assert.equal(LB.releaseNames({ type: "link", text: "Sorted by Release Date (tap to change)" }), null);
});
