// @ts-check
// A classical album set out as works and movements (owner, 3 Dec, item 131; Mandarin's WorksTests): from Lyrion's work
// (tag b) where it keeps one, else from the titles; the head's composers, conductor and performers from the roles (tag A);
// and the album page's answer carrying them. Every case runs on the server (lib/works.js) and the plugin (Works.pm) alike.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { execFileSync } = require("child_process");
const W = require("./works");
const LV = require("./libraryview");

/** @param {any[]} calls */
const perl = (calls) => JSON.parse(execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls), maxBuffer: 64 << 20 }).toString());

/** A track as tracksForRecord gives it (trackRecord + rolesOf). @param {string} title @param {any} [o] */
const T = (title, o = {}) => ({ title, artist: o.artist || "Kronos Quartet", disc: o.disc ?? 1, duration: 60, work: o.work || null,
  composer: o.composer || null, conductor: o.conductor || null, band: o.band || null });
/** Both sides' group(); asserts they agree. @param {string} artist @param {any[]} tracks */
function group(artist, tracks) {
  const js = JSON.parse(JSON.stringify(W.group(tracks, artist)));
  const [pl] = perl([{ module: "Works", fn: "group", args: [tracks, artist] }]);
  assert.deepEqual(pl, js, "the plugin groups as the server does");
  return js;
}
const titles = (/** @type {any} */ r) => r.groups.map((/** @type {any} */ g) => g.title);
const movements = (/** @type {any} */ g) => g.movements.map((/** @type {any} */ m) => m.title);

test("from Lyrion's work: a one-track work, and a work of four movements, the work's name off each title's front", () => {
  const q1 = "String Quartet No. 1, Op. 62 \"Already It Is Dusk\"", q2 = "String Quartet No. 2, Op. 64 \"Quasi una fantasia\"";
  const c = { composer: "Henryk Górecki" };
  const r = group("Kronos Quartet", [T(q1, { ...c, work: q1 }), T(q2 + ": I. Largo sostenuto – Mesto", { ...c, work: q2 }),
    T(q2 + ": II. Deciso – Energico", { ...c, work: q2 }), T(q2 + " - III. Arioso", { ...c, work: q2 }), T("IV. Allegro", { ...c, work: q2 })]);
  assert.deepEqual(titles(r), [q1, q2]);
  assert.deepEqual(movements(r.groups[0]), [q1]);
  assert.equal(r.groups[0].composer, "Henryk Górecki");
  assert.deepEqual(movements(r.groups[1]), ["I. Largo sostenuto – Mesto", "II. Deciso – Energico", "III. Arioso", "IV. Allegro"]);
  assert.deepEqual(r.groups[1].movements.map((/** @type {any} */ m) => m.track), [1, 2, 3, 4]);
  assert.equal(r.groups[1].length, 240);
  assert.deepEqual(r.composers, ["Henryk Górecki"]);
  assert.deepEqual(r.performers, [], "the album's own artist is not repeated as a performer");
  assert.deepEqual(r.conductors, []);
});

test("from the titles: numbered movements group, per disc; a compilation's dashes don't; a composer lets unnumbered ones group", () => {
  const b = { artist: "Berliner Philharmoniker" };
  const r = group("Berliner Philharmoniker", [T("Symphony No. 5 in C minor, Op. 67: I. Allegro con brio", b),
    T("Symphony No. 5 in C minor, Op. 67: II. Andante con moto", b), T("Symphony No. 5 in C minor, Op. 67 - III. Allegro", b),
    T("Leonore Overture No. 3", b), T("Symphony No. 7 in A major, Op. 92: 1. Poco sostenuto", { ...b, disc: 2 }),
    T("Symphony No. 7 in A major, Op. 92: 2. Allegretto", { ...b, disc: 2 })]);
  assert.deepEqual(titles(r), ["Symphony No. 5 in C minor, Op. 67", null, "Symphony No. 7 in A major, Op. 92"]);
  assert.deepEqual(movements(r.groups[0]), ["I. Allegro con brio", "II. Andante con moto", "III. Allegro"]);
  assert.deepEqual(movements(r.groups[1]), ["Leonore Overture No. 3"]);
  assert.equal(r.groups[2].disc, 2);
  assert.deepEqual([r.composers, r.performers], [[], []]);

  const pop = group("Various Artists", [T("Oasis - Wonderwall", { artist: "Oasis" }), T("Oasis - Live Forever", { artist: "Oasis" }), T("Blur - Parklife", { artist: "Blur" })]);
  assert.deepEqual(titles(pop), [null, null, null]);
  assert.equal(pop.anyWork, false);
  assert.deepEqual(movements(pop.groups[0]), ["Oasis - Wonderwall"]);

  const e = { composer: "Edward Elgar", artist: "Jacqueline du Pré" };
  const named = group("Jacqueline du Pré", [T("Cello Concerto in E minor, Op. 85: Adagio – Moderato", e), T("Cello Concerto in E minor, Op. 85: Lento – Allegro molto", e)]);
  assert.deepEqual(titles(named), ["Cello Concerto in E minor, Op. 85"]);
  assert.deepEqual(movements(named.groups[0]), ["Adagio – Moderato", "Lento – Allegro molto"]);
  assert.equal(named.groups[0].composer, "Edward Elgar");
});

test("several composers, a conductor and the band each named once; a name Lyrion gives with a comma stays whole", () => {
  const v = { artist: "Anne-Sophie Mutter", conductor: "Herbert von Karajan", band: "Berliner Philharmoniker" };
  const r = group("Anne-Sophie Mutter", [
    T("Violin Concerto in D major, Op. 61: I. Allegro ma non troppo", { ...v, work: "Violin Concerto in D major, Op. 61", composer: "Beethoven, Ludwig van" }),
    T("Violin Concerto in D major, Op. 61: II. Larghetto", { ...v, work: "Violin Concerto in D major, Op. 61", composer: "Beethoven, Ludwig van" }),
    T("Violin Concerto in D major, Op. 77: I. Allegro non troppo", { ...v, work: "Violin Concerto in D major, Op. 77", composer: "Johannes Brahms", disc: 2 })]);
  assert.deepEqual(titles(r), ["Violin Concerto in D major, Op. 61", "Violin Concerto in D major, Op. 77"]);
  assert.deepEqual(r.groups.map((/** @type {any} */ g) => g.composer), ["Beethoven, Ludwig van", "Johannes Brahms"]);
  assert.equal(r.groups[0].conductor, "Herbert von Karajan");
  assert.deepEqual(r.composers, ["Beethoven, Ludwig van", "Johannes Brahms"]);
  assert.deepEqual(r.conductors, ["Herbert von Karajan"]);
  assert.deepEqual(r.performers, ["Berliner Philharmoniker"], "the band; the album's own artist not repeated");
});

test("a merged set's tracks group by their part's disc, never across two", () => {
  const t = (/** @type {string} */ n, /** @type {number} */ d) => ({ ...T("Mass in B minor: " + n), _disc: d, disc: 1 });
  const r = group("Bach Collegium Japan", [t("I. Kyrie", 1), t("II. Christe", 1), t("III. Gloria", 2), t("IV. Credo", 2)]);
  assert.deepEqual(r.groups.map((/** @type {any} */ g) => [g.title, g.disc, g.movements.length]), [["Mass in B minor", 1, 2], ["Mass in B minor", 2, 2]]);
});

test("the album page carries the works and, for a classical album, its head; any other album is as it was", () => {
  const rec = { offset: 3, title: "Symphonies 5 & 7", subtitle: "Berliner Philharmoniker", image_key: "k", year: 1977, genre: "Classical" };
  const c = { artist: "Berliner Philharmoniker", composer: "Ludwig van Beethoven", conductor: "Herbert von Karajan" };
  const tracks = [T("Symphony No. 5: I. Allegro con brio", c), T("Symphony No. 5: II. Andante con moto", c), T("Egmont Overture", c)];
  tracks[0].duration = 100.4; tracks[1].duration = 200.4;
  const page = (/** @type {any} */ r, /** @type {any[]} */ ts) => {
    const js = JSON.parse(JSON.stringify(LV.albumDetail(r, ts, 1)));
    const [pl] = perl([{ module: "Album", fn: "albumDetail", args: [r, ts, 1] }]);
    assert.deepEqual(pl, js, "the plugin's page is the server's");
    return js;
  };
  const p = page(rec, tracks);
  assert.deepEqual(p.works.map((/** @type {any} */ w) => [w.title, w.length, w.movements.map((/** @type {any} */ m) => m.track)]),
    [["Symphony No. 5", 301, [0, 1]], [null, 60, [2]]]);
  assert.deepEqual([p.album.composers, p.album.conductor], [["Ludwig van Beethoven"], "Herbert von Karajan"]);
  assert.equal(p.tracks.length, 3, "the tracks are all still there, in their places");

  const pop = page({ ...rec, genre: "Rock", title: "Best Of" }, [T("Oasis - Wonderwall", { artist: "Oasis", composer: "Noel Gallagher" }), T("Blur - Parklife", { artist: "Blur" })]);
  assert.equal(pop.works, undefined, "no works");
  assert.equal(pop.album.composers, undefined, "a rock album's composer tags make no classical head");
  const genreOnly = page({ ...rec, title: "Arias" }, [T("Casta diva", { composer: "Vincenzo Bellini", artist: "Maria Callas" })]);
  assert.deepEqual([genreOnly.works, genreOnly.album.composers, genreOnly.album.performers], [undefined, ["Vincenzo Bellini"], ["Maria Callas"]],
    "a classical genre alone makes the head");
});

test("Lyrion's roles are read from its row; empty ones are none", () => {
  const row = { title: "x", work: "Requiem", composer: "Mozart, Wolfgang Amadeus", conductor: " ", band: "" };
  assert.deepEqual(W.rolesOf(row), { work: "Requiem", composer: "Mozart, Wolfgang Amadeus", conductor: null, band: null });
  assert.deepEqual(perl([{ module: "Works", fn: "rolesOf", args: [row] }])[0], W.rolesOf(row));
});
