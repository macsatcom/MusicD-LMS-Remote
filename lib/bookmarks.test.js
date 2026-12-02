// @ts-check
"use strict";
/*
 * The Library's bookmarks (lib/bookmarks.js, lib/bookmark-routes.js; bug-list item 82): a named view kept in
 * data/bookmarks.json — made, renamed in place, saved over by name, capped, deleted — and its routes' answers.
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const express = require("express");
const makeBookmarks = require("./bookmarks");
const { mountBookmarks } = require("./bookmark-routes");

const SORTS = ["album", "artist", "year", "random"], PLAYEDS = ["any", "never", "6", "12"];

test("a bookmark is a named view: made, renamed in place, saved over by name, never past the cap", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bm-"));
  try {
    const b = makeBookmarks({ dataDir: dir, sorts: SORTS, playeds: PLAYEDS });
    const a = b.put({ name: " Hi-res jazz ", view: { sort: "year", dir: "desc", genre: ["Jazz"], bits: ["24"] } });
    assert.ok(a && a.name === "Hi-res jazz" && a.view.sort === "year" && a.view.genre[0] === "Jazz");
    assert.strictEqual(b.put({ name: "Bad sort", view: { sort: "nope" } }).view.sort, "album", "a sort the Library hasn't: its default");
    const r = b.put({ id: a.id, name: "Jazz, hi-res", view: a.view });
    assert.ok(r && r.id === a.id && r.at === a.at && b.list()[0].name === "Jazz, hi-res", "renamed in its place");
    const over = b.put({ name: "JAZZ, HI-RES", view: { sort: "artist" } });
    assert.ok(over && over.id === a.id && b.list().length === 2 && b.list()[0].view.sort === "artist", "the same name: saved over");
    for (let i = b.list().length; i < makeBookmarks.MAX; i++) assert.ok(b.put({ name: "B" + i, view: {} }));
    assert.strictEqual(b.put({ name: "One more", view: {} }), null, "full");
    assert.ok(b.remove(a.id) && !b.remove(a.id) && b.list().length === makeBookmarks.MAX - 1);
    assert.ok(Array.isArray(JSON.parse(fs.readFileSync(path.join(dir, "bookmarks.json"), "utf8"))));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the routes: list, save, delete, and what they refuse", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bm-"));
  const app = express(); app.use(express.json());
  mountBookmarks(app, { bookmarks: makeBookmarks({ dataDir: dir, sorts: SORTS, playeds: PLAYEDS }) });
  const srv = await new Promise((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const port = /** @type {any} */ (srv).address().port;
  const call = (method, p, body) => new Promise((resolve) => {
    const req = http.request({ port, path: p, method, headers: { "Content-Type": "application/json" } }, (res) => {
      let t = ""; res.on("data", (d) => t += d); res.on("end", () => resolve({ status: res.statusCode, j: JSON.parse(t || "{}") }));
    });
    if (body) req.write(JSON.stringify(body)); req.end();
  });
  try {
    assert.deepStrictEqual((await call("GET", "/api/bookmarks")).j, { bookmarks: [], max: 50 });
    assert.strictEqual((await call("POST", "/api/bookmarks", { name: "  ", view: {} })).status, 400);
    const made = await call("POST", "/api/bookmarks", { name: "Unplayed", view: { played: "never" } });
    assert.ok(made.status === 200 && made.j.ok && made.j.bookmark.view.played === "never");
    assert.strictEqual((await call("GET", "/api/bookmarks")).j.bookmarks.length, 1);
    assert.strictEqual((await call("POST", "/api/bookmarks/delete", { id: "nope" })).status, 404);
    assert.strictEqual((await call("POST", "/api/bookmarks/delete", {})).status, 400);
    assert.strictEqual((await call("POST", "/api/bookmarks/delete", { id: made.j.bookmark.id })).status, 200);
    assert.strictEqual((await call("GET", "/api/bookmarks")).j.bookmarks.length, 0);
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
