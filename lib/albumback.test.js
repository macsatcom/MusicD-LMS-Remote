"use strict";
// Every album view's way back is ONE button: a brass (<) at the top left (owner, 6 Dec, item 262: "this must be how all
// album views should display the (<) button only and brass … Tablet and desktop 3 column album views currently have a (x)
// top right. That's wrong"). The web Shelf's album view (shelf-open.css, #open) swapped its chevron for a × at the right
// from 720px, and the Shelf's "‹ Remote" pill stayed over it in split screen; the remote's album page and Mallard's
// (AlbumScreen.kt, the Shelf's ShelfCorners) already had it right, and are held here so no copy drifts.
const fs = require("fs");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
let pass = 0, fail = 0;
const ok = (label, cond) => { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } };

const css = read("public/shelf-open.css").replace(/\/\*[\s\S]*?\*\//g, "");
const html = read("public/shelf.html");
const back = read("public/shelf-back.js");

// Every .ov-close declaration block, wherever it sits (inside the three-column @media too).
const blocks = [];
for (const m of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) if (/\.ov-close\b/.test(m[1])) blocks.push({ sel: m[1].trim(), body: m[2] });
const base = blocks.find((b) => b.sel === ".ov-close");
ok("the Shelf's album Back has its own rule", !!base);
ok("…a brass disc: the accent's fill, the page's ink on it", !!base && /background:\s*var\(--accent\)/.test(base.body) && /(^|;|\s)color:\s*var\(--on-accent\)/.test(base.body));
ok("…40 across, round, at the top LEFT, 12 in (AlbumScreen.kt's back)", !!base && /width:\s*40px/.test(base.body) && /height:\s*40px/.test(base.body) &&
  /border-radius:\s*50%/.test(base.body) && /left:\s*max\(12px/.test(base.body) && /top:\s*max\(12px/.test(base.body));
ok("no rule moves it to the right at any width", blocks.every((b) => !/(^|;|\s)right:/.test(b.body) && !/left:\s*auto/.test(b.body)));
ok("no rule shows a × in it", !/ico-close/.test(css));
const open = html.slice(html.indexOf('id="open"'), html.indexOf('id="open-body"'));
ok("the album view's Back carries the chevron and no ×", /points="15 18 9 12 15 6"/.test(open) && !/M18 6 6 18/.test(open) && !/ico-close/.test(open));

// The corner pills step aside while it is open, by visibility: shelf.js measures them (ShelfWays.cornersBelow) to stand
// the shelf under them, so a pill taken out of the layout while an album is open would leave the shelf under it after.
ok("an album opened marks the page (html.shelf-album)", /classList\.add\("shelf-album"\)/.test(back));
ok("…and the mark goes once the view is hidden again", /ov\.classList\.add\("hidden"\);\s*document\.documentElement\.classList\.remove\("shelf-album"\)/.test(back));
const hide = css.match(/html\.shelf-album \.corner\s*\{([^}]*)\}/);
ok("the corner pills (‹ Remote, Wall Display) hide under it", !!hide && /visibility:\s*hidden/.test(hide[1]) && /pointer-events:\s*none/.test(hide[1]));
ok("…by visibility, never display (the shelf's layout still measures them)", !!hide && !/display:/.test(hide[1]));

// The remote's own album page: Back at the top left, a chevron, brass in the Mallard theme.
const style = read("public/style.css"), index = read("public/index.html"), hifi = read("public/hifi.css");
ok("the remote's album Back sits at the top left", /\.modal-close \{ position: absolute; top: 12px; left: 12px;/.test(style));
const mc = index.slice(index.indexOf('class="modal-close'), index.indexOf("</button>", index.indexOf('class="modal-close')));
ok("…a chevron, never a ×", /points="15 18 9 12 15 6"/.test(mc) && !/M18 6 6 18|x1="18"/.test(mc));
ok("…brass in the Mallard theme (--plum is the brass)", /\.modal \.modal-close,[\s\S]*?\{\s*border-radius: 50%; border-color: var\(--plum\); background: var\(--plum\)/.test(hifi) &&
  /--plum:\s*#c9a45c/.test(style));

// Mallard: the album page's back is the brass disc at the top start; the Shelf drops its Remote pill over an album.
const album = read("android/app/src/main/java/com/musicd/mallard/AlbumScreen.kt");
ok("Mallard's album Back: 40 at the top start, 12 in", /FilledIconButton\(onClick = onBack, colors = disc, modifier = Modifier\.parity\("album\.back"[^\n]*padding\(start = 12\.dp, top = 12\.dp\)\.size\(40\.dp\)\.align\(Alignment\.TopStart\)\)/.test(album));
const corners = read("android/core/src/main/kotlin/com/musicd/mallard/client/ShelfCorners.kt");
ok("Mallard's Shelf: no Remote pill over an open album", /fun remote\(albumOpen: Boolean\): Boolean = !albumOpen/.test(corners));
ok("…and the Shelf asks it", /if \(ShelfCorners\.remote\(opened != null\)\)/.test(read("android/app/src/main/java/com/musicd/mallard/ShelfScreen.kt")));

console.log(fail ? `\n${fail} FAILED (${pass} passed)` : `\n${pass}/${pass} album Back checks hold.`);
process.exit(fail ? 1 : 0);
