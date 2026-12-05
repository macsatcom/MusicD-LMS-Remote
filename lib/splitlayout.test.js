"use strict";
// Split Screen Mode (bug-list item 218): where it applies and how wide the left side is, the same on both apps — the
// web's public/split-layout.js runs the table of Mallard's core SplitScreenTest (read from that file, so the one table
// is the only table), and its words are core SplitScreen's.
const fs = require("fs"), path = require("path"), vm = require("vm");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }

const root = path.join(__dirname, "..");
const core = path.join(root, "android", "core", "src");
const kt = fs.readFileSync(path.join(core, "main", "kotlin", "com", "musicd", "mallard", "client", "SplitScreen.kt"), "utf8");
const ktTest = fs.readFileSync(path.join(core, "test", "kotlin", "com", "musicd", "mallard", "client", "SplitScreenTest.kt"), "utf8");
const sandbox = {};
vm.runInNewContext(fs.readFileSync(path.join(root, "public", "split-layout.js"), "utf8"), sandbox);
const L = sandbox.SplitLayout;

const rows = [...ktTest.matchAll(/listOf\((\d+), (\d+), (true|false), Kind\.(\w+), (\d+)\)/g)];
ok("SplitScreenTest's table is read", rows.length >= 13);
for (const [, w, h, fine, kind, left] of rows) {
  const k = L.kind(+w, +h, fine === "true");
  ok(`${w}×${h}${fine === "true" ? " (mouse)" : ""}: ${kind.toLowerCase()}, left ${left}`, k === kind.toLowerCase() && L.left(k, +w) === +left);
}
const drags = [...ktTest.matchAll(/assertEquals\((\d+), SplitScreen\.left\(Kind\.DESKTOP, (\d+), (\d+)\)\)/g)];
ok("the divider's cases are read", drags.length === 3);
for (const [, want, w, chosen] of drags) ok(`a computer ${w} wide, the divider left at ${chosen}: ${want}`, L.left("desktop", +w, +chosen) === +want);
for (const [, yes, n] of ktTest.matchAll(/assert(True|False)\(SplitScreen\.possible\((\d+)\)\)/g)) ok(`shorter side ${n}: ${yes === "True" ? "possible" : "greyed out"}`, L.possible(+n) === (yes === "True"));

for (const name of ["PHONE", "MIN_LEFT", "MIN_RIGHT", "MIN_HEIGHT"]) {
  const m = kt.match(new RegExp(`const val ${name} = (\\d+)`));
  ok(`${name} the same`, m && L[name] === +m[1]);
}
for (const name of ["NAME", "NOTE", "NOTE_PHONE", "INFO"]) {
  const m = kt.match(new RegExp(`const val ${name} = "((?:[^"\\\\]|\\\\.)*)"`));
  ok(`${name} says the same`, m && L[name] === JSON.parse(`"${m[1]}"`));
}
// The web page's switch says them: its label, its info and the note it starts with
const html = fs.readFileSync(path.join(root, "public", "index.html"), "utf8");
const row = html.slice(html.indexOf('id="split-toggle"') - 1200, html.indexOf('id="split-toggle"') + 400);
ok("Appearance's row is named and explained as Mallard's", row.includes(`${L.NAME} <button class="settings-info-btn" data-info="${L.INFO.replace(/'/g, "&#39;")}"`));
ok("its note as Mallard's", row.includes(`id="split-note">${L.NOTE}<`));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
