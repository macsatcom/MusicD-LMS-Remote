"use strict";
// An album's version taken off its title for the Shelf's spine (v1.9.68-t2): editions are, records are not.
const test = require("node:test");
const assert = require("node:assert/strict");
const { splitVersion } = require("./album-version");

test("an edition at the end of a title is its version", () => {
  assert.deepEqual(splitVersion("Abbey Road (Remastered 2009)"), { base: "Abbey Road", version: "Remastered 2009" });
  assert.deepEqual(splitVersion("Rumours [2011 Remaster]"), { base: "Rumours", version: "2011 Remaster" });
  assert.deepEqual(splitVersion("Purple Rain (Deluxe Edition)"), { base: "Purple Rain", version: "Deluxe Edition" });
  assert.deepEqual(splitVersion("Kind of Blue - Legacy Edition"), { base: "Kind of Blue", version: "Legacy Edition" });
  assert.deepEqual(splitVersion("Parachutes (Limited Edition)"), { base: "Parachutes", version: "Limited Edition" });
});

test("a film's music is an edition of the album (item 80: Qobuz's Rush and the library's)", () => {
  assert.deepEqual(splitVersion("Rush (Music from the Motion Picture Soundtrack)"), { base: "Rush", version: "Music from the Motion Picture Soundtrack" });
  assert.deepEqual(splitVersion("Heat [Original Score]"), { base: "Heat", version: "Original Score" });
  assert.deepEqual(splitVersion("Drive (OST)"), { base: "Drive", version: "OST" });
  assert.equal(splitVersion("Postal (Ghost)"), null, "a word holding the letters is not one");
});

test("a remix of an album is a version of it, and a bracket that only repeats the title (owner, 2 Dec)", () => {
  assert.deepEqual(splitVersion("Wrote For Luck (Mella Dee Remix)"), { base: "Wrote For Luck", version: "Mella Dee Remix" });
  assert.deepEqual(splitVersion("Union Chapel (London, England) (Union Chapel, London, England)"),
    { base: "Union Chapel (London, England)", version: "Union Chapel, London, England" });
  assert.equal(splitVersion("Paris (London)"), null, "a word the title hasn't is the title's");
  assert.equal(splitVersion("Mixtape (Mix)"), null, "a Mix stays a record of its own");
});

test("several, taken off one by one, in their order", () => {
  assert.deepEqual(splitVersion("The Wall (Super Deluxe) [2011 Remaster]"), { base: "The Wall", version: "Super Deluxe · 2011 Remaster" });
});

test("brackets that are the record's own stay in the title", () => {
  assert.equal(splitVersion("(What's the Story) Morning Glory?"), null);
  assert.equal(splitVersion("Untrue"), null);
  assert.equal(splitVersion("Selected Ambient Works 85–92"), null);
  // a version word inside the title, not at its end, is the title's
  assert.equal(splitVersion("The Deluxe Room (Live in Paris)"), null);
});

test("a format or an instrumental in brackets is a version (item 109)", () => {
  assert.deepEqual(splitVersion("Tarot (AC3 24/48)"), { base: "Tarot", version: "AC3 24/48" });
  assert.deepEqual(splitVersion("Tarot (DTS 24/48)"), { base: "Tarot", version: "DTS 24/48" });
  assert.deepEqual(splitVersion("Reaching for the Moon (AC3 6CH 24/48)"), { base: "Reaching for the Moon", version: "AC3 6CH 24/48" });
  assert.deepEqual(splitVersion("Dare! (Instrumental Mix)"), { base: "Dare!", version: "Instrumental Mix" });
  assert.deepEqual(splitVersion("Music for the Masses (Instrumental)"), { base: "Music for the Masses", version: "Instrumental" });
  assert.deepEqual(splitVersion("Tubular Bells [5.1 Surround]"), { base: "Tubular Bells", version: "5.1 Surround" });
  assert.deepEqual(splitVersion("Brothers in Arms (Dolby Atmos)"), { base: "Brothers in Arms", version: "Dolby Atmos" });
  assert.deepEqual(splitVersion("Kind of Blue (DSD128)"), { base: "Kind of Blue", version: "DSD128" });
  assert.deepEqual(splitVersion("Aja [24-96]"), { base: "Aja", version: "24-96" });
  assert.deepEqual(splitVersion("Aja (96kHz)"), { base: "Aja", version: "96kHz" });
  assert.deepEqual(splitVersion("Wish You Were Here (Quadraphonic)"), { base: "Wish You Were Here", version: "Quadraphonic" });
  assert.equal(splitVersion("Hits (1975/1980)"), null, "a span of years is not a sample rate");
  assert.equal(splitVersion("Selected Ambient Works (85-92)"), null);
  assert.equal(splitVersion("Album (Dtsx)"), null, "a word holding the letters is not one");
});

test("a pressing, or a bracket that says the title again, is a version (item 112)", () => {
  assert.deepEqual(splitVersion("13 (Bonus Disc) (Japan SHM-CD UICN-1034)"), { base: "13", version: "Bonus Disc · Japan SHM-CD UICN-1034" });
  assert.deepEqual(splitVersion("1984 [HDCD RM 2000]"), { base: "1984", version: "HDCD RM 2000" });
  assert.deepEqual(splitVersion("The 119 Show (The 119 Show - Live in London)"), { base: "The 119 Show", version: "The 119 Show - Live in London" });
  assert.equal(splitVersion("Paris (Live in Paris)"), null, "a bracket that only shares a word is the title's");
  assert.equal(splitVersion("Live in Japan"), null);
});

test("a title that is only a version is left whole, and nothing is nothing", () => {
  assert.equal(splitVersion("(Deluxe Edition)"), null);
  assert.equal(splitVersion(""), null);
  assert.equal(splitVersion(null), null);
});
