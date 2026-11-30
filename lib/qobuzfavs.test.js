"use strict";
// The Qobuz account's favourite albums (lib/lms.js qobuzFavoriteAlbums) against a stand-in LMS whose Qobuz plugin has
// MORE than one page of them (owner, bug-list item 54: an album in the favourites read as "not in Qobuz"): every page
// is read, not the first 500 alone.
const http = require("http");
const assert = require("node:assert/strict");
const { createLms } = require("./lms");

const TOTAL = 1203;
const row = (i) => ({ text: `Album ${i}\nArtist ${i} (2001)`, type: "playlist", params: { item_id: "f.a." + i } });
const go = (id) => ({ actions: { go: { cmd: ["qobuz", "items"], params: { item_id: id } } } });
const pages = [];
let failAt = -1;   // a page that doesn't come (Lyrion timing out part-way)
function answer(cmd) {
  if (cmd[0] !== "qobuz") return {};
  const id = (cmd.find((w) => String(w).startsWith("item_id:")) || "").slice(8);
  if (!id) return { count: 2, base: go(""), item_loop: [{ text: "Search", ...go("s") }, { text: "My Favorites", ...go("f") }] };
  if (id === "f") return { count: 2, base: go(""), item_loop: [{ text: "Albums", ...go("f.a") }, { text: "Artists", ...go("f.r") }] };
  if (id === "f.a") {
    const start = Number(cmd[2]), count = Number(cmd[3]);
    pages.push(start + "+" + count);
    if (start === failAt) return "CLOSE";
    const items = [];
    for (let i = start; i < Math.min(TOTAL, start + count); i++) items.push(row(i));
    return { count: TOTAL, base: { actions: { go: { cmd: ["qobuz", "items"], params: {} }, play: { cmd: ["qobuz", "playlist", "play"], params: {} } } }, item_loop: items };
  }
  return { count: 0, item_loop: [] };
}
const server = http.createServer((req, res) => {
  const parts = []; req.on("data", (d) => parts.push(d));
  req.on("end", () => { const b = JSON.parse(Buffer.concat(parts)); const a = answer(b.params[1]); if (a === "CLOSE") { req.socket.destroy(); return; } res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ id: b.id, result: a })); });
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const lms = createLms({ host: "127.0.0.1", port: server.address().port, timeoutMs: 3000 });
  const favs = await lms.qobuzFavoriteAlbums("aa:bb");
  assert.equal(favs.length, TOTAL, "every favourite, past the first page: " + favs.length + " (pages " + pages.join(", ") + ")");
  assert.equal(favs[TOTAL - 1].title, "Album " + (TOTAL - 1));
  assert.equal(favs[TOTAL - 1].itemId, "f.a." + (TOTAL - 1));
  assert.deepEqual(pages, ["0+500", "500+500", "1000+500"], "a page at a time");
  console.log("  [PASS] all " + TOTAL + " favourite albums read, 500 at a time");
  failAt = 500;
  assert.equal(await lms.qobuzFavoriteAlbums("aa:bb"), null, "a page that didn't come: not the list (item 58: it read as none, every heart ⊕)");
  failAt = -1;
  console.log("  [PASS] a walk that fails part-way is no answer, never an empty list");
  const { bareTitle, inLibrary } = require("./qobuzlibrary");
  assert.equal(bareTitle("10,000 Days (Hi-Res)"), "10,000 Days");
  assert.equal(bareTitle("* Undertow (Hi-Res) [E]"), "Undertow");
  assert.equal(bareTitle("Opiate [AI]"), "Opiate");
  assert.equal(bareTitle("Hi-Res Heroes"), "Hi-Res Heroes", "only the plugin's own mark, not a title's words");
  const recs = [{ offset: 9, title: "10,000 Days", subtitle: "TOOL", image_key: "td" }];
  assert.equal(inLibrary("10,000 Days (Hi-Res)", "TOOL (2006)", (t, a) => recs.find((r) => r.title === t && r.subtitle === a) || null).album_offset, 9);
  console.log("  [PASS] the plugin's own marks aside: 10,000 Days (Hi-Res) is the library's 10,000 Days");
  server.close();
  console.log("\n2/2 Qobuz favourites tests passed.");
})().catch((e) => { console.error("  [FAIL]", e.message); server.close(); process.exit(1); });
