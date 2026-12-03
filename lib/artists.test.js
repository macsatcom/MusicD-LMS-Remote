"use strict";
// EVERY ARTIST (bug-list item 161): the Artists button's list — every act the albums are credited to, one per identity,
// how many albums, the first album's cover; A to Z as a shelf files them, most albums, or at random (pages hold);
// found by part of a name. lib/artists.js and the plugin's Artists.pm answer the same; both apps put the button after
// Library (before Shelf or Search) and open this list.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const search = require("./search");
const { artistsPage } = require("./artists");

const perl = (/** @type {any[]} */ calls) => JSON.parse(execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls) }).toString("utf8"));
let off = 0;
const rec = (/** @type {string} */ title, /** @type {string} */ artist, /** @type {string|null} */ key) => {
  const r = search.indexRecord({ id: "a" + off, offset: off++, title, subtitle: artist, year: 2000, coverId: key });
  return { subtitle: r.subtitle, artistNames: r.artistNames, image_key: r.image_key };
};
const RECS = [
  rec("OK Computer", "Radiohead", "c1"), rec("Kid A", "Radiohead", "c2"), rec("Revolver", "The Beatles", null), rec("Abbey Road", "The Beatles", "c4"),
  rec("Funhouse", "P!nk", "c5"), rec("Try This", "Pink", "c6"), rec("Collab", "Björk & Thom Yorke", "c7"), rec("Song", "Radiohead feat. Björk", null),
  rec("Same & Same", "Air & Air", "c9"), rec("Anthology", "ABBA", "c10"), rec("Selected Works", "Aphex Twin", ""),
];

test("one tile per act: names split, identities folded, albums counted, the first cover", () => {
  const page = artistsPage(RECS, {});
  const by = Object.fromEntries(page.artists.map((a) => [a.name, a]));
  assert.equal(page.total, 8);
  assert.deepEqual(by.Radiohead, { name: "Radiohead", albumCount: 3, image_key: "c1" });
  assert.equal(by["P!nk"].albumCount, 2, "P!nk and Pink are one act, under the first spelling");
  assert.ok(!by.Pink);
  assert.equal(by.Björk.albumCount, 2, "a featured act is an artist too");
  assert.equal(by["The Beatles"].image_key, "c4", "the first album with a cover");
  assert.equal(by.Air.albumCount, 1, "\"Air & Air\" is one credit");
  assert.equal(by["Aphex Twin"].image_key, null);
});

test("A to Z as a shelf files them, most albums, at random (the same seed, the same order), found, paged", () => {
  assert.deepEqual(artistsPage(RECS, { sort: "az" }).artists.map((a) => a.name), ["ABBA", "Air", "Aphex Twin", "The Beatles", "Björk", "P!nk", "Radiohead", "Thom Yorke"]);
  assert.deepEqual(artistsPage(RECS, { sort: "albums" }).artists.slice(0, 4).map((a) => a.name), ["Radiohead", "The Beatles", "Björk", "P!nk"]);
  // item 163: Z to A, and fewest albums first (ties A to Z)
  assert.deepEqual(artistsPage(RECS, { sort: "za" }).artists.map((a) => a.name), ["Thom Yorke", "Radiohead", "P!nk", "Björk", "The Beatles", "Aphex Twin", "Air", "ABBA"]);
  assert.deepEqual(artistsPage(RECS, { sort: "fewest" }).artists.map((a) => a.name), ["ABBA", "Air", "Aphex Twin", "Thom Yorke", "The Beatles", "Björk", "P!nk", "Radiohead"]);
  const r1 = artistsPage(RECS, { sort: "random", seed: "7" }).artists.map((a) => a.name);
  assert.deepEqual(artistsPage(RECS, { sort: "random", seed: "7" }).artists.map((a) => a.name), r1);
  assert.notDeepEqual(artistsPage(RECS, { sort: "random", seed: "8" }).artists.map((a) => a.name), r1);
  assert.deepEqual(artistsPage(RECS, { q: "pink" }).artists.map((a) => a.name), ["P!nk"], "found by identity");
  assert.deepEqual(artistsPage(RECS, { q: "bjo" }).artists.map((a) => a.name), ["Björk"]);
  const p = artistsPage(RECS, { offset: "6", limit: "5" });
  assert.deepEqual([p.offset, p.total, p.artists.length], [6, 8, 2]);
  assert.deepEqual(artistsPage(RECS, { offset: "99" }).artists, [], "past the end: an empty page");
});

test("the plugin answers the same", () => {
  const ASKS = [{}, { sort: "albums" }, { sort: "za" }, { sort: "fewest" }, { sort: "fewest", q: "b" }, { sort: "random", seed: "7" }, { sort: "random" }, { sort: "nope", q: "the" }, { q: "pink" }, { q: "BJÖ" },
    { offset: "3", limit: "2" }, { offset: "-4", limit: "0" }, { offset: "99" }, { limit: "abc", sort: "az" }];
  assert.deepEqual(perl(ASKS.map((a) => ({ module: "Artists", fn: "artistsPage", args: [RECS, a] }))), ASKS.map((a) => artistsPage(RECS, a)));
});

test("both apps: Artists after Library, before Shelf and Search, opening the list", () => {
  const read = (/** @type {string} */ f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const html = read("public/index.html");
  const ids = [...html.slice(html.indexOf('id="touch-nav"')).matchAll(/id="(tnav-[a-z]+)"/g)].map((m) => m[1]).slice(0, 6);
  assert.deepEqual(ids, ["tnav-menu", "tnav-home", "tnav-library", "tnav-artists", "tnav-shelf", "tnav-search"]);
  assert.ok(/\/api\/artists\?/.test(read("public/artists-wall.js")) && /artists-wall\.js/.test(html), "the web page draws the list");
  const nav = read("android/app/src/main/java/com/musicd/mallard/TouchNav.kt");
  const at = (/** @type {string} */ w) => nav.indexOf("R.drawable.tn_" + w);
  assert.ok(at("library") > 0 && at("library") < at("artists") && at("artists") < at("shelf") && at("shelf") < at("search"), "Mallard's bar in the same order");
  assert.ok(/ArtistsScreen\(/.test(read("android/app/src/main/java/com/musicd/mallard/ShellRoutes.kt")), "Mallard opens its Artists screen");
});
