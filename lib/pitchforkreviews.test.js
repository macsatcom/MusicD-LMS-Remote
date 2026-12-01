"use strict";
// Pitchfork Reviews (SimonArnold002) as the app's own screens (lib/pitchforkreviews.js), through the real engine with
// rows shaped as its Browse.pm makes them. Above all: NO REVIEW TEXT reaches a client (UK-law rule, CLAUDE.md).
const test = require("node:test");
const assert = require("node:assert/strict");
const makeApps = require("./apps");
const { mppHooks } = require("./mpphooks");
const PF = require("./pitchforkreviews");

const log = { debug() {}, warn() {}, info() {}, trace: null };
const RECS = [{ offset: 7, title: "Mezzanine", subtitle: "Massive Attack", extid: null, image_key: "mz" }];
const deps = { records: () => RECS, findRecordByName: (t, a) => RECS.find((r) => r.title === t && r.subtitle === a) || null };
const I = (n) => "plugins/PitchforkReviews/html/images/" + n;
const SECRET = "SECRETPROSE";

/** A page of Best New Music as the plugin answers it (Browse.pm fetchFeed + _reviewRow + _line2). */
const FEED = { count: 7, item_loop: [
  { text: "Options", type: "text" },
  { text: "Refresh", type: "link", image: I("pfr-refresh_MTL_icon_refresh.png"), actions: { go: { cmd: ["pitchforkreviews", "items"], params: { item_id: "0.1" }, nextWindow: "refresh" } } },
  { text: "View: Genre (tap to change)", type: "link", image: I("pfr-sort_MTL_icon_sort.png"), actions: { go: { cmd: ["pitchforkreviews", "items"], params: { item_id: "0.2" }, nextWindow: "refresh" } } },
  { text: "Electronic", type: "text", image: I("PitchforkReviewsIcon_svg.png") },
  { text: "Massive Attack - Mezzanine\nScore 9.0/10 · 20 Apr 1998 · Electronic - " + SECRET + " a record of 9.9/10 dread", type: "playlist", extid: "qobuz:album:111",
    presetParams: { favorites_url: "qobuz://album:111?cover=x&a=Massive%20Attack&al=Mezzanine%20(Deluxe)&y=1998" }, image: "/imageproxy/https%3A%2F%2Fcdn.example%2Fmz.jpg/image.jpg",
    params: { item_id: "0.4" }, actions: { go: { cmd: ["pitchforkreviews", "items"], params: { item_id: "0.4" } }, play: { cmd: ["pitchforkreviews", "playlist", "play"], params: { item_id: "0.4" } } } },
  { text: "Floating Points - Promises\nScore 8.6/10 · 26 Mar 2021 - " + SECRET + " ambient", type: "link", image: "https://media.example/promises.jpg",
    actions: { go: { cmd: ["pitchforkreviews", "items"], params: { item_id: "0.5" } } } },
  { text: "Run - DMC - Raising Hell\nScore 10.0/10 - " + SECRET, type: "playlist", presetParams: { favorites_url: "tidal://album:9?a=Run%20-%20DMC&al=Raising%20Hell" },
    image: "https://media.example/rh.jpg", params: { item_id: "0.6" }, actions: { go: { cmd: ["pitchforkreviews", "items"], params: { item_id: "0.6" } } } }] };
const YEAR = { count: 1, item_loop: [{ text: "1. Floating Points - Promises\n2021 · Electronic - " + SECRET, type: "link", image: "https://media.example/promises.jpg",
  actions: { go: { cmd: ["pitchforkreviews", "items"], params: { item_id: "3.1" } } } }] };
// as Lyrion answers it: the page is titled with the row's WHOLE label (its review text too), and a text window can carry it
const DETAIL = { count: 3, window: { text: "Massive Attack - Mezzanine\nScore 9.0/10 · 20 Apr 1998 - " + SECRET + " dread", textarea: SECRET + " in a text box", windowStyle: "text_list" },
  item_loop: [{ text: SECRET + " the whole capsule", type: "text" },
  { text: "Read the full review", weblink: "https://pitchfork.com/reviews/albums/x/", image: I("pitchfork-logo.png") },
  { text: "Genre: Electronic", type: "text" }] };

const TOP = { count: 3, item_loop: ["0", "3", "0.5"].map((id) => ({ text: "Page " + id, type: "link", image: I("menu-best-new-music.png"),
  actions: { go: { cmd: ["pitchforkreviews", "items"], params: { item_id: id } } } })) };
function engine() {
  return makeApps({ log, ...mppHooks(deps), request: async (pid, words) => {
    if (words[0] === "myapps") return { item_loop: [{ text: "Pitchfork Reviews", actions: { go: { cmd: ["pitchforkreviews", "items"], params: { menu: "pitchforkreviews" } } } }] };
    if (words[0] === "radios") return { item_loop: [] };
    const id = (words.find((w) => String(w).startsWith("item_id:")) || "").slice(8);
    return id === "" ? TOP : id === "0" ? FEED : id === "3" ? YEAR : id === "0.5" ? DETAIL : { item_loop: [] };
  } });
}
/** A page of the plugin, opened as the apps open it: its list, its top menu, the row for [id]. @param {string} id */
async function open(id) {
  const e = engine();
  const top = await e.browse((await e.list("aa:bb")).apps[0].go, "aa:bb", 0, 100);
  return e.browse(top.rows.find((r) => r.title === "Page " + id).go, "aa:bb", 0, 100);
}

test("NO review text leaves the engine: not on a tile, a line, a subtitle or a detail page", async () => {
  for (const id of ["0", "3", "0.5"]) {
    const m = await open(id);
    assert.ok(!JSON.stringify(m).includes(SECRET), "review text in " + id + ": " + JSON.stringify(m).slice(0, 300));
    assert.ok(!JSON.stringify(m).includes("dread"));
  }
});

test("each review is an album tile: its title over its artist and score; Refresh and the view toggle are lines above", async () => {
  const m = await open("0");
  assert.equal(m.layout, "albums");
  const tiles = m.rows.filter((r) => !r.line), lines = m.rows.filter((r) => r.line);
  assert.deepEqual(tiles.map((r) => [r.title, r.subtitle]), [["Mezzanine", "Massive Attack · 9.0"], ["Promises", "Floating Points · 8.6"], ["Raising Hell", "Run - DMC · 10.0"]],
    "an artist with \" - \" in their name splits by the url's &a=");
  assert.deepEqual(lines.map((r) => [r.title, r.kind]), [["Refresh", "do"], ["View: Genre (tap to change)", "do"]]);
  assert.equal(m.total, m.rows.length, "the count is what is shown: no \"More\" re-reading rows (the withheld header and divider)");
});

test("a review the library has opens the app's own album page; a year's list keeps its rank", async () => {
  const m = await open("0");
  assert.equal(m.rows.find((r) => r.title === "Mezzanine").album_offset, 7, "found by the url's names (the service title differs: \"(Deluxe)\" from the label)");
  const y = await open("3");
  assert.equal(y.rows[0].title, "1. Promises");
  assert.equal(y.rows[0].subtitle, "Floating Points", "no score on a year's row: none is made up");
});

test("the score is read only at the start of the second line, never out of prose", () => {
  assert.equal(PF.SCORE.exec("Score 8.4/10 · 1 Jan 2020 - text")[1], "8.4");
  assert.equal(PF.SCORE.exec("Cijfer 7.0/10")[1], "7.0", "the word is translated");
  assert.equal(PF.SCORE.exec("2021 · Electronic - rated 9.0/10 by everyone"), null);
  assert.equal(PF.SCORE.exec("A record - Score 9.0/10"), null);
});
