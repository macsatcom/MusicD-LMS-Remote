"use strict";
// A classical Qobuz album as works and movements (item 138): public/app-album-rules.js split / works / trackLine, the same
// table as Mallard's core AppAlbumWorks (AppAlbumWorksTest): change one, change both.
const test = require("node:test");
const assert = require("node:assert/strict");
const { split, works, trackLine, numbers } = require("../public/app-album-rules.js");

const album = { title: "Mozart: The Complete Wind Concertos (Hi-Res)", subtitle: "Gli Angeli Genève, Stephan MacLeod (2026)",
  about_artist: "Gli Angeli Genève, Stephan MacLeod" };
const W1 = "Concerto for Bassoon and Orchestra in B-Flat Major, K.191", W2 = "Concerto for Oboe and Orchestra in C Major, K.314";
const workRow = (t, p) => ({ kind: "playable", title: t, subtitle: null, play: p, add: p + "+", go: p + "g" });
const head = (t) => ({ kind: "text", title: t, subtitle: null });
const mv = (t, who, work, p) => ({ kind: "playable", title: t, subtitle: `Gli Angeli Genève, Stephan MacLeod, ${who} - Mozart: The Complete Wind Concertos (Hi-Res) - ${work}`, play: p, tap_plays: true });
// Qobuz's album menu, as /api/apps/browse draws it (work rows "before")
const menu = [
  workRow("Wolfgang Amadeus Mozart: " + W1, "w1"), workRow("Wolfgang Amadeus Mozart: " + W2, "w2"),
  head("Wolfgang Amadeus Mozart: " + W1),
  mv("I. Allegro", "Giorgio Mandolesi", W1, "t1"), mv("II. Andante ma adagio", "Giorgio Mandolesi", W1, "t2"),
  head("Wolfgang Amadeus Mozart: " + W2),
  mv("I. Allegro aperto", "Emmanuel Laporte", W2, "t3"),
  head("--------"),
  { kind: "playable", title: "Bonus", subtitle: "Gli Angeli Genève, Stephan MacLeod - Mozart: The Complete Wind Concertos (Hi-Res)", play: "t4", tap_plays: true },
  head("Genre: Concertos"), head("Duration: 1:02:03"), head("Released at: 2026-10-10"),
];

test("the facts are the rows after the last track; a work's heading isn't one", () => {
  const s = split(menu);
  assert.deepEqual(s.facts, [["Genre", "Concertos"], ["Duration", "1:02:03"], ["Released at", "2026-10-10"]]);
  assert.equal(s.rows.length, 9);
});

test("the works, each with its own play, its composer off its name, its movements under it", () => {
  const rows = split(menu).rows;
  const out = works(rows);
  assert.deepEqual(out, [
    { work: { title: W1, composer: "Wolfgang Amadeus Mozart", play: "w1", add: "w1+", insert: null, full: "Wolfgang Amadeus Mozart: " + W1 }, tracks: [3, 4] },
    { i: 3, movement: true }, { i: 4, movement: true },
    { work: { title: W2, composer: "Wolfgang Amadeus Mozart", play: "w2", add: "w2+", insert: null, full: "Wolfgang Amadeus Mozart: " + W2 }, tracks: [6] },
    { i: 6, movement: true },
    { i: 8, movement: false },
  ]);
  assert.deepEqual(numbers(rows), [null, null, null, 1, 2, null, 3, null, 4]);
});

test("a movement's line is who plays it, not the album's artists, the album or the work", () => {
  assert.equal(trackLine(menu[3], album, W1), "Giorgio Mandolesi");
  assert.equal(trackLine(menu[8], album), "");
});

test("an album that isn't set out as works, or a disc's heading, is no work", () => {
  const t = (n) => ({ kind: "playable", title: n, subtitle: "A - X", play: n, tap_plays: true });
  assert.equal(works([t("a"), t("b")]), null);
  assert.equal(works([head("Disc 1"), t("a"), head("Disc 2"), t("b")]), null);
  assert.deepEqual(works([workRow("Symphony No. 5", "s"), t("I. Allegro"), t("II. Andante")]),
    [{ work: { title: "Symphony No. 5", composer: null, play: "s", add: "s+", insert: null }, tracks: [1, 2] }, { i: 1, movement: true }, { i: 2, movement: true }]);
});
