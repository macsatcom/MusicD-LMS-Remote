// @ts-check
"use strict";
// Item 124: Listen Later's albums saved before item 110 have no picture; their cover is found by the row's album id.
const test = require("node:test");
const assert = require("node:assert");
const { coversMore } = require("./listenlatercovers");
const { asAlbum } = require("./listenlater");

test("a saved album with no picture is marked with its service and album id", () => {
  const own = "plugins/ListenLater/html/images/later.png";
  assert.deepEqual(asAlbum({ type: "playlist", text: "A – B (2020)", icon: own, extid: "qobuz:album:0060253" }).mpp_cover, { service: "qobuz", id: "0060253" });
  assert.deepEqual(asAlbum({ type: "playlist", text: "A – B", extid: "wimp:album:123" }).mpp_cover, { service: "tidal", id: "123" });
  assert.equal(asAlbum({ type: "playlist", text: "A – B", image: "https://x/y.jpg", extid: "tidal:album:1" }).mpp_cover, undefined, "its own picture wins");
  assert.equal(asAlbum({ type: "playlist", text: "A – B", extid: "qobuz:" }).mpp_cover, undefined, "no album id");
  assert.equal(asAlbum({ type: "playlist", text: "A – B", extid: "deezer:album:9" }).mpp_cover, undefined, "only Qobuz and TIDAL");
});

test("the cover is asked once, kept, and put on the row as its picture", async () => {
  const asked = [];
  const more = coversMore({ cover: async (s, id) => { asked.push(s + ":" + id); return id === "1" ? "https://static.qobuz.com/1.jpg" : null; } });
  const page = () => ({ item_loop: [{ text: "a", mpp_cover: { service: "qobuz", id: "1" } }, { text: "b", mpp_cover: { service: "tidal", id: "2" } }, { text: "c", image: "/music/ab/cover" }] });
  const r = await more(page());
  assert.equal(r.item_loop[0].image, "https://static.qobuz.com/1.jpg");
  assert.equal(r.item_loop[1].image, undefined, "a miss leaves the tile blank");
  assert.equal(r.item_loop[2].image, "/music/ab/cover");
  assert.ok(r.item_loop.every((/** @type {any} */ it) => !("mpp_cover" in it)), "the mark never reaches the apps");
  const again = await more(page());
  assert.equal(again.item_loop[0].image, "https://static.qobuz.com/1.jpg");
  assert.deepEqual(asked, ["qobuz:1", "tidal:2"], "a hit and a miss are both kept");
});

test("a slow service doesn't hold the page, and its answer is there next time", async () => {
  let release = (/** @type {string} */ _u) => {};
  const more = coversMore({ wait: 20, cover: () => new Promise((res) => { release = res; }) });
  const page = () => ({ item_loop: [{ mpp_cover: { service: "qobuz", id: "7" } }] });
  const r = await more(page());
  assert.equal(r.item_loop[0].image, undefined);
  release("https://x/7.jpg");
  await new Promise((res) => setTimeout(res, 5));
  assert.equal((await more(page())).item_loop[0].image, "https://x/7.jpg");
});

test("a helper that throws is a miss, never a failed page", async () => {
  const more = coversMore({ cover: () => { throw new Error("the helper reader isn't made"); } });
  const r = await more({ item_loop: [{ mpp_cover: { service: "qobuz", id: "1" } }] });
  assert.equal(r.item_loop[0].image, undefined);
});
