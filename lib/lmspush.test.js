"use strict";
// Lyrion's pushes turned into what the poll does (lib/lmspush.js, bug-list item 59), through a stand-in Cometd client.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeLmsPush, STATUS, FRESH_MS } = require("./lmspush");

function setup() {
  let t = 1000, hooks = null, live = false;
  const got = { players: [], changes: [], plugins: 0, subscribed: null, words: null };
  const push = makeLmsPush({ target: () => null, log: { debug() {}, info() {} }, now: () => t,
    onPlayer: (id, st) => got.players.push([id, st]), onChange: (why) => got.changes.push(why), onPlugins: () => { got.plugins++; },
    make: (d) => { hooks = d; got.words = d.statusWords; return { start() {}, stop() {}, players: (ids) => { got.subscribed = ids; }, get live() { return live; } }; } });
  return { push, got, hooks: () => hooks, live: (v) => { live = v; }, tick: (ms) => { t += ms; } };
}

test("a pushed status reads as the poll's (the same words, every 30 s too), and the poll leaves that player alone meanwhile", () => {
  const s = setup();
  assert.deepEqual(s.got.words, STATUS);
  assert.ok(STATUS.includes("tags:aldjyKcorTIYXu") && STATUS.includes("subscribe:30"));
  s.live(true);
  assert.equal(s.push.fresh("p1"), false, "nothing pushed yet: polled");
  s.hooks().onPlayer("p1", { mode: "play", time: 12.5, duration: 200, playlist_cur_index: 0, playlist_tracks: 3, playlist_loop: [{ title: "Angel", artist: "Massive Attack" }] });
  const [id, st] = s.got.players[0];
  assert.equal(id, "p1");
  assert.equal(st.mode, "play"); assert.equal(st.playing, true);
  assert.equal(st.time, 12.5); assert.equal(st.total, 3);
  assert.equal(s.push.fresh("p1"), true);
  s.tick(FRESH_MS + 1);
  assert.equal(s.push.fresh("p1"), false, "its pushes stopped: the poll takes it back");
  s.hooks().onPlayer("p1", {}); s.live(false);
  assert.equal(s.push.fresh("p1"), false, "the session down: polled");
});

test("scans, library changes and players coming or going run the poll's check now; a plugin's state asks its services again", () => {
  const s = setup();
  s.hooks().onEvent(["rescan", "done"]);
  s.hooks().onEvent(["rescan", "progress"]);
  s.hooks().onEvent(["library", "changed", "1"]);
  s.hooks().onEvent(["aa:bb", "client", "new"]);
  s.hooks().onEvent(["aa:bb", "client", "reconnect"]);
  s.hooks().onEvent(["aa:bb", "client", "irblaster"]);
  s.hooks().onServer({ lastscan: "1" });
  assert.deepEqual(s.got.changes, ["library", "library", "players", "players", "server"]);
  s.hooks().onEvent(["prefset", "server", "language", "FR"]);
  assert.equal(s.got.plugins, 0, "an ordinary setting: nothing");
  s.hooks().onEvent(["prefset", "plugin.state", "MallardHelper", "needs-install"]);
  assert.equal(s.got.plugins, 1);
});

test("the players named are the ones subscribed", () => {
  const s = setup();
  s.push.players(["p1", "p2"]);
  assert.deepEqual(s.got.subscribed, ["p1", "p2"]);
});

test("the pushed status asks with the very tags lib/lms.js playerStatus polls with", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "lms.js"), "utf8");
  const polled = /async function playerStatus[\s\S]*?\["status", "-", 1, "(tags:[^"]+)"\]/.exec(src);
  assert.ok(polled, "playerStatus's status words found");
  assert.equal(STATUS[3], polled[1]);
});
