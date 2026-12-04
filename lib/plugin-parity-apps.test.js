"use strict";
// THE PLUGIN AND THE SERVER DRAW EVERY APP ALIKE (bug-list item 70, Step 3): the MPP engine's port into the Mallard plugin's
// Perl — the action merge, the rows and menus, the per-plugin hooks, Listen Later's words, the one search — run over one
// table with the server's JavaScript (lib/plugin-parity.test.js holds the library's; lms-plugin/test/parity.pl runs the Perl).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { execFileSync } = require("child_process");
const search = require("./search");

/** The plugin's answers to [calls] ({ module, fn, args }). */
function perl(calls) {
  const out = execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 });
  return JSON.parse(out.toString("utf8"));
}

test("every plugin's menus read the same: the action merge, the commands allowed, the rows and the menu the apps draw", () => {
  const A = require("./apps")._internal;
  const AA = require("./appalbums");
  const browse = require("./browse");
  const base = { actions: { go: { cmd: ["qobuz", "items"], params: { menu: "qobuz" }, itemsParams: "params" }, play: { cmd: ["qobuz", "playlist", "play"], itemsParams: "params", nextWindow: "nowPlaying" },
    add: { cmd: ["qobuz", "playlist", "add"], itemsParams: "params" }, "add-hold": { cmd: ["qobuz", "playlist", "insert"], itemsParams: "params" },
    more: { cmd: ["qobuz", "items"], params: { menu: "qobuz", isContextMenu: 1 }, itemsParams: "params" } }, parentParams: { item_id: "0.1", touchToPlay: 1 } };
  const items = [
    { text: "In Rainbows\nRadiohead (2007)", type: "playlist", icon: "/imageproxy/https%3A%2F%2Fstatic.qobuz.com%2Fa.jpg/image.jpg", params: { item_id: "0.1.0", touchToPlay: 1 },
      presetParams: { favorites_url: "qobuz://album:abc" } },
    { text: "Kid A\nRadiohead (2000)", type: "playlist", icon: "https://x.y/k.jpg", params: { item_id: "0.1.1", empty: "" }, commonParams: { item_id: "zzz", extra: 0 } },
    { text: "Search", type: "search", input: { title: "Search Qobuz" }, actions: { go: { cmd: ["qobuz", "items"], params: { search: "__TAGGEDINPUT__", item_id: "0.0" } } } },
    { text: "Shuffle", radio: "1", actions: { do: { cmd: ["qobuz", "items"], params: { sort: "shuffle" } } } },
    { text: "Hi-res only", checkbox: 0, actions: { do: { cmd: ["qobuz", "items"], params: { hires: 1 } } } }, { text: "Lossless", checkbox: "1", actions: { do: { cmd: ["qobuz", "items"], params: { l: 1 } } } },
    { text: "Move to Wish List", actions: { do: { cmd: ["listenlater", "move"], params: { to: "wish" }, nextWindow: "parent" } } },
    { text: "Sorted by date (tap to change)", actions: { go: { cmd: ["lh", "items"], params: { sort: 1 }, nextWindow: "refresh" } } },
    { text: "Website", weblink: "https://example.org" }, { text: "Just words", style: "itemNoAction" }, { text: "A line\nof review text", type: "text" },
    { text: "Genres", icon: "plugins/Qobuz/html/images/genres.png", actions: { go: { cmd: ["qobuz", "items"], params: { item_id: "0.5" } } } },
    { text: "A track", type: "audio", icon: "-12", params: { item_id: "0.9" }, goAction: "play" }, { text: "Cover", icon: "1a2b3c4d", params: { item_id: "0.8" } },
    { text: "Null go", actions: { go: null }, params: { item_id: "0.7" } }, { name: "Named only", "icon-id": "7", actions: { more: { cmd: ["trackinfo", "items"], params: { track_id: 3 } } } },
    {}, { text: "Folder", icon: "plugins/LL/i.png", mpp_title: "Listen Later", mpp_subtitle: "", mpp_icon: "later", actions: { go: { cmd: ["listenlater", "items"], params: { f: 1 } } } },
    { text: "Two\nlines\nhere", nextWindow: "home", actions: { go: { cmd: ["x", "items"] } }, textkey: "T" },
    { text: "A release", type: "link", mpp_release: 1, actions: { go: { cmd: ["x", "items"], params: { lbf_release: "r" } } } }, { text: "No page", type: "text", mpp_release: "1" },
  ];
  const recs = [{ id: "1", offset: 0, title: "In Rainbows (2007 Deluxe)", subtitle: "Radiohead", extid: "qobuz:album:abc", image_key: "c1" }, { id: "2", offset: 1, title: "Kid A", subtitle: "Radiohead" }];
  const index = search.makeIndex(); search.loadRecords(index, recs);
  const finder = AA.serviceAlbumFinder({ records: () => index.records, findRecordByName: (t, a) => browse.findAlbumByName(index, t, a) });
  const ANSWERS = [{ count: "18", offset: 0, base, item_loop: items, window: { text: "Qobuz" } }, { count: 2, base, item_loop: items.slice(0, 2).concat(items.slice(10, 13)), title: "Albums" },
    { item_loop: [], window: { textarea: "Sign in" } }, { networkerror: "Down" }, { item_loop: items.slice(0, 2), base, window: { text: "Artist - Album\nScore 9.0/10 - the review", textarea: "the review" } }, { item_loop: items, base, mpp_layout: "albums" }, { item_loop: items.slice(0, 6), base, window: { windowStyle: "text_list" } }, null,
    { item_loop: [1, 2, 3, 4, 5].map((n) => ({ text: "Track " + n, type: "audio", icon: "https://c/" + n + ".jpg", params: { item_id: "1." + n } })), base }];
  for (const r of ANSWERS) for (const quiet of [false, true]) for (const withRecs of [null, index.records]) {
    const acts = [];
    const mint = (/** @type {any} */ a) => { acts.push(a); return "t" + acts.length; };
    const menu = A.shapeMenu(r, mint, quiet, withRecs ? (/** @type {any} */ it) => finder("qobuz", it) : null);
    assert.deepEqual(perl([{ module: "Apps", fn: "_shape", args: [r, quiet ? 1 : 0, withRecs] }])[0], JSON.parse(JSON.stringify({ menu, acts })), "menu " + JSON.stringify(r).slice(0, 40) + quiet + !!withRecs);
    for (const tag of ["qobuz", "tidal", "bandcamp"]) {
      const m = JSON.parse(JSON.stringify(menu));
      assert.deepEqual(perl([{ module: "AppAlbums", fn: "withService", args: [m, tag] }])[0], AA.withService(JSON.parse(JSON.stringify(menu)), tag), "service " + tag);
    }
  }
  const ACTS = [A.buildAction(base, items[0], "go"), A.buildAction(base, items[2], "go"), { cmd: ["x", "playlist", "play"], params: { a: 1 }, nextWindow: null }, { cmd: ["x", "items"], params: { menu: "x" }, nextWindow: null }];
  const tail = (/** @type {any} */ act, /** @type {any[]} */ w) => { const n = act.cmd.length + (A.isBrowse(act) ? 2 : 0); return [...w.slice(0, n), ...w.slice(n).sort()]; };
  for (const act of ACTS) for (const [s, c] of [[0, 100], [-5, 0], [3.7, 9000], ["12", "x"], [null, undefined]]) {
    assert.deepEqual(perl([{ module: "Apps", fn: "_words", args: [act, s, c] }])[0], tail(act, A.commandWords(act, s, c)), "words");
  }
  assert.deepEqual(perl([{ module: "Apps", fn: "withTerm", args: [ACTS[1], "Björk & co"] }])[0], A.withTerm(ACTS[1], "Björk & co"), "term");
  // whether a row takes a search (the one search runs only those): a search box's go, and none of the others
  const TAGGED_ACTS = [...ACTS, { cmd: ["x", "items"], params: { q: "pre__TAGGEDINPUT__post" } }, { cmd: ["x", "items"], params: {} }, { cmd: ["x", "items"], params: { a: 1, b: "__TAGGEDINPUT__" } }];
  assert.deepEqual(perl(TAGGED_ACTS.map((a) => ({ module: "Apps", fn: "hasTaggedInput", args: [a] }))), TAGGED_ACTS.map((a) => (A.hasTaggedInput(a) ? 1 : 0)), "takes a search");
  const CMDS = [["qobuz", "items"], ["qobuz_x", "items"], ["tidal_browse", "playlist"], ["trackinfo", "items"], ["trackinfo", "rm"], ["favorites", "delete"], ["rescan"], "x", ["qobuzz", "items"]];
  assert.deepEqual(perl(CMDS.map((c) => ({ module: "Apps", fn: "_allowed", args: [c, ["qobuz", "tidal"]] }))), CMDS.map((c) => (A.allowedCommand(c, new Set(["qobuz", "tidal"])) ? 1 : 0)), "allowed");
  const NAMES = ["In Rainbows\nRadiohead (2007)", "Kid A [E]\nRadiohead", "One line", "A\n", "X (1999) (2000)\nY  (2001) ", "A\nB (99)"];
  assert.deepEqual(perl(NAMES.map((t) => ({ module: "AppAlbums", fn: "serviceNames", args: [t] }))), NAMES.map(AA.serviceNames), "names");
  const IMGS = [{ icon: "/imageproxy/bad%zz/image.jpg" }, { icon: "/imageproxy/%E2%82%AC/image.jpg" }, { icon: " /plugins/X/i.png " }, { image: "0" }, { icon: "", image: "abcdef12" },
    { image: "music/1a2b3c4d/cover" }, { icon: "/music/812/cover_300x300_o.jpg" }, { icon: "/music/x9/cover" }, { icon: "/music/12/cover/x" }, { icon: "/music/12/cover\n" }];
  assert.deepEqual(perl(IMGS.map((i) => ({ module: "Apps", fn: "rowImage", args: [i] }))), IMGS.map(A.rowImage), "images");
});

test("the MPP's per-plugin hooks are the same: Listen Later's folders, Listening History's layouts, Pitchfork's reviews, ListenBrainz's releases", () => {
  const { mppHooks } = require("./mpphooks");
  const MBID = "0f4a2b6c-1d2e-4f30-8a1b-2c3d4e5f6071";
  const recs = [{ id: "1", offset: 0, title: "Mezzanine", subtitle: "Massive Attack" }, { id: "2", offset: 1, title: "Both Sides of the Sky", subtitle: "Jimi Hendrix" },
    { id: "3", offset: 2, title: "Live (1971)", subtitle: "X" }, { id: "4", offset: 3, title: "In Rainbows", subtitle: "Radiohead", extid: "qobuz:album:0060253" },
    { id: "5", offset: 4, title: "Promises", subtitle: "Floating Points", mbid: MBID }, { id: "6", offset: 5, title: "Raising Hell", subtitle: "Run - DMC", extid: "wimp:album:9" },
    { id: "7", offset: 6, title: "Debut EP", subtitle: "Someone New" }, { id: "8", offset: 7, title: "Orphan", subtitle: "Lone" },
    { id: "9", offset: 8, title: "Mezzanine (Deluxe)", subtitle: "Massive Attack" }, { id: "10", offset: 9, title: "Mezzanine (Deluxe)", subtitle: "Someone Else" }];
  const index = search.makeIndex(); search.loadRecords(index, recs);
  const hooks = mppHooks({ records: () => index.records, findRecordByName: (t, a) => require("./browse").findAlbumByName(index, t, a) });
  const LL = "plugins/ListenLater/html/images/", LH = "plugins/ListeningHistory/html/images/", PF = "plugins/PitchforkReviews/html/images/", LB = "plugins/ListenBrainzFreshReleases/html/images/";
  const go = (tag, id, extra) => ({ go: Object.assign({ cmd: [tag, "items"], params: { item_id: id } }, extra || {}) });
  const LLTOP = { count: 7, item_loop: [{ text: "Plugin Settings", type: "link", weblink: "/plugins/ListenLater/settings.html", image: LL + "cog.png" },
    { text: "Listen Later (2)", type: "text" }, { text: "Jimi Hendrix – Both Sides of the Sky (2018)", type: "playlist", params: { item_id: "1.1" }, image: LL + "later.png" },
    { text: "Somebody – Only On Qobuz (2024)", type: "playlist", params: { item_id: "1.2" }, extid: "qobuz:album:0060253" },
    { text: "Not a header (3)", type: "text", actions: { go: { cmd: ["listenlater", "items"], params: { item_id: "9" } } } }, { text: "Wish List (1)", type: "header" },
    { text: " \u2013 Orphan (2000)", type: "playlist" }, { text: "X – Live (1971)", type: "playlist", params: { item_id: "2.1" } },
    { text: "Y – Old Save (1999)", type: "playlist", params: { item_id: "2.2" }, image: LL + "wishlist.png", extid: "wimp:album:77" }, { text: "Z – Kept (2001)", type: "playlist", image: "https://x/z.jpg", extid: "tidal:album:78" }, { text: "Played (0)", type: "text" }], window: { text: "Listen Later" } };
  const LHREL = { item_loop: [{ type: "link", text: "Mezzanine\nMassive Attack", image: "/music/12/cover" }, { type: "link", text: "Untitled\nSomeone", image: LH + "x.png" },
    { type: "link", text: "Raising Hell (Remaster)\nRun - DMC", extid: "tidal:album:9" }, { type: "link", text: "Fourth\nOne", image: LH + "y.png" }, { type: "text", text: "a divider" }] };
  const LHENT = { item_loop: [{ type: "link", text: "Sorted by date (tap to change)", image: LH + "sort.png" }, { type: "playlist", text: "Mezzanine\nMassive Attack", image: LH + "ListeningHistoryIcon.png" },
    { type: "audio", text: "Teardrop\nMassive Attack", image: LH + "ListeningHistoryIcon_svg.png" }] };
  const LHREL80 = { item_loop: [1, 2, 3, 4].map((n) => ({ type: "link", text: "Album " + n + "\nArtist" })).concat([{ type: "link", text: "A folder" }]) };
  const LHAUDIO = { item_loop: [{ type: "audio", text: "Teardrop\nMassive Attack", image: LH + "ListeningHistoryIcon.png" }, { type: "link", text: "Two\nLines" }] };
  const LHFOLD = { item_loop: [{ type: "link", text: "Albums (12)" }, { type: "link", text: "EPs (3)" }] };
  const SECRET = "SECRETPROSE";
  const PFFEED = { count: 7, item_loop: [{ text: "Options", type: "text" }, { text: "Refresh", type: "link", image: PF + "r.png", actions: go("pitchforkreviews", "0.1", { nextWindow: "refresh" }) },
    { text: "Electronic", type: "text", image: PF + "PitchforkReviewsIcon_svg.png" }, { text: "Just words", style: "itemNoAction" },
    { text: "Massive Attack - Mezzanine\nScore 9.0/10 · 20 Apr 1998 · Electronic - " + SECRET + " 9.9/10", type: "playlist", extid: "qobuz:album:111",
      presetParams: { favorites_url: "qobuz://album:111?cover=x&a=Massive+Attack&al=Mezzanine%20(Deluxe)&y=1998" }, name: "x", line1: "y" },
    { text: "Floating Points - Promises\nScore 8.6/10 · 26 Mar 2021 - " + SECRET, type: "link" },
    { text: "Run - DMC - Raising Hell\nScore 10.0/10 - " + SECRET, type: "playlist", presetParams: { favorites_url: "tidal://album:9?a=Run+-+DMC&al=Raising%20Hell" } },
    { text: "12. Somebody - Ranked\nPunteggio 7.5/10", type: "link" }, { text: "Somebody - Cyrillic\n\u041e\u0446\u0435\u043d\u043a\u0430 6.1/10", type: "link" }, { text: "Folder", type: "link" }, { text: "Bad - Escape\nScore 5.0/10", type: "link", favorites_url: "x?a=%E0%A4&al=%zz" }] };
  const LBTOP = { count: 11, item_loop: [{ text: "Created for You", type: "text", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" },
    { text: "1 – 14 December 2026\n12 releases", type: "link", image: LB + "menu-new-releases.png", actions: go("listenbrainzfreshreleases", "1") },
    { text: "24 November", type: "link", image: LB + "menu-playlists.png", actions: go("listenbrainzfreshreleases", "2") },
    { text: "All Releases", type: "text", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" }, { text: "W/C 7 December", type: "link", image: LB + "menu-all-releases.png", actions: go("listenbrainzfreshreleases", "4") },
    { text: "A playlist tile", type: "playlist", image: LB + "menu-playlists.png" },
    { text: "Settings", type: "header", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" }, { text: "Plugin Settings", type: "link", weblink: "/x", image: LB + "cog.png" }] };
  const LBFORYOU = { count: 8, item_loop: [{ text: "Options", type: "text" }, { text: "Sorted (tap to change)", type: "link", image: LB + "sort.png" },
    { text: "W/C 1 December 2026", type: "text", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" },
    { text: "Floating Points – Promises (2021)\nAlbum · Electronic (ambient, jazz)  ★★★", type: "link", image: "https://coverartarchive.org/release/" + MBID + "/front-250.jpg" },
    { text: "Massive Attack – Mezzanine (1998)\nAlbum / Remaster · Electronic", type: "link", image: "https://coverartarchive.org/release/0000/front-250.jpg" },
    { text: "Someone New – Debut EP\nEP · Rock", type: "link", image: LB + "ListenBrainzFreshReleasesIcon_svg.png" },
    { text: "Someone \u2013 Starred EP\nEP  \u2605\u2605", type: "link" }, { text: "Floating Points \u2013 Promises (Deluxe) (2021)\nAlbum", type: "link", image: "https://coverartarchive.org/release/" + MBID.toUpperCase() + "/front.jpg" }, { text: "Show more (14)", type: "link", image: LB + "more.png" }] };
  // Created for You's playlists (item 75): named by their picture; one with no known name keeps its own
  const LBLISTS = { count: 5, item_loop: [{ text: "Refresh matches", type: "link", image: LB + "lbf-refresh_MTL_icon_refresh.png", actions: go("listenbrainzfreshreleases", "2.0") },
    { text: "W/C 24 November 2026\n47 of 50 tracks matched", type: "playlist", image: LB + "playlist-weekly-jams.png", params: { item_id: "2.1" } },
    { text: "W/C 17 November 2026", type: "playlist", image: LB + "playlist-weekly-jams-prev.png", params: { item_id: "2.2" } },
    { text: "Tuesday\n12 of 20 tracks matched", type: "playlist", image: LB + "playlist-daily-jams.png", params: { item_id: "2.3" } },
    { text: "Odd one\n1 of 2", type: "playlist", image: LB + "playlist-default.png", params: { item_id: "2.4" } }] };
  const LBDETAIL = { count: 6, item_loop: [{ text: "Album: Debut EP", type: "text" }, { text: "Date", type: "text" }, { text: "Debut EP\nSomeone New", type: "playlist" },
    { text: "<div style='margin-left:72px;font-weight:bold'> Tom &amp;amp; Jerry &lt;3 &quot;x&quot; &#039;y&#39;&nbsp;<BR >two</div>", type: "text" }, { text: "<b>bold</b>", type: "link" }, { text: "a < b", type: "text" }] };
  const top = (tag) => ({ cmd: [tag, "items"], params: { menu: tag }, nextWindow: null });
  const inner = (tag, id) => ({ cmd: [tag, "items"], params: { item_id: id }, nextWindow: null });
  const folder = (tag, n) => ({ cmd: [tag, "items"], params: { menu: tag, mpp_section: n }, nextWindow: null });
  const CASES = [["listenlater", top("listenlater"), LLTOP], ["listenlater", folder("listenlater", 0), LLTOP], ["listenlater", folder("listenlater", 1), LLTOP],
    ["listenlater", folder("listenlater", "9"), LLTOP], ["listenlater", inner("listenlater", "1.1"), LLTOP], ["listenlater", top("listenlater"), { item_loop: [{ text: "Nothing", type: "link" }] }],
    ["listeninghistory", top("listeninghistory"), LHREL], ["listeninghistory", inner("listeninghistory", "1"), LHREL], ["listeninghistory", inner("listeninghistory", "2"), LHENT],
    ["listeninghistory", inner("listeninghistory", "3"), LHFOLD], ["listeninghistory", inner("listeninghistory", "4"), LHREL80], ["listeninghistory", inner("listeninghistory", "5"), LHAUDIO], ["pitchforkreviews", inner("pitchforkreviews", "0"), PFFEED], ["pitchforkreviews", top("pitchforkreviews"), { item_loop: PFFEED.item_loop.slice(0, 5) }],
    ["listenbrainzfreshreleases", top("listenbrainzfreshreleases"), LBTOP], ["listenbrainzfreshreleases", folder("listenbrainzfreshreleases", 0), LBTOP],
    ["listenbrainzfreshreleases", folder("listenbrainzfreshreleases", 2), LBTOP], ["listenbrainzfreshreleases", folder("listenbrainzfreshreleases", 1), LBTOP], ["listenbrainzfreshreleases", inner("listenbrainzfreshreleases", "1"), LBFORYOU],
    ["listenbrainzfreshreleases", inner("listenbrainzfreshreleases", "1.6"), LBDETAIL], ["listenbrainzfreshreleases", inner("listenbrainzfreshreleases", "2"), LBLISTS], ["listenbrainzfreshreleases", { cmd: ["listenbrainzfreshreleases", "items"], params: { lbf_x: 1 } }, LBDETAIL],
    ["qobuz", top("qobuz"), LLTOP], ["listenlater", { ...top("listenlater"), menu: true }, LLTOP]];
  for (const [tag, act, r] of CASES) for (const [start, count] of [[0, 100], [1, 2]]) {
    const h = hooks.reshape(tag, act, start, count);
    const js = h ? JSON.parse(JSON.stringify({ send: h.send, start: h.start, count: h.count, after: h.after(JSON.parse(JSON.stringify(r))) })) : null;
    assert.deepEqual(perl([{ module: "MppHooks", fn: "_reshape", args: [tag, act, start, count, r] }])[0], js, "reshape " + tag + " " + JSON.stringify(act.params) + start);
  }
  for (const [tag, items] of [["listenlater", LLTOP.item_loop], ["listeninghistory", LHREL.item_loop.concat(LHENT.item_loop)], ["pitchforkreviews", PFFEED.item_loop],
    ["listenbrainzfreshreleases", LBFORYOU.item_loop.concat(LBDETAIL.item_loop)], ["qobuz", [{ type: "playlist", text: "Debut EP\nSomeone New" }, { type: "playlist", presetParams: { favorites_url: "qobuz://album:0060253" } }]]]) {
    assert.deepEqual(perl([{ module: "MppHooks", fn: "_albumFor", args: [index.records, tag, items] }])[0], items.map((it) => { const r = hooks.albumFor(tag, it); return r ? r.offset : null; }), "album " + tag);
  }
});

test("Listen Later's add words are the same: a library album by its id, a streaming album by its id or its names", () => {
  const LL = require("./listenlater");
  const RECS = [{ id: 12, title: "Kid A", subtitle: "Radiohead", artist: "Radiohead", year: 2000 }, { id: "7", partIds: ["9", "10"], origTitle: " Mezzanine ", origArtist: "Massive Attack", title: "Two In One" },
    { id: "x1", title: "Bad id" }, { id: null, partIds: [] }, { id: "3", title: "", artist: "", year: 0 }, { id: 0, title: "Zero", year: "1999" }];
  for (const list of ["later", "wishlist"]) assert.deepEqual(perl(RECS.map((r) => ({ module: "MppLater", fn: "addWords", args: [r, list] }))), RECS.map((r) => LL.addWords(r, list)), "library " + list);
  const SVC = [{ source: "qobuz", albumid: "0060253", artist: "Radiohead", album: "In Rainbows", year: 2007 }, { source: "tidal", albumid: "a b", artist: " X ", album: "Y" },
    { source: "Spotify", artist: "A", album: "B" }, { source: "deezer", artist: "", album: "B" }, { source: "spotify", albumid: 77, artist: "A", album: "B", year: "" }];
  for (const list of ["later", "wishlist", "other", null]) assert.deepEqual(perl(SVC.map((o) => ({ module: "MppLater", fn: "serviceWords", args: [o, list] }))), SVC.map((o) => LL.serviceWords(o, /** @type {any} */ (list))), "service " + list);
});

test("Home's Listen Later tiles are the same: the library's once, the plugin's own rows for the rest, the others counted", () => {
  const LL = require("./listenlater");
  const ROWS = [{ type: "playlist", text: "Jimi Hendrix \u2013 Both Sides of the Sky (2018)" }, { type: "playlist", text: "Somebody \u2013 Only On Qobuz (2024)", image: "plugins/ListenLater/html/images/x.png" },
    { type: "playlist", text: "Jimi Hendrix \u2013 Both Sides of the Sky (2018)" }, { type: "audio", text: "A song" }, { type: "playlist", name: "No dash here\nsecond" },
    { type: "playlist", text: "Twice \u2013 Same" }, { type: "playlist", text: "Twice \u2013 Same" }, { type: "playlist", text: "Gone \u2013 Missing" }, null];
  const TILES = [{ offset: 5, title: "Both Sides of the Sky" }, null, { offset: 5, title: "Both Sides of the Sky" }, null, null, null, null, null, null];
  const FOLDER = [{ title: "Both Sides of the Sky", subtitle: "Jimi Hendrix", go: "t1", album: { offset: 5 } }, { title: "Only On Qobuz", subtitle: "Somebody", go: "t2", image_key: "url-abc" },
    { title: "No dash here", subtitle: null, go: "t3", image_path: "/music/0a1b2c3d/cover_300x300_o.jpg" }, { title: "Same", subtitle: "Twice", go: "t4" },
    { title: "Same", subtitle: "Twice", go: "t5", image_path: "/plugins/x.png" }, { title: "Missing", subtitle: "Gone", go: "" }];
  for (const folder of [FOLDER, []]) assert.deepEqual(perl([{ module: "MppLater", fn: "homeTiles", args: [ROWS, TILES, folder] }])[0], LL.homeTiles(ROWS, TILES, folder), "home tiles " + folder.length);
});

test("Listen Later's words for an app's album are the same: the library's, else its service by id or names", () => {
  const LL = require("./listenlater");
  const ART = ["url-" + Buffer.from("https://resources.tidal.com/i/1.jpg").toString("base64url"), "url-" + Buffer.from("https://x/a b").toString("base64url"), "url-" + Buffer.from("https://x/\u00e9.jpg").toString("base64url"),
    "url-" + Buffer.from("ftp://x/y").toString("base64url"), "url-!!", "0a0b0c0d", "812", "-3", "art-abc", "", null];
  const PICS = ART.map((k) => ({ image_key: k })).concat([{ image_path: "/music/0a0b0c0d/cover" }, { image_path: "imageproxy/x/image.jpg" }, { image_path: "/plugins/x.png" }, { image_path: "/imageproxy/a b" },
    { image_path: "/music/12/cover\n" }, { image_key: 5 }, null, { image_key: "url-" + Buffer.from("https://x/" + "a".repeat(2100)).toString("base64url") }]);
  assert.deepEqual(perl(PICS.map((b) => ({ module: "MppLater", fn: "artworkOf", args: [b] }))), PICS.map((b) => LL.artworkOf(/** @type {any} */ (b))), "artwork");
  const REC = { id: 812, title: "Both Sides of the Sky", artist: "Jimi Hendrix", year: 2018, image_key: "0a0b0c0d" };
  const B = [{ artist: "Carl Orff", album: "Carmina Burana", url: "tidal://album:4711", year: 2015 }, { artist: " Carl Orff ", album: "Carmina (Hi-Res)", service: "qobuz" },
    { artist: "A", album: "B", service: "TIDAL", url: "wimp://album:9" }, { artist: "A", album: "B", url: "spotty://album:x_1-2" }, { artist: "A", album: "B" }, { artist: "", album: "B", service: "qobuz" },
    { album: "B" }, null, { artist: "A", album: "B", service: "deezer", url: "deezer://playlist:3" },
    { artist: "Orgy", album: "Candyass [E]", url: "tidal://album:77", image_key: ART[0] }, { artist: "A", album: "B", service: "qobuz", image_path: "/imageproxy/https%3A%2F%2Fx%2Fy.jpg/image.jpg" },
    { artist: "A", album: "B", service: "qobuz", image_key: "1234", image_path: "/plugins/x.png" }];
  for (const list of ["later", "wishlist"]) for (const rec of [null, REC]) assert.deepEqual(perl(B.map((b) => ({ module: "MppLater", fn: "albumWords", args: [b, list, rec] }))),
    B.map((b) => LL.albumWords(/** @type {any} */ (b), /** @type {any} */ (list), rec)), "album words " + list + (rec ? " library" : ""));
});

test("the one search finds a service's artists the same (item 99): by their rows, or every one-line row in a folder pictured Artists", () => {
  const AS = require("./appsearch");
  const ROWS = [{ kind: "node", title: "Carl Orff", go: "a", image_key: "url-a" }, { kind: "node", title: "No photo", go: "b", image_path: "/x/artists.png" },
    { kind: "node", title: "Album", subtitle: "Artist", go: "c", image_key: "k" }, { kind: "playable", title: "Pl", go: "d", url: "tidal://playlist:1", image_key: "k" },
    { kind: "node", title: "Sym", go: "e", symbol: "later", image_key: "k" }, { kind: "playable", title: "Song" }, { kind: "node", title: "Line", go: "f", line: true, image_key: "k" },
    { kind: "playable", title: "Page", go: "g", album_page: true, image_key: "k" }, { kind: "node", title: "Lib", go: "h", album: { offset: 3 }, image_key: "k" }];
  assert.deepEqual(perl(ROWS.map((r) => ({ module: "AppSearch", fn: "isArtist", args: [r] }))), ROWS.map((r) => (AS.isArtist(r) ? 1 : 0)), "isArtist");
  const SETS = [ROWS, ROWS.slice(0, 2), [ROWS[0], ROWS[0], ROWS[2]], [ROWS[0], ROWS[2], ROWS[3]], [], Array.from({ length: 15 }, (_, i) => ({ ...ROWS[0], title: "A" + i }))];
  for (const by of [false, true]) assert.deepEqual(perl(SETS.map((rows) => ({ module: "AppSearch", fn: "artistsOf", args: [rows, by ? 1 : 0] }))), SETS.map((rows) => AS.artistsOf(rows, by)), "artistsOf " + by);
});

test("a Qobuz search row's id is found the same (item 102): its title without the plugin's marks, an artist it names, its year, Hi-Res", () => {
  const SL = require("./streaminglib");
  const ALBUMS = [{ id: "a1", title: "Carmina Burana", artist: "Marin Alsop", year: "2008", hires: "0" }, { id: "a3", title: "Carl Orff : Carmina Burana", artist: "Gundula Janowitz", year: "1995", hires: "0" },
    { id: "a4", title: "Carl Orff : Carmina Burana", artist: "Gundula Janowitz", year: "1995", hires: "1" }, { id: 7, title: "Kid A", version: "Remastered", artist: "Radiohead", year: "", hires: 1 },
    { id: "", title: "X", artist: "Y" }, null, { id: "é", title: "Électricité", artist: "Björk", hires: "0" }];
  const CASES = [["Carl Orff : Carmina Burana (Hi-Res)", "Gundula Janowitz, Gerhard Stolze (1995)"], ["Carl Orff : Carmina Burana", "Gundula Janowitz (1995)"], ["Carmina Burana", "Kristjan Järvi"],
    ["Kid A (Remastered) [E] (Hi-Res)", "Radiohead"], ["X", "Y"], ["ÉLECTRICITÉ [AI]", "Björk & Someone"], ["", "A"], ["Carl Orff : Carmina Burana", "Gundula Janowitz / Eugen Jochum; Chor"]];
  assert.deepEqual(perl(CASES.map(([t, a]) => ({ module: "StreamingLib", fn: "qobuzIdOf", args: [ALBUMS, t, a] }))), CASES.map(([t, a]) => SL.qobuzIdOf(ALBUMS, t, a)), "qobuzIdOf");
  assert.deepEqual(perl(CASES.map(([t, a]) => ({ module: "StreamingLib", fn: "qobuzTerm", args: [t, a] }))), CASES.map(([t, a]) => SL.qobuzTerm(t, a)), "qobuzTerm");
  assert.deepEqual(perl(CASES.map(([t]) => ({ module: "StreamingLib", fn: "cleanTitle", args: [t] }))), CASES.map(([t]) => { const c = SL.cleanTitle(t); return { title: c.title, hires: c.hires ? 1 : 0 }; }), "cleanTitle");
});

test("the one search reads rows the same: what opens, what is an album, an answer that is mostly albums, the Search word", () => {
  const AS = require("./appsearch");
  const ROWS = [{ kind: "node", go: "t1", title: "Albums" }, { kind: "playable", go: "t2", album_page: true }, { kind: "playable", go: "t3", album: { offset: 4 } },
    { kind: "playable", album_page: true, line: true }, { kind: "node", go: "" }, { kind: "search", search: "t4" }, { kind: "playable", album: { offset: "4" } },
    { kind: "playable", album: { offset: 1.5 } }, { kind: "text" },
    { kind: "playable", go: "t5", album_page: true, url: "tidal://playlist:abc-1" }, { kind: "playable", go: "t6", album_page: true, url: "tidal://album:123" }];   // item 80
  const SETS = [ROWS, ROWS.slice(1, 3), [ROWS[1], ROWS[0]], [ROWS[1], ROWS[0], ROWS[8]], [ROWS[3]], [], [ROWS[1], ROWS[3], ROWS[0], ROWS[4], ROWS[2]], [ROWS[9], ROWS[9], ROWS[10]], [ROWS[10], ROWS[0]]];
  const js = (rows) => ({ opens: rows.map((r) => (AS.opens(r) ? 1 : 0)), albums: rows.map((r) => (AS.isAlbum(r) ? 1 : 0)), mostly: AS.mostlyAlbums(rows) ? 1 : 0 });
  assert.deepEqual(perl(SETS.map((rows) => ({ module: "AppSearch", fn: "_pure", args: [rows] }))), SETS.map(js), "rows");
  const WORDS = ["Search", "New search", "SUCHE", "Recherche", "Zoeken", "Cerca", "Busca", "Sök", "SØK", "Haku", "Searching", "Browse", "", "Søg", "SÖK"];
  assert.deepEqual(perl(WORDS.map((w) => ({ module: "AppSearch", fn: "isSearchWord", args: [w] }))), WORDS.map((w) => (AS.SEARCH_WORD.test(w) ? 1 : 0)), "the word");
});

test("Home's ListenBrainz rows pick the same tiles: For You by its name, this week by its picture, All Releases standing in", () => {
  const LB = require("./lbforyou");
  const ROWS = [{ kind: "node", go: "t1", title: "For You" }, { kind: "node", go: "", title: "For You" }, { kind: "playable", go: "t2", title: "For You" },
    { kind: "node", go: "t3", image_path: "/plugins/LBF/html/images/allrel-this-week.png" }, { kind: "node", go: "t4", title: "All Releases" }, { kind: "node", go: "t5", title: "for you" }, { kind: "node", go: "t7", image_path: "/x/allrel-last-week.png" },
    { kind: "text", title: "x" }, { kind: "playable", go: "t6", line: true }, { kind: "playable", album: { offset: 1 } }, { kind: "playable" },
    ...Array.from({ length: 45 }, (_, i) => ({ kind: "playable", go: "r" + i }))];
  for (const which of ["lbforyou", "lbnew"]) {
    const feed = /** @type {any} */ (LB.FEEDS)[which];
    assert.deepEqual(perl([{ module: "ApiLbForYou", fn: "_pure", args: [which, ROWS] }])[0], {
      feed: ROWS.map((r) => (feed.is(r) ? 1 : 0)), stand: ROWS.map((r) => (feed.stand && feed.stand(r) ? 1 : 0)),
      tiles: ROWS.filter((r) => !r.line && r.kind !== "text" && (r.go || r.album)).slice(0, 40) }, which);
  }
});

test("the Qobuz plugin's menus read the same: search node and input, categories, albums, browse, an album's tracks and favourite, the favourites", () => {
  const QM = require("./qobuzmenu");
  const base = { actions: { go: { cmd: ["qobuz", "items"], params: { menu: "qobuz" }, itemsParams: "params" }, play: { cmd: ["qobuz", "playlist", "play"], params: { menu: "qobuz" }, itemsParams: "params" },
    add: { cmd: ["qobuz", "playlist", "add"], params: { menu: "qobuz" }, itemsParams: "params" } } };
  const ROOT = { base, item_loop: [{ text: "Search", type: "search", actions: { go: { cmd: ["qobuz", "items"], params: { item_id: "0" } } } },
    { text: "Favorite Playlists", params: { item_id: "2" } }, { text: "My Favorites", type: "link", params: { item_id: "1" } }, { text: "New Releases", params: { item_id: "3" } },
    { text: "Genres", params: { item_id: "4" }, icon: "x.png", addAction: "go" }] };
  const INPUT = { base, item_loop: [{ text: "New search", type: "search", input: { title: "Search" }, actions: { go: { cmd: ["qobuz", "items"], params: { search: "__TAGGEDINPUT__", item_id: "0.0", menu: "qobuz" } } } }] };
  const CATS = { base, item_loop: [{ text: "Artists", params: { item_id: "0.0.0" } }, { text: "Releases", params: { item_id: "0.0.1" }, icon: "html/images/albums.png" },
    { text: "Songs", params: { item_id: "0.0.2" } }, { text: "Playlists", params: { item_id: "0.0.3" } }] };
  const ALBUMS = { base, count: "3", title: "My Favorite Releases", item_loop: [
    { text: "In Rainbows\nRadiohead (2007)", type: "playlist", icon: "/imageproxy/https%3A%2F%2Fx.jpg/image.jpg", params: { item_id: "0.0.1.0", isContextMenu: 1, touchToPlay: 1, menu: "row" } },
    { text: "Kid A\nRadiohead (2000)", type: "playlist", image: "https://y.jpg", params: { item_id: "0.0.1.1" }, url: "qobuz://album/0060253780968" },
    { text: "Massive Attack – Mezzanine", type: "audio", artwork_url: "z.jpg", params: { item_id: "0.0.1.2" }, actions: { play: { cmd: ["qobuz", "playlist", "play"], itemsParams: "commonParams" } }, commonParams: { x: 1 } },
    { line1: "L1", line2: 7, type: "playlist", params: { item_id: "9" } }, { text: "A link", type: "link", params: { item_id: "8" } }, { text: "Bare", play_index: 0 }] };
  const ALBUM = { base, item_loop: [{ text: "Add to favorites", params: { item_id: "a.0" } }, { text: "15 Step\nRadiohead - In Rainbows", type: "audio", goAction: "play", duration: "237.5", params: { item_id: "a.1" } },
    { text: "Bodysnatchers\nRadiohead", type: "audio", duration: 0, params: { item_id: "a.2" } }, { text: "\nNo Title - X", type: "audio", params: { item_id: "a.5" } }, { text: "Artist", type: "link", params: { item_id: "a.3" } }, { text: "Genre: Rock", type: "text" },
    { text: "Credits", addAction: "go", params: { item_id: "a.4" } }, { text: "x", action: "none" }, { text: "Search again", type: "search" }] };
  const CATS2 = { base, item_loop: [{ text: "Album artists", params: { item_id: "c.0" } }, { text: "Neu", icon: "html/images/albums.png", params: { item_id: "c.1" } }] };
  const MIXED = { base, item_loop: [{ text: "Releases", params: { item_id: "m.0" } }, { text: "One\nTwo", type: "playlist", params: { item_id: "m.1" } }] };
  const REMOVE = { item_loop: [{ text: "Remove from favorites", actions: { do: { cmd: ["qobuz", "fav", "remove"], params: { id: 1 } } } }] };
  const REAUTH = { item_loop: [{ type: "search", input: 1 }], window: { textarea: "Please remove and add your account" } };
  const ANS = [ROOT, INPUT, CATS, CATS2, MIXED, ALBUMS, ALBUM, REMOVE, REAUTH, { item_loop: [] }, null, { window: { textarea: "Token expired" } }];
  const call = (fn, args) => perl([{ module: "QobuzMenu", fn, args }])[0];
  const plain = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v));
  for (const r of ANS) {
    for (const fn of ["searchNodeId", "albumsCategoryId", "searchAlbums", "albumTracks", "favouriteRow", "favouritesNodeId", "qobuzNotice"]) {
      assert.deepEqual(call(fn, [r]), plain(/** @type {any} */ (QM)[fn](r)), fn + " " + JSON.stringify(r).slice(0, 40));
    }
    assert.deepEqual(call("searchRun", [r, "Björk"]), plain(QM.searchRun(r, "Björk")), "searchRun");
    assert.deepEqual(call("browseShape", [r, 5]), plain(QM.browseShape(r, 5)), "browse");
    if (r && r.item_loop) assert.deepEqual(call("favouriteAlbums", [r.base, r.item_loop]), plain(QM.favouriteAlbums(r.base, r.item_loop)), "favourites");
  }
  const ROWS = ALBUMS.item_loop.concat(ROOT.item_loop, CATS.item_loop, [{ id: 12345 }, { id: 123 }, { album_id: "qobuz:album:0060253" }, { actions: { play: { params: { item_id: "album_77777" } } } }, { text: "One - Two - Three" }, { text: "A – B" }]);
  for (const fn of ["qLabel", "qobuzTitleArtist", "isAlbumRow", "isAlbumCategory"]) {
    assert.deepEqual(perl(ROWS.map((it) => ({ module: "QobuzMenu", fn, args: [it] }))), ROWS.map((it) => { const v = /** @type {any} */ (QM)[fn](it); return typeof v === "boolean" ? (v ? 1 : 0) : plain(v); }), fn);
  }
  assert.deepEqual(perl(["My Favorites", "Colorful Favorite", null, ""].map((s) => ({ module: "QobuzMenu", fn: "britishise", args: [s] }))), ["My Favorites", "Colorful Favorite", null, ""].map(QM.britishise), "britishise");
  assert.deepEqual(call("paramArgs", [{ b: 2, a: "x", c: null }]), QM.paramArgs({ b: 2, a: "x", c: null }).sort(), "paramArgs");
  const FK = [["In Rainbows (Hi-Res)", "Radiohead (2007)"], ["* Kid A [E]", "RADIOHEAD"], ["Björk's Début", "Björk"], [null, undefined], ["Promises\u00a0(2021)", "Floating Points"], ["A", "B (1999) x"], ["Me and Armini", "Emil\u00edana Torrini"], ["Me and Armini", "Emiliana Torrini (2008)"]];
  assert.deepEqual(perl(FK.map((a) => ({ module: "QobuzMenu", fn: "favKey", args: a }))), FK.map(([t, a]) => QM.favKey(t, a)), "favKey");
  // accents off (item 139): a pick's "Emilíana Torrini" is Qobuz's favourite "Emiliana Torrini"
  assert.equal(QM.favKey("Me and Armini", "Emil\u00edana Torrini"), QM.favKey("Me and Armini", "Emiliana Torrini (2008)"), "favKey folds accents");
  const QL = require("./qobuzlibrary");
  const recs = [{ id: "1", offset: 0, title: "In Rainbows", subtitle: "Radiohead", image_key: "c1" }, { id: "2", offset: 1, title: "Kid A", subtitle: "Radiohead" }];
  const ix = search.makeIndex(); search.loadRecords(ix, recs);
  const byName = (t, a) => require("./browse").findAlbumByName(ix, t, a);
  const IL = [["In Rainbows (Hi-Res)", "Radiohead (2007)"], ["Kid A", "Radiohead"], ["Nope", "X (1999)"], ["", "Radiohead (2000)"], ["Kid A", null]];
  assert.deepEqual(perl(IL.map(([t, l]) => ({ module: "QobuzMenu", fn: "_inLibrary", args: [ix.records, t, l] }))), IL.map(([t, l]) => plain(QL.inLibrary(t, l, byName))), "inLibrary");
});

test("a streaming album in its service's library is named the same: by offset, tidal url, Qobuz token or names; a Qobuz search row matched the same", () => {
  const SL = require("./streaminglib");
  const recs = [{ offset: 0, extid: "tidal:album:123", title: "In Rainbows", subtitle: "Radiohead" }, { offset: 1, extid: "WIMP:album:9-x", origTitle: "Kid A", origArtist: "Radiohead", title: "Kid A (edit)" },
    { offset: 2, extid: "qobuz:album:0060253", title: "Mezzanine", artist: "Massive Attack" }, { offset: 3, title: "Local", subtitle: "Someone" }, { offset: 4, extid: "qobuz:album:a-b", title: "X" }];
  const record = (o) => recs.find((r) => r.offset === o) || null;
  const QS = [{ offset: 0 }, { offset: "1" }, { offset: 2 }, { offset: 3 }, { offset: 9 }, { offset: "" , url: "tidal://album:77", title: "T", artist: "A" }, { offset: null, token: "tok", title: 5 },
    { url: "qobuz://album/1", title: "T", artist: "A" }, { url: "qobuz://album/1", title: "T" }, { service: "qobuz", title: "T", artist: "A" }, { service: "tidal", title: "T", artist: "A" }, {}, null,
    { offset: 4 }, { offset: 1.5 }, { offset: "x" }, { url: "TIDAL://album:a_b-c?x" }];
  assert.deepEqual(perl(QS.map((q) => ({ module: "StreamingLib", fn: "_identify", args: [q, recs] }))), QS.map((q) => SL.identify(q, record)), "identify");
  const rows = [{ title: "In Rainbows (Hi-Res)", artist: "Radiohead (2007)" }, { title: "In Rainbows", artist: "Radiohead Tribute (2008)" }, { title: "* Kid A [E]", artist: "RADIOHEAD" }, { title: "Mezzanine", artist: "Massive Attack" }];
  const smart = require("./smartsources").makeSmartSources({ artistKey: search.artistKey, normalize: search.normalize, bareTitle: require("./qobuzlibrary").bareTitle,
    log: { debug() {} }, qobuz: { search: async () => rows, rowArtist: (s) => String(s || "").replace(/\s*\(\d{4}\)\s*$/, "").trim() } });
  const ASK = [["Radiohead", "In Rainbows"], ["Radiohead", "Kid A"], ["radiohead", "kid a (hi-res)"], ["Massive Attack", "Mezzanine (Deluxe)"], ["Björk", "Debut"]];
  return Promise.all(ASK.map(([a, t]) => smart.find("p", a, t, "qobuz").then((h) => (h ? h.row.title : null)))).then((js) => {
    assert.deepEqual(perl(ASK.map(([a, t]) => ({ module: "StreamingLib", fn: "_match", args: [rows, a, t] }))), js, "find");
  });
});

test("an artist's albums on the services and an album's versions are chosen the same: what the artist page adds, its heading, the credits, the editions and Mandarin's rule", () => {
  const D = require("./discography");
  const f = { artistKey: search.artistKey, normalize: search.normalize, bareTitle: require("./qobuzlibrary").bareTitle };
  const rows = [
    { title: "Kid A", subtitle: "Radiohead (2000)", year: 2000, service: "qobuz", album_page: "t1" },
    { title: "Kid A (Deluxe Edition)", subtitle: "Radiohead", year: 2021, service: "qobuz", album_page: "t2" },
    { title: "Kid A Mnesia [2021 Remaster]", subtitle: "Radiohead", year: "2021", service: "tidal", album_page: "t3" },
    { title: "Amnesiac (Hi-Res)", subtitle: "Radiohead", year: 2001, service: "tidal", album_page: "t4" },
    { title: "Amnesiac", subtitle: "Radiohead", year: 2001, service: "qobuz", album_page: "t5" },
    { title: "OK Computer", subtitle: "Radiohead", service: "deezer", album: { offset: 3 } },
    { title: "Pablo Honey", subtitle: "Radiohead", service: "spotty", album_offset: 4 },
    { title: "The Bends", subtitle: "Radiohead", year: 1995, service: "deezer", album_page: "t6", image_key: "b1" },
    { title: "The Bends", subtitle: "Radiohead", year: 1995, service: "deezer", album_page: "t7", image_key: "b1" },
    { title: "", subtitle: "Radiohead", year: 1990, service: "qobuz", album_page: "t8" },
    { title: "Hail to the Thief (Live)", subtitle: "Thom Yorke & Radiohead feat. X", year: 2003, service: "other", album_page: "t9" },
    { title: "Kid A", subtitle: "Radiohead Tribute", year: 2000, service: "qobuz", album_page: "t10" },
    { title: "Kid A", subtitle: "Radiohead", year: 2009, service: "tidal", album_page: "t11" },
    { title: "Kid A", subtitle: "Radiohead", line: 1 },
  ];
  for (const owned of [[], ["kid a"], ["amnesiac", "the bends", "kid a mnesia"]])
    assert.deepEqual(perl([{ module: "Discography", fn: "_missing", args: [rows, owned] }])[0], D.missing(rows, new Set(owned), f), "missing " + owned);
  for (const set of [rows, rows.slice(2, 4), [], [{ service: "spotty" }, { service: "x" }, { service: "deezer" }, { service: "qobuz" }]])
    assert.deepEqual(perl([{ module: "Discography", fn: "heading", args: [set] }])[0], D.heading(set), "heading");
  const CR = [["Radiohead", "Radiohead"], ["Thom Yorke & Radiohead feat. X", "Radiohead"], ["Radiohead", "Thom Yorke, Radiohead"], ["Radiohead Tribute", "Radiohead"],
    ["A featuring B", "B"], ["Afeat B", "B"], ["Swith", "S"], ["A with B", "B"], ["A ft. B", "B"], ["A / B; C + D", "D"], ["", ""], ["P!nk", "Pink"], ["Björk", "bjork"]];
  assert.deepEqual(perl([{ module: "Discography", fn: "_credits", args: [CR] }])[0], CR.map(([s, a]) => (D.credits(s, a, f) ? 1 : 0)), "credits");
  for (const [artist, title] of [["Radiohead", "Kid A"], ["Radiohead", "Kid A (2000)"], ["Thom Yorke", "Hail to the Thief"], ["Radiohead", "Amnesiac [E]"]])
    assert.deepEqual(perl([{ module: "Discography", fn: "_editionRows", args: [rows, artist, title] }])[0], D.editionRows(rows, artist, D.baseOf(title, f.bareTitle).base && search.normalize(D.baseOf(title, f.bareTitle).base), f).map((r) => r.title), "editions " + title);
  // versions: the library's copies and the services' editions
  const recs = [{ offset: 0, title: "Kid A", subtitle: "Radiohead", year: 2000 }, { offset: 1, title: "Kid A (Deluxe Edition)", subtitle: "Radiohead", year: "2021", extid: "qobuz:album:9", versionOf: 0 },
    { offset: 2, title: "Kid A", subtitle: "Radiohead", year: 2000, extid: "tidal:album:5", versionOf: 0 }, { offset: 3, title: "OK Computer", subtitle: "Radiohead", extid: "wimp:album:1" }];
  const svc = [
    { title: "Kid A", subtitle: "Radiohead", year: 2000, service: "qobuz", album_page: "a", image_key: "k1" },
    { title: "Kid A", subtitle: "Radiohead", year: 2000, service: "tidal", album_page: "b" },
    { title: "Kid A", subtitle: "Radiohead", year: 2000, service: "deezer", album_offset: 2 },
    { title: "Kid A", subtitle: "Radiohead", year: 2000, service: "tidal", album: { offset: 2 } },
    { title: "Kid A (Hi-Res)", subtitle: "Radiohead", year: 2000, service: "qobuz", album_page: "c", image_key: "k1" },
    { title: "Kid A", subtitle: "Radiohead", year: 2009, service: "qobuz", album_page: "d" },
    { title: "Kid A [2021 Remaster]", subtitle: "Radiohead", year: 2021, service: "qobuz", album_page: "e" },
    { title: "Kid A", subtitle: "Radiohead", service: "deezer", album_page: "f" },
    { title: "Kid A", subtitle: "Radiohead", year: "2001", service: "spotty", album_page: "g", extra: { x: [1, "2"] } },
    { title: "Kid A", subtitle: "Radiohead", year: 2000, service: "deezer", album_page: "h", image_key: "d1" },   // the same but its picture: another copy
    { title: "Kid A", subtitle: "Radiohead", year: 2000, service: "deezer", album_page: "i", image_key: "d2" },
    // item 80: by the album's id when both say one — the library's TIDAL import (5) out, another TIDAL release of it in
    { title: "Kid A", subtitle: "Radiohead", service: "tidal", album_page: "j", url: "tidal://album:5" },
    { title: "Kid A", subtitle: "Radiohead", service: "tidal", album_page: "k", url: "tidal://album:77", image_key: "t77" },
    { title: "Kid A", subtitle: "Radiohead", service: "tidal", album: { offset: 2 }, url: "tidal://album:78", image_key: "t78" },
  ];
  const out = (r) => ({ title: r.title, offset: r.offset });
  for (const [at, own, list] of [[0, [0, 1, 2], svc], [1, [0, 1, 2], svc], [2, [0, 1, 2], svc.slice(0, 3)], [3, [3], svc], [0, [0], []], [3, [], svc.slice(5)]]) {
    const ownRecs = own.map((o) => recs[o]);
    const rec = ownRecs.find((r) => r.offset === at) || recs[at];
    const js = D.versionsOf(rec, ownRecs, list, f, out, (o) => recs.find((r) => r.offset === o) || null);
    assert.deepEqual(perl([{ module: "Discography", fn: "_versionsOf", args: [recs[at], ownRecs, list, recs] }])[0], JSON.parse(JSON.stringify(js)), "versions of " + at + " / " + own);
  }
  const J = [[recs[0], recs[1]], [recs[1], recs[0]], [{ title: "Kid A", year: 2009 }, recs[0]], [{ title: "Kid A", year: "2001" }, recs[0]], [{ title: "Kid A" }, recs[0]], [{ title: "Kid A", year: 1999 }, { title: "Kid A", year: "x" }], [{ title: "Kid A", year: 2002 }, recs[0]]];
  assert.deepEqual(perl(J.map(([a, r]) => ({ module: "Discography", fn: "joins", args: [a, r] }))), J.map(([a, r]) => (D.joins(a, r, f) ? 1 : 0)), "joins");
});

test("covers are found at the same address on Lyrion, and a Pitchfork review card's album is matched the same", () => {
  const CP = require("./coverpath"), RM = require("./reviewmatch");
  const b64 = (s) => "url-" + Buffer.from(s, "utf8").toString("base64url");
  const IDS = ["abc123ef", "", null, "url-", b64("https://x.y/a b.jpg?q=1&r=é"), b64("https://static.qobuz.com/images/covers/ab/cd/x_600.jpg"), b64("http://h/ü/(x)!~*'"), "url-%%%",
    "art-0123456789abcdef0123", 42, "-12345"];
  const SIZES = [400, 64, 1200, 31.5, 2500, 300.5, 99.4];
  const cases = []; for (const id of IDS) for (const s of SIZES) cases.push([id, s]);
  assert.deepEqual(perl(cases.map(([id, s]) => ({ module: "ApiImages", fn: "coverPath", args: [id, s] }))), cases.map(([id, s]) => CP.coverPath(id, s)), "coverPath");
  const SZ = ["400", "64", "12", "5000", "300px", " 250", "-5", "", "0", "1e3", "+90", "abc", null, 777];
  assert.deepEqual(perl(SZ.map((s) => ({ module: "ApiImages", fn: "imageSize", args: [s] }))), SZ.map((s) => { const n = CP.imageSize(s); return Number.isNaN(n) ? null : n; }), "imageSize");
  // NaN reaches Lyrion as NaN, as the server sends it
  assert.deepEqual(perl([{ module: "ApiImages", fn: "coverPath", args: ["abc", null] }])[0], CP.coverPath("abc", CP.imageSize("abc")), "NaN size");
  const URLS = ["https://pitchfork.com/reviews/albums/radiohead-kid-a/", "https://PITCHFORK.com/reviews/albums/x", "http://pitchfork.com:8080/reviews/albums/y?z=1", "https://pitchfork.com/reviews/tracks/x",
    "https://www.pitchfork.com/reviews/albums/x", "https://evil.com/reviews/albums/x", "pitchfork.com/reviews/albums/x", "", null, "https://", "ftp://pitchfork.com/reviews/albums/x", "mailto:x@pitchfork.com",
    "  https://pitchfork.com/reviews/albums/z  "];
  assert.deepEqual(perl(URLS.map((u) => ({ module: "ApiReviews", fn: "reviewUrlProblem", args: [u] }))), URLS.map((u) => RM.reviewUrlProblem(u)), "review url");
  const recs = [{ id: "1", offset: 0, title: "Kid A", subtitle: "Radiohead", image_key: "c1" }, { id: "2", offset: 1, title: "Kid A Mnesia", subtitle: "Radiohead", image_key: "c2" },
    { id: "3", offset: 2, title: "In Rainbows (Disc 2)", subtitle: "Radiohead" }, { id: "4", offset: 3, title: "Mezzanine", subtitle: "Massive Attack", image_key: "m" }, { id: "5", offset: 4, title: "Björk", subtitle: "Björk" },
    { id: "6", offset: 5, title: "Kid", subtitle: "Kid A Band" }];   // found by its artist: the asked title runs on past this one
  const ix = search.makeIndex(); search.loadRecords(ix, recs);
  const ASK = [["Kid A", "Radiohead"], ["kid a mnesia", ""], ["In Rainbows", "Radiohead"], ["Mezzanine (Deluxe)", "Massive Attack"], ["Nope", "Nobody"], ["", "Radiohead"], ["!!!", "x"], ["Bjork", null], ["Kid", "Radiohead"], ["Mezzanine Live In Bristol", "Massive Attack"], ["Kid A Radiohead", "Radiohead"], ["Kid A Ba", ""]];
  assert.deepEqual(perl(ASK.map(([a, r]) => ({ module: "ApiReviews", fn: "_match", args: [recs, a, r] }))), ASK.map(([a, r]) => RM.matchLibraryAlbum(ix, a, r)), "match");
});

test("an artist's page and an album's About text read the same: the plugin's text made plain, its photos, the band members", () => {
  const AI = require("./albuminfo");
  const long = ("A sentence that goes on for a while. ").repeat(200);
  const TEXT = ["Tom &amp; Jerry &#x26;amp; &#38; &lt;b&gt; &hellip; &MDASH; &unknown; &#128512; &#x1F600; &#99999999; &#x110000; &copy",
    "<p>One</p><div>Two<br/>Three<br >Four</div><script>var x = '<p>';</script><style>p{}</style><h2>Head</h2><li>Item</li> <pre>keep</pre> <b>bold</b>",
    "  lots   of\t\tspace \n\n\n\n here  \n   and\tthere  ", "", null, 0, "0", " nbsp-edged ", "A&nbsp;B"];
  assert.deepEqual(perl(TEXT.map((t) => ({ module: "ArtistInfo", fn: "decodeEntities", args: [t] }))), TEXT.map((t) => AI.decodeEntities(t)), "entities");
  assert.deepEqual(perl(TEXT.map((t) => ({ module: "ArtistInfo", fn: "stripHtml", args: [t] }))), TEXT.map((t) => AI.stripHtml(t)), "stripHtml");
  const WRAP = ["A line that is wrapped\nat eighty characters\nand goes on.\n\nA new paragraph\nhere.", "No blank lines.\nA sentence ends here.\nthen this one wraps\nand ends.",
    "Quote ends:”\nnext", "Bracket)\nnext", "trailing spaces   \nnext", "\r\nWindows\r\nlines\r\n\r\nend", "", null, "one\n", "\n\nlead", "First sentence.\nSecond line\n\nNext paragraph."];
  assert.deepEqual(perl(WRAP.map((t) => ({ module: "ArtistInfo", fn: "unwrapLines", args: [t] }))), WRAP.map((t) => AI.unwrapLines(t)), "unwrap");
  const CLAMP = [long, "x".repeat(7000), "Short. ".repeat(10), "", "😀".repeat(3001) + ". tail", ("Word word. " + "y".repeat(3500) + " ").repeat(2), "x".repeat(2700) + ". " + "y".repeat(4000)];
  assert.deepEqual(perl(CLAMP.map((t) => ({ module: "ArtistInfo", fn: "clampText", args: [t] }))), CLAMP.map((t) => AI.clampText(t)), "clamp");
  const MAI = [{ biography: "<p>" + "Born in Oxford. ".repeat(5) + "</p>" }, { biography: "Too short." }, { text: "Fallback text that is long enough to count as a review here." },
    { albumreview: "", text: "" }, null, {}, { biography: 0 }, { biography: "😀".repeat(20) }, { biography: "😀".repeat(19) + "ab" }, { biography: "😀".repeat(19) + "a" }];
  for (const f of ["biography", "albumreview"])
    assert.deepEqual(perl(MAI.map((r) => ({ module: "ArtistInfo", fn: "maiText", args: [r, f] }))), MAI.map((r) => AI.maiText(r, f)), "maiText " + f);
  const PH = [{ url: "imageproxy/mai/artist/1/image.jpg", artist_image: "https://x.y/a.jpg", photo: "/music/12/cover.jpg" },
    { item_loop: [{ url: "/home/me/pic.jpg" }, { image: "HTML/images/a.png" }, null, { url: "https://x.y/a.jpg" }, { url: "plugins/x/y.png" }, { url: 5 }], url: "HTTP://CAPS.example/a.jpg" },
    null, {}, { url: "" }, { url: "ftp://x/y" }, { item_loop: "nope" }];
  assert.deepEqual(perl(PH.map((r) => ({ module: "ArtistInfo", fn: "maiPhotoUrls", args: [r] }))), PH.map((r) => AI.maiPhotoUrls(r)), "photos");
  const MB = [{ artists: [{ id: "a", score: 85 }, { id: "b", score: "95" }, { id: "c", score: 100 }] }, { artists: [{ id: "x", score: 89.9 }] }, {}, null, { artists: [null, { id: "z", score: 90 }] }];
  assert.deepEqual(perl(MB.map((q) => ({ module: "ArtistInfo", fn: "memberHit", args: [q] }))), MB.map((q) => AI.memberHit(q) || null), "memberHit");
  const REL = [{ relations: [{ type: "member of band", direction: "backward", artist: { name: "Thom" } }, { type: "member of band", direction: "forward", artist: { name: "Atoms" } },
    { type: "member of band", direction: "backward", artist: { name: "Thom" } }, { type: "collaboration", direction: "backward", artist: { name: "X" } }, { type: "member of band", artist: { name: "" } },
    null, { type: "member of band", direction: "backward" }, { type: "member of band", artist: { name: "No direction" } }] }, {}, null, { relations: "x" }];
  assert.deepEqual(perl(REL.map((f) => ({ module: "ArtistInfo", fn: "membersOf", args: [f] }))), REL.map((f) => AI.membersOf(f)), "members");
});

test("Pitchfork's score is found the same: the review's address, and what a page says (its text never kept)", () => {
  const PF = require("./pitchfork");
  const ASK = [["Kid A", "Radiohead"], ["OK Computer", "Radiohead feat. Someone"], ["In Rainbows", "Radiohead & Friends"], ["Mezzanine", "Massive Attack / Tricky"], ["Homogenic", "Björk"],
    ["Don't Stop", "The Who"], ["!!!", "X"], ["Title", ""], ["", "Artist"], [null, null], ["Sigur Rós – ( )", "Sigur Rós"], ["Rock’n’Roll", "Ryan Adams ft. X"], ["A  B--C", "D+E"], ["Song", "Artist featuring Guest"]];
  assert.deepEqual(perl(ASK.map(([t, a]) => ({ module: "Pitchfork", fn: "reviewAddress", args: [t, a] }))), ASK.map(([t, a]) => PF.reviewAddress(t, a)), "address");
  // an accented name keeps its letters, as Pitchfork's own addresses do (bjork-homogenic, sigur-ros-…), never "bj-rk"
  assert.equal(PF.reviewAddress("Homogenic", "Björk").url, "https://pitchfork.com/reviews/albums/bjork-homogenic/");
  assert.equal(PF.reviewAddress("Takk…", "Sigur Rós").url, "https://pitchfork.com/reviews/albums/sigur-ros-takk/");
  const page = (body, extra) => `<html><script type="application/ld+json">{"@type":"WebPage"}</script><script type='application/ld+json'>${JSON.stringify({ "@type": "Review", reviewBody: body })}</script>${extra}</html>`;
  const PAGES = [
    [page("<p>Radiohead&#8217;s fourth album &amp; more.</p>", '"musicRating": {"bestOf":0, "score": 9.1}, "isBestNewMusic": true'), "Radiohead"],
    [page("A record by somebody else entirely.", '"musicRating":{"score":7}'), "Radiohead"],
    [page("The Who were loud. Who knew.", '"musicRating":{"score":8.0},"isBestNewMusic":false'), "The Who"],
    [page("Björk sings.", ""), "Björk"],
    ['<html>"musicRating":{"score":6.5}</html>', "Anyone"],
    ["<html>nothing here</html>", "Anyone"],
    [page("", '"musicRating":{"score":"x"}'), "A"],
    ['<script type="application/ld+json">not json</script>"musicRating" : { "score" : 5.25 }', "A"],
    [page("Radiohead", ""), ""],
    [page("Who were loud, who knew.", '"musicRating":{"score":8.2}'), "The Who"],
    [page("Françoise Hardy sang.", '"musicRating":{"score":7.7}'), "Francoise Hardy"],
  ];
  assert.deepEqual(perl(PAGES.map(([h, a]) => ({ module: "Pitchfork", fn: "judgeReview", args: [h, a] }))), PAGES.map(([h, a]) => PF.judgeReview(h, a)), "judge");
});

test("an album's cover is found the same: the private-address guard, the store's keys, which release group and which iTunes album it is, Music & Artist Information's candidates", () => {
  const UG = require("./urlguard"), AA = require("./albumart");
  const f = { normalize: search.normalize, artistKey: search.artistKey };
  const IPS = ["8.8.8.8", "10.1.2.3", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.32.0.1", "192.168.1.1", "100.64.0.1", "100.128.0.1", "224.0.0.1", "0.1.2.3", "1.2.3", "256.1.1.1",
    "::1", "::", "fe80::1", "fe80::1%eth0", "fc00::1", "fd12::3", "2001:db8::1", "::ffff:10.0.0.1", "::ffff:8.8.8.8", "2606:4700:4700::1111", "1:2:3:4:5:6:7:8", "1:2:3:4:5:6:7::8", "1::2:3:4:5:6:7", "1::2::3", "gggg::1", "example.com", "", "01.2.3.4"];
  assert.deepEqual(perl(IPS.map((ip) => ({ module: "UrlGuard", fn: "ipIsPrivate", args: [ip] }))), IPS.map((ip) => (UG.ipIsPrivate(ip) ? 1 : 0)), "ipIsPrivate");
  const NAMES = [["Kid A", "Radiohead"], ["Kid A", ""], ["", "Radiohead"], [null, null], ["Homogenic", "Björk"]];
  assert.deepEqual(perl(NAMES.map(([t, a]) => ({ module: "Covers", fn: "albumKeyOf", args: [t, a] }))), NAMES.map(([t, a]) => AA.albumKeyOf(t, a, search.normalize)), "albumKey");
  const URLS = [["radiohead||kid a", "https://x.y/a.jpg"], ["björk||homogenic", "https://coverartarchive.org/release/ab c/front-1200"], ["", ""]];
  assert.deepEqual(perl(URLS.map(([k, u]) => ({ module: "Covers", fn: "artKeyFor", args: [k, u] }))), URLS.map(([k, u]) => AA.artKeyFor(k, u)), "artKey");
  for (const id of ["0b8c", "a b/c", "é"]) {
    assert.equal(perl([{ module: "Covers", fn: "caaReleaseUrl", args: [id] }])[0], AA.caaReleaseUrl(id));
    assert.equal(perl([{ module: "Covers", fn: "caaReleaseGroupUrl", args: [id] }])[0], AA.caaReleaseGroupUrl(id));
  }
  const RG = { "release-groups": [{ id: "low", score: 84, title: "Kid A", "artist-credit": [{ name: "Radiohead" }] }, { id: "other", score: 100, title: "Kid A Mnesia", "artist-credit": [{ name: "Radiohead" }] },
    { id: "tribute", score: 95, title: "Kid A", "artist-credit": [{ artist: { name: "The String Quartet" } }] }, { id: "hit", score: "90", title: "Kid A", "artist-credit": [{ name: "Radio" }, { artist: { name: "head" } }] },
    { id: "", score: 100, title: "Kid A", "artist-credit": [{ name: "Radiohead" }] }] };
  const ASK = [["Kid A", "Radiohead"], ["Kid A", "Radiohead feat. X"], ["Kid A", "head"], ["kid a", "RADIOHEAD"], ["Amnesiac", "Radiohead"], ["Kid A", ""]];
  for (const j of [RG, {}, null, { "release-groups": [{ id: "x", score: 99, title: "Kid A", "artist-credit": [{ name: "P!nk" }] }] }])
    assert.deepEqual(perl(ASK.map(([t, a]) => ({ module: "Covers", fn: "rgMatch", args: [j, t, a] }))), ASK.map(([t, a]) => AA.rgMatch(j, t, a, f)), "rgMatch");
  const IT = { results: [{ collectionName: "Kid A", artistName: "Radiohead Tribute", artworkUrl100: "https://is1/a/100x100bb.jpg" }, { collectionName: "Kid A", artistName: "Radiohead" },
    { collectionName: "Kid A", artistName: "Radiohead", artworkUrl100: "https://is1/b/100x100bb-100x100.jpg" }, { collectionName: "Amnesiac", artistName: "Radiohead", artworkUrl100: "https://is1/c/100x100.jpg" }] };
  for (const j of [IT, {}, null])
    assert.deepEqual(perl(ASK.map(([t, a]) => ({ module: "Covers", fn: "itunesMatch", args: [j, t, a] }))), ASK.map(([t, a]) => AA.itunesMatch(j, t, a, f)), "itunesMatch");
  const base = "http://127.0.0.1:9000";
  const abs = (u) => { if (!u || typeof u !== "string") return null; if (/^https?:\/\//i.test(u)) return u; const rel = u.replace(/^\//, ""); return /^(imageproxy|plugins|music|html)\//i.test(rel) ? base + "/" + rel : null; };
  const MAI = [{ item_loop: [{ url: "imageproxy/mai/album/1/image.jpg", credits: "Discogs" }, { url: "https://x.y/a.jpg" }, { url: "https://x.y/a.jpg", credits: "dupe" }, { url: "/home/x.jpg" }, null, { url: 7 }, { url: "/MUSIC/1/cover.jpg", credits: 0 }] }, {}, null, { item_loop: "x" }];
  assert.deepEqual(perl(MAI.map((r) => ({ module: "Covers", fn: "_maiCovers", args: [r, base] }))), MAI.map((r) => AA.maiCovers(r, abs)), "maiCovers");
});

test("record labels read the same: what isn't one, the group key and display name, the ISO week, and the whole index over the same caches", () => {
  const L = require("./labels"), H = require("./homepicks");
  const NAMES = ["Blue Note Records", "Blue Note", "ACT Music", "XYZ Music Records", "[PIAS] America", "[PIAS] Belgium", "Universal Music Canada", "Universal Music France", "Warp Records Ltd.",
    "Sub Pop Records, ", "Domino Recording Co.", "4AD;", "Matador Records USA", "Rough Trade Recordings UK", "Édition Musique", "日本コロムビア", "Columbia Records International", "Nonesuch Records Inc",
    "XL Recordings Ltd", "ECM Records GmbH", "Some Management", "Big Booking Agency", "Ministry of Sound", "Musicfund", "Fundamental Records", "  Spaced  Out   Records  ", "", null, "Label Label", "S.A. Music S.A.", "Rough Trade Holland", "Global Booking Co"];
  assert.deepEqual(perl(NAMES.map((x) => ({ module: "Labels", fn: "groupKey", args: [x] }))), NAMES.map((x) => L.labelGroupKey(x)), "groupKey");
  assert.deepEqual(perl(NAMES.map((x) => ({ module: "Labels", fn: "canonicalName", args: [x] }))), NAMES.map((x) => L.canonicalLabelName(x)), "canonical");
  assert.deepEqual(perl(NAMES.map((x) => ({ module: "Labels", fn: "isLikelyNotALabel", args: [x] }))), NAMES.map((x) => (L.isLikelyNotALabel(x) ? 1 : 0)), "not a label");
  const DAYS = [new Date(2026, 0, 1), new Date(2025, 11, 29), new Date(2027, 0, 3), new Date(2026, 5, 15, 23, 30), new Date(2020, 11, 31), new Date(2021, 0, 4), new Date(2026, 11, 1)];
  assert.deepEqual(perl(DAYS.map((d) => ({ module: "Labels", fn: "isoWeekKey", args: [Math.floor(d.getTime() / 1000)] }))), DAYS.map((d) => H.isoWeekKey(d)), "isoWeek");
  // the index: the server's own module over files, the plugin's over the same documents
  const fs = require("fs"), os = require("os"), path = require("path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "labels-parity-")); fs.mkdirSync(path.join(dir, "cache"));
  const albums = [{ offset: 0, title: "Kid A", subtitle: "Radiohead", image_key: null, source: null }, { offset: 1, title: "Amnesiac", subtitle: "Radiohead", image_key: "c2", source: null },
    { offset: 2, title: "Selected Ambient Works", subtitle: "Aphex Twin", image_key: "c3" }, { offset: 3, title: "Drukqs", subtitle: "Aphex Twin", image_key: null, source: "qobuz" },
    { offset: 4, title: "Blue Train", subtitle: "John Coltrane", image_key: "c5" }, { offset: 5, title: "Somethin' Else", subtitle: "Cannonball Adderley", image_key: "c6" },
    { offset: 6, title: "Ágætis byrjun", subtitle: "Sigur Rós", image_key: null }, { offset: 7, title: "No Label Here", subtitle: "Nobody", image_key: null },
    { offset: 8, title: "Bad Credit", subtitle: "Someone", image_key: null }, { offset: 9, title: "Overridden", subtitle: "Artist", image_key: "c10" },
    { offset: 1, title: "Amnesiac", subtitle: "Radiohead", image_key: "c2", source: null }];   // the same album twice: once in its label
  const key = (t, a) => search.normalize(t) + "||" + search.normalize(a);
  const names = { entries: [{ key: key("Kid A", "Radiohead"), label: "XL Recordings Ltd" }, { key: key("Amnesiac", "Radiohead"), label: "XL Recordings" }, { key: key("Selected Ambient Works", "Aphex Twin"), label: "Warp Records" },
    { key: key("Drukqs", "Aphex Twin"), label: "Warp" }, { key: key("Blue Train", "John Coltrane"), label: "Blue Note Records" }, { key: key("Somethin' Else", "Cannonball Adderley"), label: "blue note" },
    { key: key("Ágætis byrjun", "Sigur Rós"), label: "FatCat Records" }, { key: key("Bad Credit", "Someone"), label: "Big Booking Agency" }, { key: key("Overridden", "Artist"), label: "Wrong Label" }, { key: "", label: "x" }, null] };
  const override = { albums: [{ title: "Overridden", artist: "Artist", label: "Right Label" }, { title: "x", artist: "y" }] };
  const merges = { entries: [{ sourceKey: "fatcat", sourceDisplay: "FatCat", targetKey: "warp", targetDisplay: "Warp (merged)" }, { sourceKey: "", targetKey: "z" },
    { sourceKey: "xl", sourceDisplay: "XL", targetKey: "bluenote", targetDisplay: "Blue Note & XL" }] };   // XL's albums come first: listed under the new name
  fs.writeFileSync(path.join(dir, "cache", "labels-cache.json"), JSON.stringify(names));
  fs.writeFileSync(path.join(dir, "labels-override.json"), JSON.stringify(override));
  fs.writeFileSync(path.join(dir, "cache", "labels-merges.json"), JSON.stringify(merges));
  const S = L.makeLabels({ dataDir: dir, getAlbums: () => albums, normalize: search.normalize });
  S.onAlbumIndexRebuilt();
  const list = S.listLabels();
  const js = { list, alpha: [...list.map((l) => l.title), ...merges.entries.filter((m) => m.sourceKey && m.targetKey).map((m) => m.sourceDisplay)].map((t) => { const r = S.labelAlbums(t, "alpha"); delete r.scanning; return r; }), week: S.weekCandidates(2).keys,
    search: ["blue", "warp", "a", "r"].map((q) => S.searchLabels(search.normalize(q))), for: albums.map((a) => S.labelForAlbum(a) || null) };
  fs.rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(perl([{ module: "Labels", fn: "_build", args: [names, override, merges, albums] }])[0], JSON.parse(JSON.stringify(js)), "the index");
  // a label the index hasn't is answered as empty
  assert.deepEqual(perl([{ module: "Labels", fn: "_none", args: ["Nothing Records"] }])[0], (() => { const r = S.labelAlbums("Nothing Records"); r.scanning = false; return r; })(), "unknown label");
});

test("each label source's answer is read the same: Lyrion's album info, MusicBrainz's search and release, iTunes", () => {
  const LS = require("./labelsources"), L = require("./labels");
  const ROWS = [[{ name: "Music Label: Warp Records" }], [{ text: "  label :  XL  " }], [{ title: "Musiklabel: Kompakt" }, { name: "Label: second" }], [{ name: "Music Label:" }], [{ name: "Music Label: A\nB" }],
    [{ name: "Genre: Rock" }, { name: "MUZIEKLABEL: Excelsior" }], [], [null, { name: 5 }], [{ name: "Music Label: Ünïcode Rècords more" }], [{ name: "Labels: no" }]];
  assert.deepEqual(perl(ROWS.map((r) => ({ module: "LabelSources", fn: "labelIn", args: [r] }))), ROWS.map((r) => LS.labelIn(r)), "labelIn");
  const ANS = [{ loop_loop: [{ name: "x" }] }, { item_loop: [{ text: "y" }] }, { loop_loop: [], item_loop: [{ text: "z" }] }, null, {}];
  assert.deepEqual(perl(ANS.map((r) => ({ module: "LabelSources", fn: "rowsOf", args: [r] }))), ANS.map((r) => LS.rowsOf(r)), "rowsOf");
  const SEC = [[{ name: "On Qobuz", id: "3" }], [{ text: "More on QOBUZ", params: { item_id: "1.2" } }], [{ name: "Qobuz" }], [{ name: "Tidal", id: 1 }, { name: "qobuz", id: 0 }], [], [{ name: "On Qobuz", params: {} }]];
  assert.deepEqual(perl(SEC.map((r) => ({ module: "LabelSources", fn: "qobuzSection", args: [r] }))), SEC.map((r) => { const v = LS.qobuzSection(r); return v === undefined ? null : v; }), "qobuzSection");
  for (const q of ['A & B | C', 'Sigur Rós: (Live) [2008] "x" ~*?/\\', "plain"]) assert.equal(perl([{ module: "LabelSources", fn: "mbQuote", args: [q] }])[0], LS.mbQuote(q));
  const MBS = [{ releases: [{ "label-info": [] }, { date: "1997-05-21", "label-info": [{ label: { name: "Parlophone", id: "lbl1" } }] }] }, { releases: [{ date: "x", "label-info": [{ label: { name: "Warp" } }] }] },
    { releases: [{ "label-info": [{ label: {} }, { label: { name: "second" } }] }] }, {}, null, { releases: [null] }];
  assert.deepEqual(perl(MBS.map((j) => ({ module: "LabelSources", fn: "mbSearchLabel", args: [j] }))), MBS.map((j) => LS.mbSearchLabel(j)), "mb search");
  const MBR = [{ "label-info": [{ label: { name: "XL Recordings" } }] }, { "label-info": [{ label: null }, { label: { name: "Second" } }] }, { "label-info": [] }, {}, null];
  assert.deepEqual(perl(MBR.map((j) => ({ module: "LabelSources", fn: "mbReleaseLabel", args: [j] }))), MBR.map((j) => LS.mbReleaseLabel(j)), "mb release");
  const IT = { results: [{ collectionName: "Kid A (Remastered)", artistName: "Radiohead", recordLabel: "XL" }, { collectionName: "Kid A", artistName: "Radiohead Tribute", recordLabel: "Tribute Records" }] };
  const ASK = [[IT, "Kid A", "Radiohead"], [IT, "Amnesiac", "Radiohead"], [IT, "Amnesiac", ""], [{ results: [{ collectionName: "X", recordLabel: "Some Management" }] }, "X", ""], [{ results: [] }, "X", "Y"], [null, "X", "Y"],
    [{ results: [{ collectionName: "Homogénic", artistName: "Björk", recordLabel: "One Little Indian" }] }, "Homogenic", "Bjork"],
    [{ results: [{ collectionName: "Other", artistName: "Someone Else", recordLabel: "Other Label" }, { collectionName: "Not It", artistName: "Radiohead", recordLabel: "XL" }] }, "Amnesiac", "Radiohead"]];
  assert.deepEqual(perl(ASK.map(([j, t, a]) => ({ module: "LabelSources", fn: "itunesLabel", args: [j, t, a] }))), ASK.map(([j, t, a]) => LS.itunesLabel(j, t, a, search.normalize, L.isLikelyNotALabel)), "itunes");
});

test("merging label tiles leaves the same merges: the server's mergeLabels / unmerge over its file, the plugin's over the store", () => {
  const L = require("./labels"), fs = require("fs"), os = require("os"), path = require("path");
  const START = { entries: [{ sourceKey: "fatcat", sourceDisplay: "FatCat", targetKey: "warp", targetDisplay: "Warp" }, { sourceKey: "xl", targetKey: "bluenote" }, { sourceKey: "", targetKey: "z" }, null] };
  const STEPS = [["merge", [{ key: "4ad", display: "4AD" }, { key: "xl", display: "XL" }, { key: "4ad", display: "again" }, null, { key: "" }, { key: "beggars" }]],
    ["merge", [{ key: "warp", display: "Warp" }]], ["merge", "x"], ["merge", [{ key: "a" }, { key: "b" }]], ["merge", [null, { key: "b" }]], ["unmerge", "fatcat"], ["unmerge", "nothing"],
    ["merge", [{ key: "rt", display: "Rough Trade" }, { key: "fatcat", display: "FatCat again" }, { key: "xl", display: "XL" }]], ["unmerge", "xl"]];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "labelmerge-parity-")); fs.mkdirSync(path.join(dir, "cache"));
  const file = path.join(dir, "cache", "labels-merges.json");
  fs.writeFileSync(file, JSON.stringify(START));
  const S = L.makeLabels({ dataDir: dir, getAlbums: () => [], normalize: search.normalize });
  S.onAlbumIndexRebuilt();
  const js = STEPS.map(([op, arg]) => { const r = op === "merge" ? S.mergeLabels(arg) : S.unmerge(arg); return [r.ok ? null : r.error, JSON.parse(fs.readFileSync(file, "utf8"))]; });
  fs.rmSync(dir, { recursive: true, force: true });
  const pl = []; let doc = START;
  for (const [op, arg] of STEPS) {
    const [r] = perl([op === "merge" ? { module: "Labels", fn: "_merge", args: [doc, arg] } : { module: "Labels", fn: "unmergeDoc", args: [doc, arg] }]);
    const [next, error] = op === "merge" ? r : [r, null];
    if (next) doc = next;
    pl.push([error || null, doc]);
  }
  assert.deepEqual(pl, js);
});

test("Pitchfork's listings read the same: a page's review cards, the feed, the order, the outside search's match", () => {
  const PL = require("./pitchforklist");
  const card = (o) => ({ contentType: "review", ratingValue: { score: 8.1 }, url: "/reviews/albums/x/", ...o });
  const state = { modules: [{ items: [
    card({ url: "/reviews/albums/radiohead-kid-a/?utm=1", dangerousHed: "<em>Kid A</em> &amp; more", subHed: { name: "  Radiohead " }, ratingValue: { score: "9.1", isBestNewMusic: true }, image: { sources: { sm: { url: "s.jpg" }, lg: { url: "l.jpg" } } }, pubDate: "2026-11-20T10:00:00.000Z" }),
    card({ url: "https://pitchfork.com/reviews/albums/bjork-homogenic/#top", dangerousHed: "", source: { hed: "*Homogenic*" }, subHed: { name: "Björk" }, ratingValue: { score: 8.8, isBestNewReissue: 1 }, image: { sources: { xxl: { url: "" }, md: { url: "m.jpg" } } }, pubDate: "2026-11-21T09:00:00.000Z" }),
    card({ url: "/reviews/albums/a-a/", dangerousHed: "Same Day B {not a brace}", ratingValue: { score: "abc" }, pubDate: "2026-11-21T09:00:00.000Z", note: "a \"quoted\" } brace" }),
    card({ url: "/reviews/albums/a-b/", dangerousHed: "Same Day A", ratingValue: { score: "" }, pubDate: "2026-11-21T09:00:00.000Z" }),
    card({ url: "/reviews/albums/no-date/", dangerousHed: "No Date", ratingValue: { score: null }, subHed: { name: 5 } }),
    card({ url: "/reviews/albums/no-album/", ratingValue: { score: 7 } }),
    card({ url: "/reviews/albums/no-rating/", dangerousHed: "Unrated", ratingValue: 0 }),
    { contentType: "article", ratingValue: { score: 1 }, url: "/features/x/", dangerousHed: "Not a review" },
    card({ url: 5, dangerousHed: "Numeric url" }),
    card({ url: "/reviews/albums/score-num/", dangerousHed: "Score Text", ratingValue: { score: " 7.5 points" }, pubDate: "2026-10-01" }) ] },
    { nested: { deeper: [card({ url: "/reviews/albums/deep/", dangerousHed: "Deep &#8217;Cut&#x2019;", ratingValue: { score: 6 }, pubDate: "2026-11-01T00:00:00Z" })] } }] };
  const page = (s) => `<html><script>window.__PRELOADED_STATE__ = ${JSON.stringify(s)};</script><p>{tail}</p></html>`;
  const PAGES = [page(state), page({ a: [card({ dangerousHed: "Only" })] }), "<html>no state</html>", "<script>__PRELOADED_STATE__ = {\"a\": \"never ends}</script>", "__PRELOADED_STATE__ none", "__PRELOADED_STATE__ = {not json}", ""];
  assert.deepEqual(perl(PAGES.map((h) => ({ module: "PitchforkList", fn: "_tab", args: [h] }))), PAGES.map((h) => PL.fromListing(PL.listingItems(h))), "a page's tab");
  const RSS = [`<rss><channel><item><title><![CDATA[<b>Kid A</b> &amp; Co]]></title><link>https://pitchfork.com/reviews/albums/radiohead-kid-a/?x=1</link><media:thumbnail width="1" url="https://img/k.jpg"/><pubDate>Mon, 01 Dec 2026 10:00:00 +0000</pubDate></item>
    <item><title>Not one</title><link>https://pitchfork.com/features/a/</link></item><item><title> </title><link>https://pitchfork.com/reviews/albums/empty/</link></item>
    <ITEM><title>Homogenic</title><link><![CDATA[ https://pitchfork.com/reviews/albums/bjork-homogenic/ ]]></link><media:thumbnail xurl="no" url='https://img/h.jpg'/></ITEM>
    <item><title>Unknown Album</title><link>https://pitchfork.com/reviews/albums/some-artist-name/</link></item><item><title>Self Titled</title><link>https://pitchfork.com/reviews/albums/self-titled/</link></item>
    <items>not an item</items></channel></rss>`, "", "<item><title>x</title></item>"];
  assert.deepEqual(perl(RSS.map((x) => ({ module: "PitchforkList", fn: "_rss", args: [x] }))), RSS.map((x) => PL.fromRss(PL.parseRss(x))), "the feed's tab");
  const ART = [["https://pitchfork.com/reviews/albums/the-national-first-two-pages-of-frankenstein/", "First Two Pages of Frankenstein"], ["/reviews/albums/bjork-homogenic/", "Homogénic"], ["/reviews/albums/kid-a/", "Kid A"], ["/features/x/", "x"], [null, "x"], ["/reviews/albums/---/", ""], ["/reviews/albums/a-b-c/", null]];
  assert.deepEqual(perl(ART.map(([u, a]) => ({ module: "PitchforkList", fn: "artistFromReviewUrl", args: [u, a] }))), ART.map(([u, a]) => PL.artistFromReviewUrl(u, a)), "artist from the address");
  const latest = PL.fromListing(PL.listingItems(PAGES[0])), best = [latest.find((x) => x.album.startsWith("Kid A")), { url: "u2", album: "Kid A Mnesia", artist: null }, { url: "u3", album: "Other", artist: "Kid Koala" }];
  const QS = [["kid", 6], ["KID A", 6], ["björk", 6], ["kid", 1], ["", 6], ["!!!", 6], ["zzz", 6], ["deep cut", 6]];
  assert.deepEqual(perl(QS.map(([q, n]) => ({ module: "PitchforkList", fn: "matchReviews", args: [latest, best, q, n] }))), QS.map(([q, n]) => PL.matchReviews(latest, best, q, n)), "the search's match");
});

test("Lyrion's plugin page is read the same: its text (decode)", () => {
  const { decode } = require("./lmsplugins");
  const T = ["Plain", "  A  b\t\tc  ", "Line<br />\nnext<br/>last<BR>", "<b>Failed</b> to load", "Tom &amp; Jerry &lt;3 &quot;q&quot; &#39;s&#x27; &nbsp;x",
    "&amp;lt; stays &lt;", "<a href=\"/x\">Settings</a> Someone", "", "Café — 日本", "x\r\ny", "  trim  ", "<img src=\"a\">2", "0", "\ufeffbom\ufeff"];
  assert.deepEqual(perl(T.map((s) => ({ module: "LmsPlugins", fn: "decode", args: [s] }))), T.map((s) => decode(s)));
});

test("a ListenBrainz playlist's covers are the same (item 75): its first four albums', one each, never the plugin's own pictures", () => {
  const LBF = require("./listenbrainzfresh");
  const A = require("./apps")._internal;
  const rowImage = A.rowImage;
  const I = "/plugins/ListenBrainzFreshReleases/html/images/";
  const PAGES = [
    { item_loop: [{ text: "Song 1\nArtist A – Album A", type: "audio", icon: "/imageproxy/https%3A%2F%2Fstatic.qobuz.com%2Fa.jpg/image.jpg" },
      { text: "Song 2\nArtist A – Album A", type: "audio", icon: "/imageproxy/https%3A%2F%2Fstatic.qobuz.com%2Fa.jpg/image.jpg" },
      { text: "Song 3\nArtist B – Album B", type: "audio", icon: "/music/123/cover.jpg" }, { text: "Song 4\nArtist C – Album C", type: "audio", icon: I + "x.png" },
      { text: "Song 5\nArtist D – Album D", type: "audio", icon: "https://resources.tidal.com/d.jpg" }, { text: "Song 6\nArtist E – album d", type: "audio", icon: "abcd1234" },
      { text: "Song 7\nArtist F – Album F", type: "audio", icon: "/music/a3f9c210/cover" }, { text: "Song 8\nArtist G – Album G", type: "audio", icon: "/music/10/cover.jpg" }] },
    { item_loop: [{ text: "Still being built — check back in a moment", type: "text" }, { text: "Check again", type: "link", nextWindow: "refresh" }] },
    { item_loop: [{ text: "Untitled", type: "audio", icon: "/music/5/cover.jpg" }, { text: "Untitled", type: "audio", icon: "/music/5/cover.jpg" }, { type: "audio", icon: "/music/6/cover.jpg" }] }, {}, null];
  assert.deepEqual(perl(PAGES.map((p) => ({ module: "MppReviews", fn: "lbfPlaylistCovers", args: [p] }))), PAGES.map((p) => LBF.playlistCovers(p, rowImage)), "covers");
  assert.deepEqual(LBF.playlistCovers(PAGES[0], rowImage).length, 4);
  const ROWS = { item_loop: [{ text: "Weekly Jams", type: "playlist", params: { item_id: "1" }, mpp_title: "Weekly Jams", mpp_covers: ["a", "b", 3, "d", "e"] }, { text: "x", type: "link", mpp_covers: [] }] };
  const acts = /** @type {any[]} */ ([]);
  const menu = A.shapeMenu(ROWS, (/** @type {any} */ a) => { acts.push(a); return "t" + acts.length; }, false, null);
  assert.equal(menu.rows[0].covers.join(), "a,b,3,d");
  assert.deepEqual(perl([{ module: "Apps", fn: "_shape", args: [ROWS, 0, null] }])[0], JSON.parse(JSON.stringify({ menu, acts })), "a row with covers");
});

test("release dates' second source is read the same (Qobuz, owner 2 Dec): its own import by id, else the same album's earliest day", () => {
  const RD = require("./releasedates");
  const ALBUMS = [{ id: "11", title: "Kid A", artist: "Radiohead", released: "2000-10-02" }, { id: "12", title: "KID A MNESIA", artist: "Radiohead", released: "2021-11-05" },
    { id: "13", title: "Kid A", artist: "Radiohead", released: "2009-08-31" }, { id: "14", title: "Kid A", artist: "Someone Else", released: "1990-01-01" },
    { id: "15", title: "Amnesiac", artist: "Radiohead", released: "nope" }, { id: "16", title: "Amnesiac", artist: "Radiohead" }, null, { id: 17, title: "OK Computer", artist: "Radiohead", released: "1997-05-21" }];
  const RECS = [{ title: "Kid A", subtitle: "Radiohead" }, { title: "Kid A", subtitle: "Radiohead", extid: "qobuz:album:13" }, { title: "Kid A", subtitle: "Radiohead", extid: "qobuz:album:99" },
    { title: "Amnesiac", subtitle: "Radiohead" }, { title: "OK Computer", subtitle: "radiohead" }, { title: "", subtitle: "Radiohead" }, { title: "Kid A", subtitle: "" }];
  assert.deepEqual(perl(RECS.map((r) => ({ module: "ReleaseDates", fn: "qobuzDateOf", args: [r, ALBUMS] }))), RECS.map((r) => RD.qobuzDateOf(r, ALBUMS)), "qobuzDateOf");
  assert.deepEqual(RECS.map((r) => RD.qobuzDateOf(r, ALBUMS)).slice(0, 5), ["2000-10-02", "2009-08-31", "2000-10-02", "", "1997-05-21"]);
  const DATES = { a: "1999-01-01", b: "" };
  const STAMP = [{ mbid: "a", title: "Kid A", subtitle: "Radiohead" }, { mbid: "b", title: "Kid A", subtitle: "Radiohead", year: 2000 }, { title: "Amnesiac", subtitle: "Radiohead", year: 2001 }, { mbid: "c", title: "Kid A", subtitle: "Radiohead" }];
  const Q = { [RD.qobuzKey(STAMP[1])]: "2000-10-02", [RD.qobuzKey(STAMP[2])]: "" };
  const js = STAMP.map((r) => ({ ...r })); RD.stamp(js, DATES, Q);
  assert.deepEqual(js.map((r) => r.released), ["1999-01-01", "2000-10-02", undefined, "2000-10-02"], "MusicBrainz first, Qobuz where it has none");
  assert.deepEqual(perl([{ module: "ReleaseDates", fn: "_stamp", args: [STAMP.map((r) => ({ ...r })), DATES, Q] }])[0].records,
    JSON.parse(JSON.stringify(js.map((r) => ({ released: r.released, key: RD.sortKey(r) })))), "stamp with Qobuz's");
  assert.deepEqual(perl(STAMP.map((r) => ({ module: "ReleaseDates", fn: "needsQobuz", args: [r, DATES] }))), STAMP.map((r) => (RD.needsQobuz(r, DATES) ? 1 : 0)), "who is asked");
});
