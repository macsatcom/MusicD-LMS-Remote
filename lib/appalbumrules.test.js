"use strict";
// A Qobuz or TIDAL album's page says what the library page says (item 137): public/app-album-rules.js, the same rules and
// the same table as Mallard's core AppAlbumFacts.trackLine / lengths (StreamingAlbumTest) and ServiceLibraryRef.app.
const test = require("node:test");
const assert = require("node:assert/strict");
const { trackLine, lengths, refOf } = require("../public/app-album-rules.js");

const album = { title: "Pocket Full Of Kryptonite (Hi-Res)", subtitle: "Spin Doctors (1991)", about_artist: "Spin Doctors (1991)" };
const track = (title, subtitle) => ({ kind: "playable", title, subtitle, play: "p" });

test("a track's line is its artist where it isn't the album's, never the album's name", () => {
  assert.equal(trackLine(track("Two Princes", "Spin Doctors - Pocket Full Of Kryptonite"), album), "");
  assert.equal(trackLine(track("Two Princes", "Spin Doctors – Pocket Full Of Kryptonite (Hi-Res)"), album), "");
  assert.equal(trackLine(track("Two Princes", "Spin Doctors"), album), "");
  assert.equal(trackLine(track("Off My Line", "Spin Doctors feat. Biz Markie - Pocket Full Of Kryptonite"), album), "Spin Doctors feat. Biz Markie");
  assert.equal(trackLine(track("Untitled #1", "Sigur Rós - ( ) (2022 Remaster)"), { title: "( ) (2022 Remaster)", subtitle: "Various" }), "Sigur Rós");
  assert.equal(trackLine(track("x", "Jay-Z"), album), "Jay-Z");
});

test("each track its length, by place, else by title", () => {
  const rows = [{ kind: "text", title: "Disc 1" }, track("Jimmy Olsen's Blues"), track("What Time Is It?")];
  assert.deepEqual(lengths(rows, [{ title: "Jimmy Olsen's Blues", duration: 245 }, { title: "What Time Is It?", duration: 178.6 }]), [null, "4:05", "2:58"]);
  assert.deepEqual(lengths(rows, [{ title: "What time is it", duration: 178.6 }]), [null, null, "2:58"]);
});

test("the album is named to the plugin as its service library names it; a non-streaming album not at all", () => {
  assert.deepEqual(refOf({ album_page: true, title: "X", subtitle: "A (1991)", url: "tidal://album:77" }), { url: "tidal://album:77", title: "X", artist: "A (1991)" });
  assert.deepEqual(refOf({ album_page: true, title: "X", subtitle: "A · EP", service: "qobuz" }), { service: "qobuz", title: "X", artist: "A" });
  assert.equal(refOf({ album_page: true, title: "X", subtitle: "A", url: "spotify:album:1" }), null);
  assert.equal(refOf({ title: "X", service: "qobuz" }), null);
});
