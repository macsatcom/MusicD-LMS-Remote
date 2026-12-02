"use strict";
// One search for everything (lib/appsearch.js, bug-list item 55): each app's own search found by the server and run,
// against a stand-in of the MPP's engine shaped as lib/apps.js answers (TIDAL's search row on its top page, Qobuz's one
// level down under "Search", Listen Later with none, Pitchfork Reviews never searched).
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeAppSearch, KEEP_MS } = require("./appsearch");

function engine() {
  const browsed = [], searched = [];
  const pages = {
    tidal: { rows: [{ kind: "node", title: "Home", go: "t-home" }, { kind: "search", title: "Search", search: "t-search" }] },
    qobuz: { rows: [{ kind: "node", title: "Search", go: "q-searchnode", image_path: "/html/images/search.png" }, { kind: "node", title: "My Favorites", go: "q-fav" }] },
    "q-search-artists": { layout: "list", rows: [{ kind: "node", title: "TOOL", go: "q-tool" }] },
    "q-search-albums": { layout: "list", rows: [{ kind: "playable", title: "Lateralus", album_page: true, go: "q-lat" }, { kind: "link", title: "More", line: true }] },
    "q-searchnode": { rows: [{ kind: "search", title: "New search", search: "q-search" }, { kind: "node", title: "tool", go: "q-past" }] },
    listenlater: { rows: [{ kind: "node", title: "Listen Later (2)", go: "ll-1" }] },
  };
  const e = {
    browsed, searched,
    list: async () => ({ apps: [{ tag: "tidal", name: "TIDAL", go: "tidal" }, { tag: "qobuz", name: "Qobuz", go: "qobuz" }, { tag: "listenlater", name: "Listen Later", go: "listenlater" }, { tag: "pitchforkreviews", name: "Pitchfork Reviews", go: "pf" }] }),
    browse: async (go) => { browsed.push(go); if (e.fail) throw new Error("socket hang up"); return pages[go] || { rows: [] }; },
    search: async (token, term) => { searched.push(token + " " + term); return { title: "“" + term + "”", total: 2, layout: "list", rows: [{ kind: "node", title: "Artists", go: token + "-artists" }, { kind: "node", title: "Albums", go: token + "-albums" }] }; },
  };
  return e;
}

test("TIDAL: its top page's search row, the term run through it", async () => {
  const e = engine(); const s = makeAppSearch({ engine: () => e, log: { debug() {} } });
  const r = await s.search("tidal", "tool", "aa");
  assert.equal(r.name, "TIDAL"); assert.equal(r.menu.rows[1].title, "Albums");
  assert.deepEqual(e.searched, ["t-search tool"]);
});

test("Qobuz: its Search page read one level down for New search", async () => {
  const e = engine(); const s = makeAppSearch({ engine: () => e, log: { debug() {} } });
  const r = await s.search("qobuz", "tool", "aa");
  assert.deepEqual(e.searched, ["q-search tool"]);
  assert.deepEqual(e.browsed.slice(0, 2), ["qobuz", "q-searchnode"]);
  // its folders peeked for the albums (by their rows, never a translated name; one album is enough — a search's few
  // results never reach the engine's four-row album grid): the album tiles at once, the lines left out
  assert.deepEqual(r.albums && [r.albums.title, r.albums.go, r.albums.rows.map((x) => x.title).join()], ["Albums", "q-search-albums", "Lateralus"]);
});

test("an app with no search says so; Pitchfork Reviews is never searched, nor listed", async () => {
  const e = engine(); const s = makeAppSearch({ engine: () => e, log: { debug() {} }, skip: new Set(["pitchforkreviews"]) });
  assert.equal((await s.search("listenlater", "tool", "aa")).none, true);
  assert.equal((await s.search("pitchforkreviews", "tool", "aa")).none, true);
  assert.deepEqual((await s.apps("aa")).map((a) => a.tag), ["tidal", "qobuz", "listenlater"]);
});

test("the search row is kept twenty minutes (not walked on every letter); a failure forgets it", async () => {
  let t = 0; const e = engine(); const s = makeAppSearch({ engine: () => e, log: { debug() {} }, now: () => t });
  await s.search("qobuz", "to", "aa"); await s.search("qobuz", "too", "aa"); await s.search("qobuz", "tool", "aa");
  const finds = () => e.browsed.filter((g) => g === "q-searchnode").length;
  assert.equal(finds(), 1, "found once: " + e.browsed.join());
  t = KEEP_MS + 1; await s.search("qobuz", "tool", "aa");
  assert.equal(finds(), 2, "found again after twenty minutes");
  e.fail = true; t += KEEP_MS + 1;
  await assert.rejects(s.search("qobuz", "tool", "aa"));
  e.fail = false; const before = e.browsed.length;
  await s.search("qobuz", "tool", "aa");
  assert.ok(e.browsed.length > before, "after a failure it is looked for afresh");
});

test("TIDAL's answer as its plugin gives it (item 80): Everything, Playlists, Artists, Albums, Songs — its albums, never its playlists", async () => {
  const e = engine(); const s = makeAppSearch({ engine: () => e, log: { debug() {} } });
  Object.assign(e, { search: async () => ({ title: "tool", total: 5, layout: "list", rows: ["Everything", "Playlists", "Artists", "Albums", "Songs"].map((t, i) => ({ kind: "node", title: t, go: "tt-" + i })) }) });
  const pages = {
    "tt-0": { rows: [{ kind: "playable", title: "Tool", go: "x" }, { kind: "node", title: "Albums", go: "tt-3" }, { kind: "node", title: "Playlists", go: "tt-1" }] },
    "tt-1": { rows: [{ kind: "playable", title: "This Is TOOL", album_page: true, go: "p1", url: "tidal://playlist:abc-1" }, { kind: "playable", title: "TOOL Essentials", album_page: true, go: "p2", url: "tidal://playlist:abc-2" }] },
    "tt-2": { rows: [{ kind: "node", title: "TOOL", go: "a1" }] },
    "tt-3": { rows: [{ kind: "playable", title: "Lateralus", album_page: true, go: "l1", url: "tidal://album:123" }, { kind: "playable", title: "Fear Inoculum [E]", album_page: true, go: "l2", url: "tidal://album:456" }] },
  };
  const browse = e.browse; e.browse = async (go, ...rest) => (pages[go] ? (e.browsed.push(go), pages[go]) : browse(go, ...rest));
  const r = await s.search("tidal", "tool", "aa");
  assert.deepEqual(r.albums && [r.albums.title, r.albums.rows.map((x) => x.title).join()], ["Albums", "Lateralus,Fear Inoculum [E]"]);
});

test("each service's artists lead its answer (owner, 2 Dec, item 99): TIDAL's by their rows, Qobuz's by its folder's picture, folders read at once", async () => {
  const e = engine(); const s = makeAppSearch({ engine: () => e, log: { debug() {} } });
  Object.assign(e, { search: async () => ({ title: "orff", total: 5, layout: "list", rows: ["Everything", "Playlists", "Artists", "Albums", "Songs"].map((t, i) => ({ kind: "node", title: t, go: "tt-" + i })) }) });
  let open = 0, most = 0;
  const pages = {
    // Everything: a top hit (an artist) and its own sub-folders wearing the plugin's pictures — not an artists' folder
    "tt-0": { rows: [{ kind: "node", title: "Carl Orff", go: "x", image_key: "url-a" }, { kind: "node", title: "Artists", go: "s1", image_path: "/plugins/TIDAL/html/images/artists.png" },
      { kind: "node", title: "Albums", go: "s2", image_path: "/plugins/TIDAL/html/images/albums.png" }, { kind: "node", title: "Playlists", go: "s3", image_path: "/plugins/TIDAL/html/images/playlists.png" }] },
    "tt-1": { rows: [{ kind: "playable", title: "Orff Essentials", subtitle: "TIDAL", album_page: true, go: "p1", url: "tidal://playlist:abc", image_key: "url-p" }] },
    "tt-2": { rows: [{ kind: "node", title: "Carl Orff", go: "ar1", image_key: "url-orff" }, { kind: "node", title: "Orff Ensemble", go: "ar2", image_key: "url-ens" }] },
    "tt-3": { rows: [{ kind: "playable", title: "Carmina Burana", subtitle: "Carl Orff", album_page: true, go: "l1", url: "tidal://album:1" }] },
    "tt-4": { rows: [{ kind: "playable", title: "O Fortuna", subtitle: "Carl Orff" }] },
  };
  const browse = e.browse; e.browse = async (go, ...rest) => {
    if (!pages[go]) return browse(go, ...rest);
    open++; most = Math.max(most, open); await new Promise((r) => setTimeout(r, 5)); open--;
    e.browsed.push(go); return pages[go];
  };
  const r = await s.search("tidal", "orff", "aa");
  assert.deepEqual(r.artists && [r.artists.title, r.artists.rows.map((x) => x.title).join()], ["Artists", "Carl Orff,Orff Ensemble"]);
  assert.deepEqual(r.albums && r.albums.rows.map((x) => x.title), ["Carmina Burana"]);
  assert.ok(most >= 5, "the folders read at once, not one by one (" + most + " at once)");

  // Qobuz: its Artists folder known by its picture, an artist without a photo kept; its Songs/Playlists (playlists.png) unread
  const q = engine(); const sq = makeAppSearch({ engine: () => q, log: { debug() {} } });
  Object.assign(q, { search: async () => ({ title: "orff", total: 4, layout: "list", rows: [
    { kind: "node", title: "Releases", go: "q-0", image_path: "/plugins/Qobuz/html/images/albums.png" }, { kind: "node", title: "Artistes", go: "q-1", image_path: "/plugins/Qobuz/html/images/artists.png" },
    { kind: "node", title: "Songs", go: "q-2", image_path: "/plugins/Qobuz/html/images/playlists.png" }, { kind: "node", title: "Playlists", go: "q-3", image_path: "/plugins/Qobuz/html/images/playlists.png" }] }) });
  const qp = { "q-0": { rows: [{ kind: "playable", title: "Carmina Burana (Hi-Res)", subtitle: "Gundula Janowitz (1995)", album_page: true, go: "c1" }] },
    "q-1": { rows: [{ kind: "node", title: "Carl Orff", go: "o1", image_key: "url-o" }, { kind: "node", title: "Orff-Schulwerk", go: "o2", image_path: "/plugins/Qobuz/html/images/artists.png" }] } };
  const qb = q.browse; q.browse = async (go, ...rest) => (qp[go] ? (q.browsed.push(go), qp[go]) : qb(go, ...rest));
  const rq = await sq.search("qobuz", "orff", "aa");
  assert.deepEqual(rq.artists && rq.artists.rows.map((x) => x.title), ["Carl Orff", "Orff-Schulwerk"]);
  assert.ok(!q.browsed.includes("q-2") && !q.browsed.includes("q-3"), "its Songs and Playlists aren't read");
});
