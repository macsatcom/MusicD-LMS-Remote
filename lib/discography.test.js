"use strict";
// An artist's albums on the streaming services and an album's versions (lib/discography.js, bug-list items 32 and 33):
// found through each app's own search, its artist row, the artist's page and its album folders, all by their rows.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeDiscography, mountDiscography, baseOf } = require("./discography");

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const bare = (t) => String(t).replace(/\s*\(Hi-Res\)$/, "");
const album = (title, artist, year, extra) => ({ kind: "playable", album_page: true, title, subtitle: artist, year, go: "g:" + title, play: "p:" + title, ...(extra || {}) });

// TIDAL: search → Artists folder → the artist → its page's folders (Albums, EPs & Singles)
const PAGES = {
  "tidal-search": { rows: [{ kind: "node", title: "Artists", go: "artists" }, { kind: "node", title: "Albums", go: "salbums" }] },
  artists: { rows: [{ kind: "node", title: "Radiohead Tribute Band", go: "x" }, { kind: "node", title: "Radiohead", go: "rh" }] },
  rh: { rows: [{ kind: "node", title: "Albums", go: "rh-albums" }, { kind: "node", title: "EPs & Singles", go: "rh-eps" }, { kind: "node", title: "Videos", go: "rh-vid" }] },
  "rh-albums": { rows: [album("OK Computer", "Radiohead", 1997, { album: { offset: 3 }, album_offset: 3 }), album("Kid A", "Radiohead", 2000),
    album("Kid A Mnesia (Deluxe Edition)", "Radiohead", 2021), album("In Rainbows", "Radiohead", 2007), album("In Rainbows (2016 Remaster)", "Radiohead", 2016),
    album("Hail to the Thief", "Radiohead", 2003)] },
  "rh-eps": { rows: [album("Airbag / How Am I Driving?", "Radiohead", 1998), album("Com Lag", "Radiohead", 2004)] },
  "rh-vid": { rows: [{ kind: "text", title: "No videos" }] },
  // Qobuz's search for "Radiohead In Rainbows": its Releases folder, more than the search's peek of it holds
  "q-ir": { rows: [album("In Rainbows", "Radiohead (2007)", 2007), album("In Rainbows (Hi-Res)", "Radiohead (2016)", 2016),
    album("In Rainbows (Deluxe Edition)", "Radiohead & Nigel Godrich (2007)", 2007), album("In Rainbows", "Radiohead Tribute Band (2010)", 2010),
    album("In Rainbows - From the Basement (Live)", "Radiohead (2008)", 2008)] },
};
function setup(o = {}) {
  const asked = [];
  const engine = { browse: async (go) => { asked.push(go); return PAGES[go] || { rows: [] }; } };
  const appSearch = { search: async (tag, term) => {
    asked.push(tag + ":" + term);
    if (term === "Radiohead In Rainbows") {   // the versions' search: artist and title
      if (tag === "qobuz") return { tag, menu: { rows: [{ kind: "node", title: "Releases", go: "q-ir" }] }, albums: { go: "q-ir", rows: PAGES["q-ir"].rows.slice(0, 2) } };
      if (tag === "tidal") return { tag, menu: { rows: [album("In Rainbows (2016 Remaster)", "Radiohead", 2016), album("In Rainbows (Disk 2)", "Radiohead", 2007)] }, albums: null };
    }
    if (tag === "tidal") return { tag, menu: PAGES["tidal-search"], albums: null };
    if (tag === "qobuz") return { tag, menu: { rows: [{ kind: "node", title: "Releases", go: "q-rel" }] },
      albums: { rows: [album("Hail to the Thief (Hi-Res)", "Radiohead (2003)", 2003, { service: "qobuz" }), album("Amnesiac", "Radiohead (2001)", 2001), album("Other", "Someone Else", 2001)] } };
    return { tag, none: true };
  } };
  const d = makeDiscography({ engine: () => engine, appSearch: () => appSearch, services: async () => o.services || ["qobuz", "tidal"],
    artistKey: norm, normalize: norm, bareTitle: bare, log: { debug() {} } });
  return { d, asked };
}

test("an album's title as one record: its edition words and a bracketed year off, a live album its own", () => {
  assert.deepEqual(baseOf("Kid A Mnesia (Deluxe Edition)", bare), { base: "Kid A Mnesia", edition: "Deluxe Edition" });
  assert.deepEqual(baseOf("In Rainbows (2016 Remaster)", bare), { base: "In Rainbows", edition: "2016 Remaster" });
  assert.deepEqual(baseOf("Abbey Road (2019)", bare), { base: "Abbey Road", edition: "2019" });
  assert.deepEqual(baseOf("Hail to the Thief (Hi-Res)", bare), { base: "Hail to the Thief", edition: "" });
  // item 121 (owner): anything else in brackets is an edition too — "Live" in brackets included — but never a disc's
  assert.deepEqual(baseOf("Alive (Live)", bare), { base: "Alive", edition: "Live" });
  assert.deepEqual(baseOf("10 More {Bootleg} [Live]", bare), { base: "10 More", edition: "Bootleg · Live" });
  assert.deepEqual(baseOf("(What's the Story) Morning Glory?", bare), { base: "Morning Glory?", edition: "What's the Story" });
  assert.deepEqual(baseOf("Crossroads (Disc 2) (Live)", bare), { base: "Crossroads (Disc 2)", edition: "Live" });
  assert.deepEqual(baseOf("The End (2) [CD 12]", bare), { base: "The End (2) [CD 12]", edition: "" });
  assert.deepEqual(baseOf("Alive Live", bare), { base: "Alive Live", edition: "" });
});

test("Qobuz first by its search's albums; TIDAL by its artist row, the artist's page and its album folders", async () => {
  const { d, asked } = setup();
  const rows = await d.all("Radiohead", "pid");
  assert.deepEqual(rows.filter((r) => r.service === "qobuz").map((r) => r.title), ["Hail to the Thief (Hi-Res)", "Amnesiac"]);
  assert.ok(asked.includes("rh") && asked.includes("rh-albums") && asked.includes("rh-eps"), "the artist's page and its album folders: " + asked.join(" "));
  assert.ok(!asked.includes("x"), "never the tribute band");
  assert.ok(rows.filter((r) => r.service === "tidal").every((r) => r.subtitle === "Radiohead"));
  // kept: asked once for 15 minutes
  const n = asked.length; await d.all("Radiohead", "pid"); assert.equal(asked.length, n);
});

test("the artist page adds what the library hasn't: one edition each (the plain one), under the first service, newest first", async () => {
  const { d } = setup();
  const owned = new Set([d.key("Kid A")]);
  const rows = d.missing(await d.all("Radiohead", "pid"), owned);
  const titles = rows.map((r) => r.title);
  assert.ok(!titles.includes("OK Computer"), "the library's (album_offset) isn't here");
  assert.ok(!titles.includes("Kid A"), "nor one the library has under its own name");
  assert.ok(titles.includes("In Rainbows") && !titles.includes("In Rainbows (2016 Remaster)"), "one edition, the plain one");
  assert.equal(titles.filter((t) => /Hail to the Thief/.test(t)).length, 1, "an album two services have, once");
  assert.equal(rows.find((r) => /Hail/.test(r.title)).service, "qobuz", "under the first service");
  const years = rows.map((r) => r.year);
  assert.deepEqual(years, [...years].sort((a, b) => b - a), "newest first");
  assert.equal(d.heading(rows), "More on Qobuz and TIDAL");
});

test("versions: the library's of the same record, then the services' editions it hasn't, each with its source", async () => {
  const { d } = setup();
  const recs = [{ offset: 1, title: "In Rainbows", subtitle: "Radiohead", year: 2007 },
    { offset: 2, title: "In Rainbows (Disk 2)", subtitle: "Radiohead", year: 2007 },
    { offset: 5, title: "In Rainbows [Collector's Edition]", subtitle: "Radiohead", year: 2009, extid: "qobuz:album:9" },
    { offset: 6, title: "In Rainbows", subtitle: "Someone Else" }];
  const routes = {};
  mountDiscography({ get: (p, f) => { routes[p] = f; } }, d, { connected: () => true, player: () => "pid", records: () => recs,
    record: (o) => recs.find((r) => r.offset === o), albumOut: (r) => ({ offset: r.offset, title: r.title }), artistKey: norm, log: { debug() {} } });
  let out = null; const res = { status() { return res; }, json(j) { out = j; return res; } };
  await routes["/api/album/versions"]({ query: { offset: "1" } }, res);
  // item 63: each service searched for "artist title", Qobuz's whole Releases folder read (the Deluxe isn't in the peek)
  assert.deepEqual(out.versions.map((v) => [v.kind, v.album ? v.album.title : v.row.title, v.label, v.source, !!v.current]), [
    ["library", "In Rainbows", "2007 release", "library", true],
    ["service", "In Rainbows", "2007 release", "qobuz", false],
    ["service", "In Rainbows (Deluxe Edition)", "Deluxe Edition", "qobuz", false],
    ["library", "In Rainbows [Collector's Edition]", "Collector's Edition", "qobuz", false],
    ["service", "In Rainbows (Hi-Res)", "2016 release", "qobuz", false],
    ["service", "In Rainbows (2016 Remaster)", "2016 Remaster", "tidal", false],
  ], "item 67: every copy — Qobuz's copy of the album your files have too, and (owner, 2 Dec) its bare 2016 re-release; not a tribute band's or a live album");
  // the artist page's route: what the library hasn't
  await routes["/api/artist-discography"]({ query: { artist: "Radiohead" } }, res);
  assert.ok(out.albums.length > 0 && !out.albums.some((a) => a.title === "In Rainbows"));
});

test("a service that fails is left out, and the artist asked again next time", async () => {
  let fail = true;
  const engine = { browse: async () => ({ rows: [] }) };
  const appSearch = { search: async (tag) => { if (fail) throw new Error("socket"); return { tag, menu: { rows: [] }, albums: { rows: [album("Amnesiac", "Radiohead")] } }; } };
  const d = makeDiscography({ engine: () => engine, appSearch: () => appSearch, services: async () => ["qobuz"], artistKey: norm, normalize: norm, bareTitle: bare, log: { debug() {} } });
  assert.deepEqual(await d.all("Radiohead", "pid"), []);
  fail = false;
  assert.equal((await d.all("Radiohead", "pid")).length, 1);
});

test("Mandarin's rule: the same title from another year with no edition words is another record, not a version", async () => {
  const pg = (title, year) => album(title, "Peter Gabriel", year);
  const appSearch = { search: async (tag) => ({ tag, menu: { rows: [pg("Peter Gabriel", 1980), pg("Peter Gabriel (Remastered)", 2010), pg("Peter Gabriel", 1977)] }, albums: null }) };
  const d = makeDiscography({ engine: () => ({ browse: async () => ({ rows: [] }) }), appSearch: () => appSearch, services: async () => ["qobuz"],
    artistKey: norm, normalize: norm, bareTitle: bare, log: { debug() {} } });
  const recs = [{ offset: 1, title: "Peter Gabriel", subtitle: "Peter Gabriel", year: 1977 }, { offset: 2, title: "Peter Gabriel", subtitle: "Peter Gabriel", year: 1978 },
    { offset: 3, title: "Peter Gabriel", subtitle: "Peter Gabriel", year: 1980 }];
  const routes = {};
  mountDiscography({ get: (p, f) => { routes[p] = f; } }, d, { connected: () => true, player: () => "pid", records: () => recs,
    record: (o) => recs.find((r) => r.offset === o), albumOut: (r) => ({ offset: r.offset, title: r.title }), artistKey: norm, log: { debug() {} } });
  let out = null; const res = { status() { return res; }, json(j) { out = j; return res; } };
  await routes["/api/album/versions"]({ query: { offset: "1" } }, res);
  assert.deepEqual(out.versions.map((v) => [v.kind, (v.album || v.row).year, v.label]), [
    ["library", 1977, "1977 release"], ["service", 1977, "1977 release"], ["library", 1978, "1978 release"], ["service", 2010, "Remastered"],
  ], "1978 is a year apart (kept); 1980 is another album; Qobuz's 1977 is the same record on Qobuz (a version, item 67); its remaster too");
});

test("versions: a service that fails is left out, and asked again next time", async () => {
  let fail = true;
  const appSearch = { search: async (tag) => { if (fail) throw new Error("socket"); return { tag, menu: { rows: [album("Amnesiac (Deluxe)", "Radiohead", 2001)] }, albums: null }; } };
  const d = makeDiscography({ engine: () => ({ browse: async () => ({ rows: [] }) }), appSearch: () => appSearch, services: async () => ["qobuz"], artistKey: norm, normalize: norm, bareTitle: bare, log: { debug() {} } });
  assert.deepEqual(await d.editions("Radiohead", "Amnesiac", "pid"), []);
  fail = false;
  assert.equal((await d.editions("Radiohead", "Amnesiac", "pid")).length, 1);
});

test("versions: the album's grouped copies (lib/albumversions.js, item 64), the main one marked", async () => {
  const appSearch = { search: async (tag) => ({ tag, menu: { rows: [] }, albums: null }) };
  const d = makeDiscography({ engine: () => ({ browse: async () => ({ rows: [] }) }), appSearch: () => appSearch, services: async () => [],
    artistKey: norm, normalize: norm, bareTitle: bare, log: { debug() {} } });
  const recs = [{ offset: 1, title: "Mezzanine", subtitle: "Massive Attack", year: 1998, versionOf: 2 },
    { offset: 2, title: "Mezzanine", subtitle: "Massive Attack", year: 1998, extid: "qobuz:album:7", versionCount: 2 }];
  const routes = {};
  mountDiscography({ get: (p, f) => { routes[p] = f; } }, d, { connected: () => true, player: () => "pid", records: () => recs,
    record: (o) => recs.find((r) => r.offset === o), albumOut: (r) => ({ offset: r.offset, title: r.title }), artistKey: norm,
    copies: () => [recs[1], recs[0]], log: { debug() {} } });
  let out = null; const res = { status() { return res; }, json(j) { out = j; return res; } };
  await routes["/api/album/versions"]({ query: { offset: "1" } }, res);
  assert.deepEqual(out.versions.map((v) => [v.album.offset, v.source, !!v.current, !!v.main]), [[1, "library", true, false], [2, "qobuz", false, true]]);
});

test("item 67: a service's copy is a version unless it IS the library's import from that service — whatever the MPP marked", async () => {
  // the library has the album from Qobuz (an import); Qobuz's search finds that very album (marked as the library's),
  // TIDAL's finds its own copy, also marked as the library's by name — TIDAL's is a version, Qobuz's is not
  const appSearch = { search: async (tag) => ({ tag, menu: { rows: [tag === "qobuz"
    ? album("Your Favorite Toy", "Foo Fighters (2026)", 2026, { album_offset: 1, album: { offset: 1 } })
    : album("Your Favorite Toy", "Foo Fighters", 2026, { album_offset: 1, album: { offset: 1 }, url: "tidal://album:9" })] }, albums: null }) };
  const d = makeDiscography({ engine: () => ({ browse: async () => ({ rows: [] }) }), appSearch: () => appSearch, services: async () => ["qobuz", "tidal"],
    artistKey: norm, normalize: norm, bareTitle: bare, log: { debug() {} } });
  const recs = [{ offset: 1, title: "Your Favorite Toy", subtitle: "Foo Fighters", year: 2026, extid: "qobuz:album:77" }];
  const routes = {};
  mountDiscography({ get: (p, f) => { routes[p] = f; } }, d, { connected: () => true, player: () => "pid", records: () => recs,
    record: (o) => recs.find((r) => r.offset === o), albumOut: (r) => ({ offset: r.offset, title: r.title }), artistKey: norm, log: { debug() {} } });
  let out = null; const res = { status() { return res; }, json(j) { out = j; return res; } };
  await routes["/api/album/versions"]({ query: { offset: "1", debug: "1" } }, res);
  assert.deepEqual(out.versions.map((v) => [v.kind, v.source]), [["library", "qobuz"], ["service", "tidal"]]);
  const tidal = out.versions[1].row;
  assert.ok(tidal.url === "tidal://album:9" && tidal.album_offset === undefined && tidal.album === undefined, "TIDAL's copy opens as TIDAL's page");
  assert.deepEqual(out.looked.left.map((l) => [l.service, l.why]), [["qobuz", "the library's own import"]], "?debug=1 says what was left out and why");
});
