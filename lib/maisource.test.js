// @ts-check
"use strict";
/*
 * Reviews and biographies name where their words are from (owner, 4 Dec, item 200: Lyrion's developer, Wikipedia's licence):
 * lib/maisource.js reads it from the Music & Artist Information plugin's `html:1` answer, MaiSource.pm the same in the
 * plugin (lms-plugin/test/parity.pl runs it), and every screen of both apps says it as Material does, "(Source: Wikipedia)",
 * over the plugin's own line — the share card the source alone.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const M = require("./maisource");
const root = path.join(__dirname, "..");
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), "utf8");

/** The plugin's answers to [calls] ({ module, fn, args }). @param {any[]} calls */
function perl(calls) {
  const out = execFileSync("perl", [path.join(root, "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 });
  return JSON.parse(out.toString("utf8"));
}

// The plugin's answers as its own code makes them (Wikipedia.pm, Common.pm getExternalLinks, AlbumInfo.pm renderReview,
// LFM.pm getBiography, ArtistInfo.pm's generated biography).
const CSS = '<link rel="stylesheet" type="text/css" href="/plugins/MusicArtistInfo/html/mai.css" />';
const LINKS = '<h4>More online sources</h4><ul class="maiExternalLinksList"><li><a href="https://musicbrainz.org/release-group/1" target="_blank">MusicBrainz</a></li>'
  + '<li><a href="https://en.wikipedia.org/wiki/OK_Computer" target="_blank">Wikipedia</a></li></ul>';
const WIKI = CSS + '<p><b>OK Computer</b> is the third studio album by the English rock band Radiohead, released on 21 May 1997.</p>\n'
  + '<p>It was recorded in Oxfordshire and Bath.</p><div>(Source: Wikipedia)</div>' + LINKS;
const LASTFM = '<p>Slowdive are an English rock band formed in Reading in 1989, long enough. <a href="https://www.last.fm/music/Slowdive">Read more on Last.fm</a>. '
  + 'User-contributed text is available under the Creative Commons By-SA License; additional terms may apply.</p>';
const CASES = [
  WIKI,
  '<h4>Jane Writer</h4>' + WIKI,
  CSS + '<p>Ein Album, das lang genug ist, um vierzig Zeichen zu haben, und mehr.</p><div>(Quelle : Wikipedia)</div>',
  CSS + '<p>Un album assez long pour faire quarante caractères et plus encore.</p><div>(来源：Wikipedia)</div>' + LINKS,
  '<p>The Bends quotes "(Source: nothing)" in its middle, and goes on long enough.</p><div>(Source: Wikipedia)</div>',
  LASTFM,
  LASTFM + LINKS,
  CSS + '<p>A biography generated for an artist, long enough to be shown here.</p><span class="maiAIHint">Generated with AI.</span>',
  '<p>A review from a file beside the music, long enough to count as one.</p>',
  '<div>(Source: Wikipedia)</div><p>Too short.</p>',
  "", null, 0, "Plain text with no markup at all, but long enough to be a review.",
  'Line one of a text hard-wrapped by the\nplugin at a fixed width, joined again.<div>(Source: Wikipedia)</div>',
];

test("the source, its page and the plain words, from the plugin's web answer", () => {
  assert.deepEqual(M.parse(WIKI), { text: "OK Computer is the third studio album by the English rock band Radiohead, released on 21 May 1997.\n\nIt was recorded in Oxfordshire and Bath.",
    origin: "Wikipedia", originUrl: "https://en.wikipedia.org/wiki/OK_Computer" });
  assert.equal(M.parse(CASES[1]).text.split("\n")[0], "Jane Writer", "the author first, as the plugin's plain answer has it");
  assert.deepEqual([M.parse(CASES[2]).origin, M.parse(CASES[2]).originUrl], ["Wikipedia", null], "translated words; no list, no page");
  assert.equal(M.parse(CASES[3]).origin, "Wikipedia", "a full-width colon");
  assert.match(M.parse(CASES[4]).text, /"\(Source: nothing\)" in its middle/, "only the plugin's own line, the last, is taken");
  assert.deepEqual([M.parse(LASTFM).origin, M.parse(LASTFM).originUrl], ["Last.fm", "https://www.last.fm/music/Slowdive"]);
  assert.match(M.parse(LASTFM).text, /Read more on Last\.fm\. User-contributed text is available under the Creative Commons/, "Last.fm's own credit stays");
  assert.deepEqual([M.parse(CASES[7]).origin, M.parse(CASES[8]).origin], [null, null], "no source said: none");
  assert.match(M.parse(CASES[7]).text, /Generated with AI\.$/, "the plugin's note on a generated biography stays");
  assert.doesNotMatch(M.parse(WIKI + LINKS).text || "", /More online sources|MusicBrainz|mai\.css/);
  assert.equal(M.parse(CASES[9]).text, null, "a one-liner is no review");
  assert.equal(M.maiRead({ albumreview: WIKI }, "albumreview").origin, "Wikipedia");
  assert.equal(M.maiRead({ error: "Not found", biography: LASTFM }, "biography"), null, "the plugin's error is none");
  assert.equal(M.maiRead({ biography: "<p>Short.</p>" }, "biography"), null);
  assert.equal(M.sourceLine("Wikipedia"), "(Source: Wikipedia)");
});

test("the plugin reads it the same", () => {
  assert.deepEqual(perl(CASES.map((c) => ({ module: "MaiSource", fn: "parse", args: [c] }))), CASES.map((c) => M.parse(c)), "parse");
  const R = [{ albumreview: WIKI }, { biography: LASTFM }, { error: "Not found", albumreview: WIKI }, { text: WIKI }, {}, null, { albumreview: "<p>x</p>" }];
  for (const f of ["albumreview", "biography"])
    assert.deepEqual(perl(R.map((r) => ({ module: "MaiSource", fn: "maiRead", args: [r, f] }))), R.map((r) => M.maiRead(r, f)), "maiRead " + f);
});

test("both ask the plugin for its web answer, and pass the source on", () => {
  assert.match(read("lib/albuminfo.js"), /"albumreview", "album_id:" \+ albumId, "html:1"\][\s\S]*"biography", "artist:" \+ name, "html:1"\]/);
  assert.match(read("lms-plugin/MallardHelper/ApiExtras.pm"), /"album_id:\$a->\{albumId\}", 'html:1'\][\s\S]*descriptionOrigin => /);
  assert.match(read("lms-plugin/MallardHelper/ApiArtistInfo.pm"), /"artist:\$name", 'html:1'\][\s\S]*origin => \$bio->\{origin\}/);
  assert.match(read("index.js"), /descriptionOrigin: review \? review\.origin/);
});

test("every screen says it as Material does, over the plugin's line; the card the source alone (both apps)", () => {
  const line = /\(src\.origin|\.origin \? "\(Source: " \+ [\w.]+ \+ "\)\\n" : ""\) \+ /;
  for (const f of ["public/album-page.js", "public/display.js"]) assert.match(read(f), line, f);
  const app = read("public/app.js");
  assert.match(app, /extras\.album\.descriptionOrigin \? "\(Source: " \+ extras\.album\.descriptionOrigin \+ "\)\\n" : ""\) \+ "Review: "/);
  assert.match(app, /info\.bio\.origin \? "\(Source: " \+ info\.bio\.origin \+ "\)\\n" : ""\) \+ "Bio: "/);
  assert.match(read("public/shelf-about.js"), /<p class="ov-from">\(Source: \$\{esc\(r\.origin\)\}\)<\/p>/);
  assert.match(read("public/share-sheet.js"), /f\.reviewSource = a\.descriptionOrigin \? "\(Source: " \+ a\.descriptionOrigin \+ "\)" : "";/);
  const kt = read("android/core/src/main/kotlin/com/musicd/mallard/client/AlbumExtras.kt");
  assert.match(kt, /fun line\(origin: String\?\): String\? = .*"\(Source: \$it\)"/, "Mallard's words are the same");
  assert.match(read("android/core/src/main/kotlin/com/musicd/mallard/client/ShareCard.kt"), /Credits\.line\(a\?\.let \{ text\(it, "descriptionOrigin"\) \}\)/);
  for (const f of ["ArtistTabs.kt", "AlbumWide.kt"]) assert.match(read("android/app/src/main/java/com/musicd/mallard/" + f), /bio\??\.credit/, f);
});
