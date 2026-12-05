"use strict";
// The genre on a Shelf spine (bug-list item 216): public/shelf-faces.js spineGenre and Mallard's core
// ShelfLibrary.spineGenre (ShelfTest.kt, "spine genre") run the SAME table — one genre, the album's first as the server
// lists it (the library's commonest), none when it has none; and the web spine draws it at the head of the foot.
const fs = require("fs"), path = require("path"), vm = require("vm");
/** @type {any} */ const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "shelf-faces.js"), "utf8"), { window });
const { spineGenre, create } = window.ShelfFaces;

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }

const GENRES = [{ name: "Electronic", count: 40 }, { name: "Rock", count: 30 }, { name: "Big Beat", count: 3 }];
const CASES = [
  [[2, 0], "Electronic"],   // the library's commonest of its genres
  [[1], "Rock"],
  [[2], "Big Beat"],
  [[], ""],
  [undefined, ""],
  [[7], ""],                // a place the list hasn't: none
];
for (const [g, want] of CASES) ok(`g ${JSON.stringify(g)} → "${want}"`, spineGenre(GENRES, { g }) === want);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const faces = create({ esc, imageUrl: () => "", hash: () => 0 });
const a = { t: "Legion of Boom", a: "The Crystal Method", fm: "16/44.1", y: 2004, g: [0] };
const html = faces.spineHTML(a, undefined, false, spineGenre(GENRES, a));
ok("the spine's foot reads genre, format, year", /<span class="sp-foot"><span class="sp-gn">Electronic<\/span><span class="sp-fm">16\/44.1<\/span><span class="sp-yr">2004<\/span>/.test(html));
ok("no genre, no empty span", !faces.spineHTML({ ...a, g: [] }, undefined, false, "").includes("sp-gn"));
ok("a genre's markup is escaped", faces.spineHTML(a, undefined, false, "R&B <x>").includes("R&amp;B &lt;x&gt;"));

console.log(`\n${pass}/${pass + fail} shelf spine tests passed.`);
process.exit(fail ? 1 : 0);
