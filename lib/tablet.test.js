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
// Smart Picks' tiles are the other rows' size (owner, 5 Dec, item 207: "album tiles are not the same size as other carousel
// tiles. Reduce smart pick tiles to match"): 144 a tile in both apps, as Home's carousels' columns
{
  const hifi = read("public/hifi.css"), tiles = read("android/app/src/main/java/com/musicd/mallard/HomeTiles.kt");
  const col = /\.home-carousel \{ grid-auto-columns: calc\((\d+)px \* var\(--ui-tile, 1\)\);/.exec(hifi), pick = /\.home-carousel \.pick-card \{ width: calc\((\d+)px \* var\(--ui-tile, 1\)\); \}/.exec(hifi);
  ok("the page's Smart Picks card is the carousel's column, 144", !!col && !!pick && col[1] === "144" && pick[1] === col[1]);
  const random = /home\.random-album[^\n]*\.width\(\((\d+) \* prefs\.tile\)\.dp\)/.exec(tiles), mallard = /home\.pick", Contract[^\n]*\.width\(\((\d+) \* prefs\.tile\)\.dp\)/.exec(tiles);
  ok("Mallard's Home pick is its other tiles' 144", !!random && !!mallard && random[1] === "144" && mallard[1] === random[1]);
}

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
// item 123 (owner): Now playing and every album view in the album page's type — the title in the serif, the artist in brass
// 600 (links as before); the three-column album view no longer dims the artist; the Shelf's album view the same; Mallard too
{
  const hifi = read("public/hifi.css"), album = read("public/album-page.css");
  const kt = (f) => read("android/app/src/main/java/com/musicd/mallard/" + f);
  ok("Now playing: the artist brass 600, its separators dim", /\.np-artist \{ font-size: 20px; color: var\(--accent-text\); font-weight: 600;/.test(style)
    && /\.np-artist \.np-artist-link \{\s*color: inherit;/.test(style) && /\.np-artist \.np-artist-sep \{ color: var\(--text-dim\); font-weight: 400; \}/.test(style));
  ok("…its track in the album title's serif", /\[data-palette="hifi"\] \.np-track \{ font-family: var\(--font-display\); font-weight: 400; letter-spacing: \.01em; \}/.test(hifi));
  ok("…every album view's artist brass 600, three columns too", /\.modal:not\(\.np-mode\) \.modal-subtitle \.modal-artist-link \{ color: var\(--accent-text\); font-weight: 600; \}/.test(album)
    && !/\.modal-artist-link \{ color: var\(--text-dim\)/.test(album) && /\.ov-sub \{[^}]*color: var\(--accent-hi\); font-weight: 600;/.test(shelfOpen));
  ok("…Mallard's the same: Now playing's serif track and brass artists, the wide and plugin album pages' brass artists",
    /lineBox\(27\.sp, 31\.05\.sp, Face\.YOUNG_SERIF\), fontFamily = youngSerif, fontSize = 27\.sp, fontWeight = FontWeight\.W400/.test(kt("NowPlayingScreen.kt"))
    && (kt("NowPlayingScreen.kt").match(/fontWeight = FontWeight\.W600, color = brassText/g) || []).length === 2
    && /color = MaterialTheme\.colorScheme\.secondary, fontSize = 17\.sp, fontWeight = FontWeight\.W600/.test(kt("AlbumWideParts.kt"))
    && /color = MaterialTheme\.colorScheme\.secondary,\s*fontSize = 17\.sp, fontWeight = FontWeight\.W600,/.test(kt("AppAlbumPage.kt")));
}
const THREE = "(min-aspect-ratio: 9/10) and (min-width: 700px) and (min-height: 600px)";
ok("the Shelf's album view is one column wherever the three columns don't take", shelfOpen.includes("@media not all and " + THREE + " {")
  && shelfOpen.includes("@media " + THREE + " {") && !/@media \(min-width: 720px\)/.test(shelfOpen) && !/@media \(max-width: 719px\)/.test(shelfOpen));
ok("…its cover Mallard's sleeve, centred, two thirds of the screen up to 300", /\.ov-art \{[^}]*width: min\(67vw, 300px\);[^}]*margin: 64px auto 0;/.test(shelfOpen));

const block = /@media \(orientation: landscape\) and \(max-height: (\d+)px\) \{\s*\.landscape-block \{ display: flex; \}/;
const a = block.exec(style), b = block.exec(shelf);
ok("a phone turned sideways is told to turn back, on the remote and on the Shelf, by the same rule", !!a && !!b && a[1] === b[1]
  && read("public/shelf.html").includes('id="landscape-block"') && read("public/index.html").includes('id="landscape-block"'));
ok("an installed app may turn (the notice holds a phone; a tablet turns to its three columns)", /"orientation": "any"/.test(read("public/manifest.webmanifest")));

{
  // item 133 (owner): the Random albums wall on a tablet is seven by four sideways; upright five columns at the SAME
  // cover size, five rows when the fifth row's names stay on screen, else four
  const vm = require("vm");
  const run = (coarse, room) => {
    const props = {}, classes = new Set();
    const grid = { style: { setProperty: (k, v) => { props[k] = v; } }, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
      getBoundingClientRect: () => ({ top: room.gridTop }) };
    const main = { clientWidth: room.w, clientHeight: room.h, scrollTop: 0, getBoundingClientRect: () => ({ top: 0, bottom: room.h }) };
    const window = { innerWidth: room.w, innerHeight: room.h, screen: { width: room.sw, height: room.sh }, matchMedia: () => ({ matches: coarse }),
      getComputedStyle: () => ({ paddingLeft: "14", paddingRight: "14", paddingTop: "60", paddingBottom: room.foot }) };
    const ctx = { window, document: { querySelector: () => main, getElementById: () => grid } };
    vm.runInNewContext(read("public/wall-tablet.js"), ctx);
    const t = window.__tabletWall; t.fit(grid);
    return { is: t.is(), count: t.count(), art: parseInt(props["--tablet-art"], 10), cols: props["--tablet-cols"], fitted: classes.has("tablet-fit") };
  };
  // an iPad in Safari (its screen 820 × 1180 either way round), sideways and upright
  const side = run(true, { w: 1180, h: 740, sw: 820, sh: 1180, gridTop: 85, foot: "164" });
  const up = run(true, { w: 820, h: 1100, sw: 820, sh: 1180, gridTop: 85, foot: "164" });
  ok("sideways: seven columns by four rows (" + side.cols + ", " + side.count + ")", side.is && side.fitted && side.cols === "7" && side.count === 28);
  ok("…one cover size both ways round, the smaller of a seventh of the long side and a fifth of the short (" + side.art + ", " + up.art + ")",
    side.art === up.art && side.art === Math.floor(Math.min((1180 - 44 - 6 * 14) / 7, (820 - 44 - 4 * 14) / 5)));
  // upright: five rows of 147 + 56 + 16 don't fit 1100 − 164 − 85, so four
  ok("upright: five columns, four rows when a fifth row's names would be off the screen (" + up.cols + ", " + up.count + ")", up.cols === "5" && up.count === 20);
  const tall = run(true, { w: 768, h: 1300, sw: 768, sh: 1366, gridTop: 85, foot: "164" });
  ok("…five rows when the fifth row's names stay on (" + tall.count + ", art " + tall.art + ")",
    tall.count === 25 && 85 + 5 * (tall.art + 56) + 4 * 16 <= 1300 - 164);
  ok("…and a mouse's screen keeps its own wall", !run(false, { w: 1440, h: 900, sw: 1440, sh: 900, gridTop: 85, foot: "164" }).fitted);
  const app = read("public/app.js"), html = read("public/index.html");
  ok("…asked by app.js where it sizes, counts and re-fits the wall, the module loaded first",
    (app.match(/window\.__tabletWall/g) || []).length >= 5 && /window\.__tabletWall\.is\(\)\) return window\.__tabletWall\.count\(\)/.test(app)
    && html.indexOf('src="/wall-tablet.js"') > 0 && html.indexOf('src="/wall-tablet.js"') < html.indexOf('src="/app.js"')
    && /\.album-grid\.tablet-fit \{\s*grid-template-columns: repeat\(var\(--tablet-cols, 5\), var\(--tablet-art/.test(style));
}

{
  // item 136 (owner): Mallard's album tabs show in full across the page — never cut off, never scrolled sideways
  const phone = read("android/app/src/main/java/com/musicd/mallard/AlbumPhone.kt");
  const row = phone.slice(phone.indexOf("internal fun AlbumTabRow("), phone.indexOf("/** About's head"));
  ok("Mallard's album tabs: across the whole width, every tab in full, no sideways scroll",
    row.length > 0 && /Row\(Modifier\.fillMaxWidth\(\), horizontalArrangement = Arrangement\.SpaceEvenly\)/.test(row)
    && !/horizontalScroll|padding\(horizontal = 44/.test(row) && /maxLines = 1, softWrap = false/.test(row));
}

console.log(`\n${pass}/${pass + fail} tablet tests passed.`);
process.exit(fail ? 1 : 0);
