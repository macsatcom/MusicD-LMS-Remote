"use strict";
// Tablets as the phone app, bigger (owner, 2026-11-29: "tablet webpages and android tablet app … exactly as the phone
// Mallard app"; the phone web page "including no landscape view"). What the stylesheets must keep: Now playing's cover
// Mallard's framed square on every screen (NowPlayingScreen.kt), no two-column Now playing sideways, Home's rows one
// row, the Shelf's album view one column wherever the three columns don't take, and a phone turned sideways told to
// turn back on the Shelf as on the remote.
const fs = require("fs");
const path = require("path");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const style = read("public/style.css"), shelfOpen = read("public/shelf-open.css"), shelf = read("public/shelf.css");

ok("Now playing's cover: the largest square the room leaves (a size container), rounded 12",
  /\.modal\.np-mode\.tab-album \.modal-art \{[^}]*container-type: size;/.test(style)
  && /\.modal\.np-mode\.tab-album \.modal-art img \{[^}]*width: min\(100cqw, 100cqh\);[^}]*height: min\(100cqw, 100cqh\);[^}]*border-radius: 12px;/.test(style));
ok("…never bled to the edges, never masked", !/\.modal\.np-mode\.tab-album \.modal-art \{[^}]*calc\(100% \+ 36px\)/.test(style)
  && !/\.modal\.np-mode\.tab-album \.modal-art img \{[^}]*mask-image: linear-gradient/.test(style));
ok("no two-column Now playing on a sideways screen", !/@media \(min-width: 720px\) and \(orientation: landscape\)/.test(style));
ok("Home's rows are one row on every screen (no landscape two-row rule)", !/\.home-carousel \{ grid-template-rows: repeat\(2, auto\); \}/.test(style));

{
  // item 116: an iPad held sideways in Safari is ~740 high under the browser's bars — a tablet still, by its screen: the
  // Random albums wall's phone layout (three fixed columns) asks the screen as well as the window, at all three places
  const app = read("public/app.js");
  const byScreen = (app.match(/Math\.min\(screen\.width, screen\.height\) (?:>= 600|< 600)/g) || []).length;
  ok("the phone wall is a phone's by its screen too, not by a short window alone (" + byScreen + " of 3)", byScreen === 3);
}
{
  // item 117: Smart Picks on a tablet or a desktop two by two, a phone's cards as they were; Queue on every card
  const app = read("public/app.js");
  ok("Smart Picks: two columns from 700 wide, the cards' buttons in a row under the words",
    /@media \(min-width: 700px\) \{\s*\.pick-list \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/.test(style));
  ok("…and Queue on every card, the library's album queued by its offset", /queue\.addEventListener\("click", \(\) => owned \? window\.__albumAction\(\[\{ offset: pick\.offset/.test(app)
    && !/if \(!owned\) \{\s*const queue/.test(app));
}
// item 115 (Rouen's v1.8.66 rules): older iPad WebKit gives every <button> align-items: flex-start, which sized an album
// tile's words (a <button> laid out as a flex column) to their widest line: into the next tile, the page pushed sideways
ok("buttons say align-items: normal outright, a tile's words never wider than it",
  /\nbutton \{ font-family: inherit; align-items: normal; \}/.test(style) && /\.album-meta \{[^}]*min-width: 0; max-width: 100%;/.test(style));
// item 120 (owner): Now playing's artist and album a little bigger — 20 and 16, the title's 27 and its two lines kept;
// Mallard's NowPlayingScreen the same
ok("Now playing: artist 20, album 16", /\.np-artist \{ font-size: 20px;/.test(style) && /\.np-album \{\s*font-size: 16px;/.test(style)
  && /\.np-track-main \{ display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;/.test(style));
const THREE = "(min-aspect-ratio: 9/10) and (min-width: 700px) and (min-height: 600px)";
ok("the Shelf's album view is one column wherever the three columns don't take", shelfOpen.includes("@media not all and " + THREE + " {")
  && shelfOpen.includes("@media " + THREE + " {") && !/@media \(min-width: 720px\)/.test(shelfOpen) && !/@media \(max-width: 719px\)/.test(shelfOpen));
ok("…its cover Mallard's sleeve, centred, two thirds of the screen up to 300", /\.ov-art \{[^}]*width: min\(67vw, 300px\);[^}]*margin: 64px auto 0;/.test(shelfOpen));

const block = /@media \(orientation: landscape\) and \(max-height: (\d+)px\) \{\s*\.landscape-block \{ display: flex; \}/;
const a = block.exec(style), b = block.exec(shelf);
ok("a phone turned sideways is told to turn back, on the remote and on the Shelf, by the same rule", !!a && !!b && a[1] === b[1]
  && read("public/shelf.html").includes('id="landscape-block"') && read("public/index.html").includes('id="landscape-block"'));
ok("an installed app may turn (the notice holds a phone; a tablet turns to its three columns)", /"orientation": "any"/.test(read("public/manifest.webmanifest")));

console.log(`\n${pass}/${pass + fail} tablet tests passed.`);
process.exit(fail ? 1 : 0);
