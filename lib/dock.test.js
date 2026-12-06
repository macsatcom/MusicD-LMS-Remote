"use strict";
// The bottom row and the mini player docked side by side in landscape (bug-list item 258): public/dock.css on the web —
// tablets and computers held landscape, never a phone; 50/50 on a tablet, 25/75 on a computer; both the docked bar's 97
// grown by 15%; ⏮ ⏯ ⏭ in the mini player — and Mallard's core Dock.kt holds the same numbers (DockTest the same screens).
const fs = require("fs"), path = require("path");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const dock = read("public/dock.css"), html = read("public/index.html"), touch = read("public/touch-layout.css");
const kt = read("android/core/src/main/kotlin/com/musicd/mallard/client/Dock.kt");
const noComments = dock.replace(/\/\*[\s\S]*?\*\//g, "");

// Where: the first @media is the dock's; a touch screen only with its shorter side 600 or more (touch-layout.css's phone is under).
const where = noComments.slice(noComments.indexOf("@media"), noComments.indexOf("{"));
const clauses = where.replace("@media", "").split(",").map((c) => c.trim());
ok("three ways in, each held landscape", clauses.length === 3 && clauses.every((c) => c.includes("(orientation: landscape)")));
ok("a touch screen docks only at 600 high or more: never a phone", clauses.filter((c) => /hover: none|pointer: coarse/.test(c)).every((c) => c.includes("(min-height: 600px)")));
ok("a computer (a mouse) docks", clauses.some((c) => c.includes("(hover: hover) and (pointer: fine)")));
ok("the phone's own rule stays under 600", /max-width: 599px/.test(touch) && /max-height: 599px/.test(touch));

// The numbers.
const num = (re) => { const m = noComments.match(re); return m ? Number(m[1]) : NaN; };
const dockH = num(/--dock-h: (\d+)px/);
ok("the dock is the docked bar's 97 grown by 15%", dockH === Math.round(97 * 1.15));
ok("50/50 on a tablet", /--dock-nav: 50%/.test(noComments));
const desktop = noComments.slice(noComments.lastIndexOf("@media"));
ok("25/75 on a computer", /\(hover: hover\) and \(pointer: fine\)/.test(desktop.slice(0, 120)) && /--dock-nav: 25%/.test(desktop));
ok("the row is the dock's height beside the mini player", /\.tnav-btn \{ height: var\(--dock-h\); \}/.test(noComments));
ok("…the row's buttons evenly spaced, a switched-off feature's gone", /grid-auto-columns: minmax\(0, 1fr\)/.test(noComments) && /\.tnav-btn\.feature-off \{ display: none; \}/.test(desktop));
ok("the mini player takes the rest", /\.mini-transport \{\s*left: var\(--dock-nav\); right: 0;/.test(noComments));
ok("its cover 74", /\.mt-art \{ width: 74px; height: 74px;/.test(noComments));
ok("…with no mini player the row is the full width at its own 58", /:has\(#mini-transport\.hidden\) body:not\(\.menu-open\) \.touch-nav \{\s*right: 0;/.test(noComments) && /--tnav-h: 58px/.test(noComments));

// ⏮ ⏯ ⏭.
ok("both skips shown there, previous before play/pause", /\.mt-skip \{ display: inline-flex;/.test(noComments) && /\.mt-prev \{ order: -2; \}/.test(noComments) && /\.mt-playpause \{ order: -1; \}/.test(noComments));
ok("the page has a previous button, a skip like next", /id="mt-prev"[^>]*data-mt-skip="previous"/.test(html) && /id="mt-next"[^>]*data-mt-skip="next"/.test(html));
ok("…a phone shows next alone", /#mt-next \{ display: inline-flex; \}/.test(touch) && !/\.mt-prev \{ display: inline-flex/.test(touch));
ok("index.html loads dock.css after touch-layout.css", html.indexOf('href="/dock.css"') > html.indexOf('href="/touch-layout.css"'));

// Mallard's Dock.kt: the same numbers.
const k = (name) => { const m = kt.match(new RegExp("const val " + name + " = ([0-9.]+)f?")); return m ? Number(m[1]) : NaN; };
ok("Mallard's dock is the page's height", k("HEIGHT_DP") === dockH);
ok("…its cover the page's", k("COVER_DP") === 74);
ok("…its stacked bar the page's 97", k("STACKED_DP") === 97);
ok("…50/50, as a tablet's page", k("NAV_SHARE") === 0.5);
ok("…docked only on a tablet held landscape", /widthDp > heightDp && !ScreenSize\.portraitOnly\(smallestWidthDp\)/.test(kt));

console.log(`\n${pass}/${pass + fail} dock tests passed.`);
process.exit(fail ? 1 : 0);
