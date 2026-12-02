"use strict";
// Each album's added time, format and genre from Lyrion's own database through Mallard helper 1.3.0 (lib/helperfacts.js,
// bug-list item 70), and the track sweep whenever the helper can't give them — never a half-read library.
const test = require("node:test");
const assert = require("node:assert/strict");
const { albumFacts, PAGE } = require("./helperfacts");

/** A stand-in LMS: [albums] albums, the helper there or not, a page that fails on demand. */
function lms({ albums = 2500, helper = true, failAt = -1, factless = -1 } = {}) {
  const asked = [];
  let swept = 0;
  return {
    asked, swept: () => swept,
    async request(player, cmd) {
      asked.push(cmd.join(" "));
      if (cmd[0] === "can") return { _can: helper ? 1 : 0 };
      const [, , start, count] = cmd;
      if (start === failAt) throw new Error("socket hang up");
      const loop = [];
      for (let i = start; i < Math.min(albums, start + count); i++) {
        loop.push({ id: i + 1, album: "A" + i, facts: i === 7 ? {} : { added: 1700000000 + i, type: "flc", bitrate: "1411kbps CBR", samplerate: 44100, samplesize: i % 2 ? 24 : 16, tracknum: 1, genre: "Jazz", ...(i === 2 ? { genres: ["Jazz", "Blues"] } : {}), ...(i === 3 ? { channels: 6 } : {}), playcount: i % 3, lastplayed: i % 3 ? 1730000000 + i : null } });
      }
      return { count: albums, facts: start === factless ? 0 : 1, albums_loop: loop };
    },
    async albumAddedTimes() { swept++; return { added: new Map([["1", 1]]), format: new Map() }; },
  };
}

test("with the helper: every album's facts, a page of 1000 at a time, and no track sweep", async () => {
  const l = lms();
  const f = await albumFacts(l);
  assert.equal(f.from, "helper");
  assert.equal(l.swept(), 0, "the track sweep is not run");
  assert.deepEqual(l.asked, ["can mallard albums ?", "mallard albums 0 1000 tags:", "mallard albums 1000 1000 tags:", "mallard albums 2000 1000 tags:"], "3 pages for 2,500 albums (the sweep: ~120)");
  assert.equal(PAGE, 1000);
  assert.equal(f.added.size, 2499, "every album with tracks (#8 has none)");
  assert.equal(f.added.get("1"), 1700000000);
  assert.deepEqual(f.format.get("2"), { type: "flc", bitrate: "1411kbps CBR", rate: 44100, bits: 24, track: 1, genre: "Jazz" }, "the sweep's own shape: index.js stamps it as before");
  assert.deepEqual(f.format.get("3"), { type: "flc", bitrate: "1411kbps CBR", rate: 44100, bits: 16, track: 1, genre: "Jazz", genres: ["Jazz", "Blues"] }, "every genre, when the plugin gives them (1.5.3)");
  assert.deepEqual(f.format.get("4"), { type: "flc", bitrate: "1411kbps CBR", rate: 44100, bits: 24, track: 1, genre: "Jazz", channels: 6 }, "its channels, when the plugin gives them (item 84)");
  assert.equal(f.format.has("8"), false, "an album with no tracks: no format, not a made-up one");
  assert.deepEqual(f.plays && f.plays.get("2"), { count: 1, last: 1730000001 });
  assert.deepEqual(f.plays && f.plays.get("1"), { count: 0, last: null });
});

test("without the helper's command, or a page that can't give its facts: the track sweep, as before", async () => {
  for (const [why, o] of /** @type {[string, any][]} */ ([["no helper (or an older one)", { helper: false }], ["a page fails", { failAt: 1000 }], ["a page without its facts", { factless: 2000 }]])) {
    const l = lms(o);
    const f = await albumFacts(l);
    assert.equal(f.from, "sweep", why);
    assert.equal(l.swept(), 1, why + ": swept once");
    assert.equal(f.added.get("1"), 1, why + ": the sweep's answer, not a half-read one");
  }
});

test("an empty library: one page, nothing in it", async () => {
  const l = lms({ albums: 0 });
  const f = await albumFacts(l);
  assert.equal(f.from, "helper");
  assert.equal(f.added.size, 0);
  assert.equal(l.asked.length, 2);
});
