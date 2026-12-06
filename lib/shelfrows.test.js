"use strict";
// The Shelf as rows on a phone held upright (bug-list item 250): where the rows are and where the list stands while a
// spin turns the shelf, the same on both apps — the web's public/shelf-rows.js runs the tables of Mallard's core ShelfRowsTest (read from that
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

const fronts = [...ktTest.matchAll(/Triple\((-?[\d.]+)f, (\d+), (\d+)\)/g)];
ok("ShelfRowsTest's places on the shelf are read", fronts.length >= 5);
for (const [, p, n, f] of fronts) ok(`p ${p} of ${n}: album ${f} in front`, R.front(+p, +n) === +f);
const tops = [...ktTest.matchAll(/listOf\((\d+), (\d+), (\d+), (\d+)\)/g)];
ok("ShelfRowsTest's list positions are read", tops.length >= 4);
for (const [, f, n, shown, top] of tops) ok(`album ${f} of ${n}, ${shown} rows shown: the list from row ${top}`, R.topFor(+f, +n, +shown) === +top);
// The web page's own rule (item 256): a tablet upright is rows too; an opened fold, a tablet or desktop on its side is the shelf.
for (const [w, h, rows] of [[390, 844, true], [768, 1024, true], [820, 1180, true], [1024, 1366, true], [800, 1280, true], [673, 841, false],
  [1812 / 2.625, 2176 / 2.625, false], [1024, 768, false], [1366, 1024, false], [1920, 1080, false], [844, 390, false]]) {
  ok(`the page at ${Math.round(w)}×${Math.round(h)}: ${rows ? "rows" : "the shelf"}`, R.page(w, h) === rows);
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
ok("an upright tablet's rows clear only the lane's tab while the choices are open (item 256)", /@media \(min-width: 561px\) and \(min-height: 521px\)\s*\{\s*html\.shelf-rows \.screen:not\(\.pick-off\) \.shelf\s*\{\s*padding-top:\s*1\.7rem/.test(css));
ok("the column keeps one reserve for the corner pills, over every narrow screen's own", /html\.shelf-rows \.screen \.shelf\s*\{\s*padding-top:/.test(css) && !/margin-top/.test(css));
const js = fs.readFileSync(path.join(root, "public", "shelf-rows.js"), "utf8");
ok("Spin is followed", /spin-btn/.test(js) && /h\.mode === "spin"/.test(js));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
