"use strict";
// The album page as Mallard draws it (public/album-page.js + album-page.css; owner, 2026-11-29: the phone web page
// "exactly as the Mallard android app", and every tablet album view — a fold opened too — the Shelf's three columns).
// The pure parts of album-page.js, and the CSS's numbers against Mallard's core AlbumWords (the same cases as its
// AlbumWordsTest.kt).
const fs = require("fs");
const path = require("path");
const vm = require("vm");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const ctx = {};
ctx.window = ctx;
vm.runInNewContext(read("public/album-page.js"), ctx);
const { clock, facts, extrasNodes } = ctx.AlbumPage;

{
  // item 114: in three columns About's and the tracks' columns are as tall as the view less --av-foot; in the touch layout
  // the page's foot is 176 (the docked bar and the row), and at the base 106 their last rows sat under the bar
  const touch = read("public/touch-layout.css");
  const rule = /\[data-palette="hifi"\] \.modal:not\(\.np-mode\) \.modal-body \{([^}]*)\}/.exec(touch);
  const pad = rule && /padding-bottom:\s*([^;]+);/.exec(rule[1]), foot = rule && /--av-foot:\s*([^;]+);/.exec(rule[1]);
  ok("touch layout: the columns' foot is the page's foot (" + (foot && foot[1]) + " = " + (pad && pad[1]) + ")", !!pad && !!foot && pad[1].trim() === foot[1].trim());
}
{
  // item 118: the Versions row's ＋ and − are drawn at the circle's centre, never typed (a font's signs sit off it)
  const css = read("public/artist-disc.css"), js = read("public/album-versions.js");
  ok("Versions' ＋/−: drawn bars at the circle's centre, no typed sign", /\.version-add::before[^{]*\{[^}]*left: 50%; top: 50%;[^}]*transform: translate\(-50%, -50%\)/.test(css)
    && /\.version-add\[data-sign="plus"\]::after \{ width: 2px; height: 14px; \}/.test(css) && /b\.dataset\.sign = inLib \? "minus" : "plus"/.test(js) && !/textContent = inLib \? "−" : "＋"/.test(js));
}
ok("a length under an hour reads m:ss", clock(2821) === "47:01" && clock(59.6) === "1:00");
ok("past an hour, h:mm:ss", clock(3735) === "1:02:15");
const f = facts({ year: 2021, quality: "16/44.1", hires: false }, [{ length: 223 }, { length: 2367 }, {}]);
ok("facts: the year, the rate's chip and the whole length (" + f.map((p) => p.text).join(" · ") + ")",
  f.length === 3 && f[0].text === "2021" && f[1].text === "16/44.1" && f[1].q === true && f[2].text === "43:10");
{
  const g = facts({ year: 2021, genre: "Rock", genres: ["Rock", "Alternative"] }, [{ length: 60 }]);
  ok("the main genre after the length (" + g.map((p) => p.text).join(" · ") + ")", g.length === 3 && g[2].text === "Rock"
    && facts({ genres: ["Jazz"] }, [])[0].text === "Jazz");
}
ok("hi-res marked; nothing unknown shown", facts({ quality: "24/96", hires: true }, []).length === 1 && facts({ quality: "24/96", hires: true }, [])[0].hires === true
  && facts({}, []).length === 0);
ok("the day it came out when known (item 85), else the year", facts({ year: 2006, released: "2006-11-20" }, [])[0].text === "20 Nov 2006"
  && facts({ year: 2006, released: "2006-11" }, [])[0].text === "Nov 2006" && facts({ year: 2006, released: "2006" }, [])[0].text === "2006"
  && facts({ year: 2006 }, [])[0].text === "2006" && facts({ year: 2006, released: "2006-13" }, [])[0].text === "2006");
ok("the extras moved to About: year 1, label 2, score 2 (+1 BNM)",
  extrasNodes({ year: "1997", album: { label: "One Little Indian", score: 8.4, isBestNewMusic: true } }) === 6
  && extrasNodes({ album: { year: 1997 } }) === 1 && extrasNodes({ album: {} }) === 0 && extrasNodes(null) === 0);

// When three columns: the CSS's media query, read here and judged on each screen, against Mallard's rule
const css = read("public/album-page.css");
const q = /@media \(min-aspect-ratio: (\d+)\/(\d+)\) and \(min-width: (\d+)px\) and \(min-height: (\d+)px\)/.exec(css);
ok("album-page.css has the three columns' query", !!q);
const wideCss = (w, h) => q && w * +q[2] >= h * +q[1] && w >= +q[3] && h >= +q[4];
const kt = read("android/core/src/main/kotlin/com/musicd/mallard/client/AlbumWords.kt");
const m = /fun wide\(widthDp: Int, heightDp: Int\): Boolean = widthDp >= (\d+) && heightDp >= (\d+) && widthDp \* (\d+) >= heightDp \* (\d+)/.exec(kt);
ok("Mallard's AlbumWords.wide reads as the CSS does", !!m && q && m[1] === q[3] && m[2] === q[4] && m[3] === q[2] && m[4] === q[1]);
const SCREENS = [
  ["an iPad held sideways", 1180, 820, true], ["an Android tablet held sideways", 1280, 752, true],
  ["a fold opened, a little taller than wide", 830, 860, true], ["a desktop", 1440, 900, true],
  ["a tablet upright", 820, 1180, false], ["a phone upright", 411, 891, false], ["a phone sideways", 891, 411, false],
  ["a fold upright and tall", 700, 900, false],
];
for (const [name, w, h, want] of SCREENS) ok(`${name} (${w}×${h}): ${want ? "three columns" : "one"}`, wideCss(w, h) === want);
const js = /const WIDE = "([^"]+)"/.exec(read("public/album-page.js"));
ok("album-page.js asks the same query the CSS lays out by", !!js && q && css.includes("@media " + js[1] + " {"));

// The columns' widths: the CSS's clamps, the same as core's AlbumWords.columns — a fold's (700–999) first, then a
// tablet's from 1000 (Rouen's, kept: AlbumWordsTest 1180 → 283/377/30), then a desktop's (no touch)
const clamps = (name) => [...css.matchAll(new RegExp(name + ":\\s*clamp\\((\\d+)px, (\\d+(?:\\.\\d+)?)vw, (\\d+)px\\)", "g"))].map((c) => [+c[1], +c[2], +c[3]]);
const at = (c, w) => Math.min(c[2], Math.max(c[0], w * c[1] / 100));
const L = clamps("--av-left"), R = clamps("--av-right"), G = clamps("column-gap");
ok(`a fold's, a tablet's and a desktop's widths are there (${L.length}/${R.length}/${G.length})`, L.length === 3 && R.length === 3 && G.length === 2);
ok("a fold (830), as Mallard's: left 220, right 265, gap 21", Math.floor(at(L[0], 830)) === 220 && Math.floor(at(R[0], 830)) === 265 && Math.floor(at(G[0], 830)) === 21);
ok("…and About keeps 240 or more", 830 - 48 - 2 * at(G[0], 830) - at(L[0], 830) - at(R[0], 830) >= 240);
ok("an iPad sideways (1180), Rouen's widths kept: left 283, right 377, gap 30", Math.floor(at(L[1], 1180)) === 283 && Math.floor(at(R[1], 1180)) === 377
  && Math.floor(at(G[1], 1180)) === 30 && /@media \(min-width: 1000px\) \{\s*\.modal:not\(\.np-mode\) \.modal-body \{\s*--av-left: clamp\(280px, 24vw, 420px\)/.test(css));
ok("the Shelf's album view keeps the same three sets", ["clamp(220px, 25vw, 420px)", "clamp(280px, 24vw, 420px)", "clamp(340px, 30vw, 580px)"].every((x) => read("public/shelf-open.css").includes("--av-left: " + x)));

// One column: Mallard's sleeve, centred, two thirds of the screen up to 300; and the 960px card is gone
ok("the sleeve is centred, 67% of the screen up to 300, rounded 10",
  /\.modal:not\(\.np-mode\) \.modal-art \{[^}]*width: min\(67vw, 300px\);[^}]*margin: 0 auto;[^}]*border-radius: 10px;/.test(css));
const style = read("public/style.css");
ok("style.css has no 960px card and no full-bleed album hero any more",
  !/min\(960px/.test(style) && !/\.modal:not\(\.np-mode\) \.modal-art \{[^}]*calc\(100% \+ 36px\)/.test(style));
ok("the Shelf's album view lays its three columns out by the same query", read("public/shelf-open.css").includes("@media " + (js ? js[1] : "?") + " {"));

console.log(`\n${pass}/${pass + fail} album page tests passed.`);
process.exit(fail ? 1 : 0);
