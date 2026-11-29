"use strict";
// The web Shelf's choices (public/shelf-focus.js), run in Node with a stand-in window: the same rules as Mallard's
// ShelfChoices.kt (ShelfTest.kt) — a tile tapped again is left out and always wins; the Years tab is decades or years.
const store = {};
global.window = /** @type {any} */ ({});
global.localStorage = /** @type {any} */ ({ getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } });
require("../public/shelf-focus.js");
const { create } = /** @type {any} */ (globalThis).ShelfFocus;

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const albums = [
  { t: "Abbey Road", y: 1969, ty: ["album"], g: [], b: "B", l: null },
  { t: "Best Of", y: null, ty: ["compilation", "album"], g: [], b: "V", l: null },
  { t: "Live at Leeds", y: 1970, ty: ["live"], g: [], b: "W", l: null },
  { t: "Now 94", y: 1994, ty: ["compilation"], g: [], b: "V", l: null },
];
const mk = () => {
  const sel = { genre: new Set(), artist: new Set(), year: new Set(), label: new Set(), type: new Set(), format: new Set(), fav: new Set(), order: new Set() };
  const f = create({ sel, typesOf: (a) => a.ty || ["none"], decadeOf: (a) => (a.y ? String(Math.floor(a.y / 10) * 10) : "none"), esc: (s) => s, TICK: "" });
  return { sel, f, on: () => albums.filter((a) => f.passes(a)).map((a) => a.t).join(", ") };
};

let { f, on } = mk();
ok("chosen, left out, off", f.cycle("type", "compilation") === "on" && f.cycle("type", "compilation") === "not" && f.stateOf("type", "compilation") === "not" && f.count("type") === 1);
ok("left out: everything without it (" + on() + ")", on() === "Abbey Road, Live at Leeds");
f.cycle("type", "album");
ok("Albums chosen, Compilations left out: Best Of is both, and the left-out one wins (" + on() + ")", on() === "Abbey Road");
ok("a third time: off", f.cycle("type", "compilation") === "off" && f.stateOf("type", "compilation") === "off");
f.off("type", "album"); f.cycle("type", "live"); f.cycle("type", "live"); f.cycle("type", "compilation"); f.cycle("type", "compilation");
ok("not Live, not Compilations (" + on() + ")", on() === "Abbey Road");
f.clear("type");
ok("cleared: the whole shelf", on() === "Abbey Road, Best Of, Live at Leeds, Now 94");
ok("decades by default", f.yearMode() === "decade" && f.yearOf(albums[0]) === "1960" && f.yearName("1960") === "1960s" && f.yearName("none") === "Undated");
f.cycle("year", "1960");
f.setYearMode("year");
ok("Years: each year; the decade chosen lets go", f.yearMode() === "year" && f.yearOf(albums[0]) === "1969" && f.yearName("1969") === "1969" && f.count("year") === 0 && store["shelf-year-mode"] === "year");
f.cycle("year", "1994");
ok("1994 alone (" + on() + ")", on() === "Now 94");
ok("the switch is kept for the next visit", mk().f.yearMode() === "year");

console.log(`\n${pass}/${pass + fail} shelf focus tests passed.`);
process.exit(fail ? 1 : 0);
