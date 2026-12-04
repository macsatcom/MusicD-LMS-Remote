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
const PROSE = "<div style='margin-left:72px;font-weight:bold'>Tom &amp; Jerry &lt;3 &quot;x&quot; &#39;y&#39;<br/>two</div>";   // Browse.pm _proseBlock
const DETAIL = { count: 4, item_loop: [{ text: "Album: Debut EP", type: "text" }, { text: "Date: 2026-12-02", type: "text" }, { text: PROSE, type: "text" },
  { text: "Debut EP\nSomeone New", type: "playlist", presetParams: { favorites_url: "qobuz://album:77?a=Someone%20New&al=Debut%20EP" }, params: { item_id: "1.6.2" },
    actions: { go: { cmd: ["listenbrainzfreshreleases", "items"], params: { item_id: "1.6.2" } }, play: { cmd: ["listenbrainzfreshreleases", "playlist", "play"], params: { item_id: "1.6.2" } } } }] };

// Created for You's playlists (Browse.pm fetchPlaylists / _playlistTile) and their pages (_playlistResult, _buildingRow; item 75)
const PL = (id, text, img) => ({ text, type: "playlist", image: I(img), params: { item_id: id }, actions: go(id) });
const LISTS = { count: 4, item_loop: [{ text: "Refresh matches", type: "link", image: I("lbf-refresh_MTL_icon_refresh.png"), actions: go("2.0") },
  PL("2.1", "W/C 24 November 2026\n47 of 50 tracks matched", "playlist-weekly-jams.png"), PL("2.2", "W/C 24 November 2026", "playlist-weekly-exploration.png"),
  PL("2.3", "Tuesday", "playlist-daily-jams.png")] };
const TRACK = (n, album, icon) => ({ text: "Song " + n + "\nArtist – " + album, type: "audio", icon, params: { item_id: "x" + n } });
const JAMS = { item_loop: [TRACK(1, "A", "/imageproxy/https%3A%2F%2Fstatic.qobuz.com%2Fa.jpg/image.jpg"), TRACK(2, "A", "/imageproxy/https%3A%2F%2Fstatic.qobuz.com%2Fa.jpg/image.jpg"),
  TRACK(3, "B", "/music/123/cover.jpg"), TRACK(4, "C", "https://resources.tidal.com/c.jpg"), TRACK(5, "D", "/music/9/cover.jpg"), TRACK(6, "E", "/music/10/cover.jpg")] };
const BUILDING = { item_loop: [{ text: "Still being built — check back in a moment", type: "text" }, { text: "Check again", type: "link", nextWindow: "refresh" }] };

function engine(sent) {
  return makeApps({ log, ...mppHooks(deps), request: async (pid, words) => {
    if (sent) sent.push(words.join(" "));
    if (words[0] === "myapps") return { item_loop: [{ text: "ListenBrainz Fresh Releases", actions: { go: { cmd: ["listenbrainzfreshreleases", "items"], params: { menu: "listenbrainzfreshreleases" } } } }] };
    if (words[0] === "radios") return { item_loop: [] };
    const id = (words.find((w) => String(w).startsWith("item_id:")) || "").slice(8);
    return id === "" ? TOP : id === "1" ? FORYOU : id === "1.6" ? DETAIL : id === "2" ? LISTS : id === "2.1" ? JAMS : id === "2.2" ? BUILDING
      : id === "2.3" ? new Promise(() => {}) : { item_loop: [] };   // 2.3: a page that never answers (the wait is cut)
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
  // its prose without the plugin's HTML for Material (item 192): the tags gone, the escapes read back
  assert.deepEqual(m.rows.filter((r) => r.kind === "text").map((r) => r.title), ["Album: Debut EP", "Date: 2026-12-02", "Tom & Jerry <3 \"x\" 'y'"]);
  assert.equal(m.rows.find((r) => r.title.startsWith("Tom")).subtitle, "two");
  assert.deepEqual(LB.plainText({ type: "link", text: "<b>x</b>" }), { type: "link", text: "<b>x</b>" }, "only a text row");
  assert.deepEqual(LB.plainText({ type: "text", text: "a < b & c" }), { type: "text", text: "a < b & c" }, "no tag: as it came");
});

test("a release not in the library is marked: a tap opens its page's first streaming match (item 192)", async () => {
  const m = await walk(null, "Created for You", "For You");
  assert.deepEqual(m.rows.filter((r) => r.release).map((r) => r.title), ["Debut EP"], "the library's two open their album pages, never marked");
  assert.ok(m.rows.find((r) => r.title === "Debut EP").go);
  assert.ok(!m.rows.some((r) => r.line && r.release), "a toggle is never a release");
});

test("names: an en-dash label, its year and type; anything else is no release", () => {
  assert.deepEqual(LB.releaseNames({ type: "link", text: "A – B (2020)\nEP / Live · Rock  ★" }), { artist: "A", album: "B", year: 2020, type: "EP / Live" });
  assert.equal(LB.releaseNames({ type: "link", text: "W/C 8 December 2026" }), null);
  assert.equal(LB.releaseNames({ type: "link", text: "Sorted by Release Date (tap to change)" }), null);
});

test("Created for You's playlists (item 75): named by their picture, a list, each its first four albums' covers, read after the page", async () => {
  const sent = [];
  const t0 = Date.now();
  const m = await walk(sent, "Created for You", "Playlists");
  assert.ok(Date.now() - t0 < 4000, "a page that never answers is not waited for");
  assert.equal(m.layout, "list");
  assert.deepEqual(m.rows.slice(1).map((r) => [r.title, r.subtitle]), [["Weekly Jams", "W/C 24 November 2026 · 47 of 50 tracks matched"],
    ["Weekly Exploration", "W/C 24 November 2026"], ["Daily Jams", "Tuesday"]]);
  const jams = m.rows[1];
  assert.equal(jams.covers.length, 4, JSON.stringify(jams.covers));
  assert.ok(/^url-/.test(jams.covers[0]) && jams.covers[1] === "123" && /^url-/.test(jams.covers[2]) && jams.covers[3] === "9", "one per album, the track's cover id for a library file");
  assert.equal(jams.image_key, jams.covers[0]); assert.ok(!jams.image_path && !jams.glyph, "never the plugin's own picture");
  assert.ok(!m.rows[2].covers && m.rows[2].glyph, "a playlist still being built keeps its picture");
  assert.ok(sent.some((w) => w.includes("item_id:2.1")), "each playlist's own page read: " + sent.join(" | "));
  // kept: a second look at the page reads no playlist again once its covers were found
  const more = LB.coversMore({ wait: 200 });
  let peeks = 0;
  const io = { rowImage: makeApps._internal.rowImage, peek: async (/** @type {any} */ it) => { peeks++; return it.params.item_id === "2.1" ? JAMS : BUILDING; } };
  const page = () => ({ item_loop: LISTS.item_loop.map(LB.asPlaylist) });
  const a = await more(page(), io), b = await more(page(), io);
  assert.equal(peeks, 3 + 2, "the one found kept, the others asked again");
  assert.deepEqual(a.item_loop[1].mpp_covers, b.item_loop[1].mpp_covers);
});
