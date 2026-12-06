"use strict";
// The Shelf as rows on a phone held upright (bug-list item 250): where the rows are and how a genre splits onto two lines,
// the same on both apps — the web's public/shelf-rows.js runs the tables of Mallard's core ShelfRowsTest (read from that
// file, so the one table is the only table); the page carries the rows, their stylesheet and the script after shelf.js.
const fs = require("fs"), path = require("path"), vm = require("vm");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }

const root = path.join(__dirname, "..");
const core = path.join(root, "android", "core", "src");
const kt = fs.readFileSync(path.join(core, "main", "kotlin", "com", "musicd", "mallard", "client", "ShelfRows.kt"), "utf8");
const ktTest = fs.readFileSync(path.join(core, "test", "kotlin", "com", "musicd", "mallard", "client", "ShelfRowsTest.kt"), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, "public", "shelf-rows.js"), "utf8"), sandbox);
const R = sandbox.window.ShelfRows;
ok("shelf-rows.js loads on its own", !!R);

const places = [...ktTest.matchAll(/listOf\((\d+), (\d+), (true|false)\)/g)];
ok("ShelfRowsTest's screens are read", places.length >= 10);
for (const [, w, h, on] of places) ok(`${w}×${h}: ${on === "true" ? "rows" : "the shelf"}`, R.on(+w, +h) === (on === "true"));

const genres = [...ktTest.matchAll(/"([^"]*)" to (?:listOf\(((?:"[^"]*"(?:, )?)*)\)|emptyList\(\))/g)];
ok("ShelfRowsTest's genres are read", genres.length >= 5);
for (const [, g, lines] of genres) {
  const want = lines ? [...lines.matchAll(/"([^"]*)"/g)].map((m) => m[1]) : [];
  ok(`"${g}" → ${JSON.stringify(want)}`, JSON.stringify(Array.from(R.genreLines(g))) === JSON.stringify(want));
}
const phone = kt.match(/const val PHONE = (\d+)/);
ok("PHONE the same", phone && R.PHONE === +phone[1]);

// The page: the rows beside the stage, their stylesheet, and the script after the hub it reads (shelf.js).
const html = fs.readFileSync(path.join(root, "public", "shelf.html"), "utf8");
ok("shelf.html carries #rows after #stage", html.indexOf('id="rows"') > html.indexOf('id="stage"') && html.indexOf('id="stage"') > 0);
ok("its stylesheet is linked", html.includes('href="/shelf-rows.css"'));
ok("its script comes after shelf.js", html.indexOf('src="/shelf-rows.js"') > html.indexOf('src="/shelf.js"') && html.indexOf('src="/shelf.js"') > 0);
const shelf = fs.readFileSync(path.join(root, "public", "shelf.js"), "utf8");
ok("shelf.js hands over its hub", /window\.__shelfHub = hub/.test(shelf));
const css = fs.readFileSync(path.join(root, "public", "shelf-rows.css"), "utf8");
ok("the stage steps aside for the rows", /\.shelf-rows #stage\s*\{\s*display:\s*none/.test(css));
ok("the rows are hidden off a phone", /^\.rows\s*\{\s*display:\s*none/m.test(css));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
