"use strict";

/* Generic plugin browsing. The menus below are XMLBrowser's own shapes
 * (Slim/Control/XMLBrowser.pm: base.actions templates, itemsParams, item params
 * only on playable rows, search rows carrying __TAGGEDINPUT__, textarea hoisted
 * into window), and the merge rule is Material's browseBuildCommand. */

const makeApps = require("./apps");
const { buildAction, commandWords, withTerm, allowedCommand, rowImage, shapeMenu, makeTokenStore, TAGGED } = makeApps._internal;

let pass = 0, fail = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log("  [PASS]", label); }
  else { fail++; console.log("  [FAIL]", label, extra !== undefined ? "— " + JSON.stringify(extra) : ""); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A plugin's menu as XMLBrowser answers it under menu:1.
const BASE = {
  actions: {
    go:   { cmd: ["tidal", "items"], params: { menu: "tidal" }, itemsParams: "params" },
    play: { cmd: ["tidal", "playlist", "play"], params: { menu: "tidal" }, itemsParams: "params", nextWindow: "nowPlaying" },
    add:  { cmd: ["tidal", "playlist", "add"], params: { menu: "tidal" }, itemsParams: "params" },
    "add-hold": { cmd: ["tidal", "playlist", "insert"], params: { menu: "tidal" }, itemsParams: "params" },
    more: { cmd: ["tidal", "items"], params: { menu: "tidal" }, itemsParams: "params", window: { isContextMenu: 1 } },
  }
};
const MENU = {
  count: 6, offset: 0, base: BASE,
  window: { windowStyle: "icon_list", text: "TIDAL" },
  item_loop: [
    { text: "Search", type: "search", input: { len: 1, title: "Search TIDAL" },
      actions: { go: { cmd: ["tidal", "items"], params: { menu: "tidal", item_id: "0", search: TAGGED } } } },
    { text: "My Mixes", type: "link", addAction: "go", actions: { go: { cmd: ["tidal", "items"], params: { menu: "tidal", item_id: "1" } } },
      "icon-id": "/plugins/TIDAL/html/mixes.png" },
    { text: "Kid A\nRadiohead", type: "playlist", params: { item_id: "2", isContextMenu: 1 }, icon: "https://resources.tidal.com/images/x/320x320.jpg",
      presetParams: { favorites_url: "tidal://album:123" } },
    { text: "Everything In Its Right Place\nRadiohead", type: "audio", params: { item_id: "3" }, goAction: "play", style: "itemplay",
      icon: "/imageproxy/https%3A%2F%2Fresources.tidal.com%2Fimages%2Fy%2F320x320.jpg/image.jpg" },
    { text: "Account", style: "itemNoAction" },
    { text: "Tidal Connect", weblink: "https://tidal.com/connect" },
  ]
};

console.log("merge rule");
{
  const it = MENU.item_loop[2];
  const play = buildAction(BASE, it, "play");
  ok("action params first, then the row's itemsParams", eq(play.params, { menu: "tidal", item_id: "2", isContextMenu: 1 }), play.params);
  ok("the action's nextWindow is kept", play.nextWindow === "nowPlaying");
  const first = buildAction({ actions: { play: { cmd: ["x", "playlist", "play"], params: { item_id: "A" }, itemsParams: "params" } } },
    { params: { item_id: "B", touchToPlay: "1", empty: "" } }, "play");
  ok("first writer wins: the action's own param over the row's", first.params.item_id === "A");
  ok("touchToPlay and empty values dropped", !("touchToPlay" in first.params) && !("empty" in first.params));
  const noItems = buildAction({ actions: { go: { cmd: ["x", "items"], params: { menu: "x" } } } }, { params: { item_id: "9" } }, "go");
  ok("row params used only when the action names them (itemsParams)", eq(noItems.params, { menu: "x" }), noItems.params);
  ok("a row's own go wins over base's", buildAction(BASE, MENU.item_loop[1], "go").params.item_id === "1");
  ok("'none' is no action", buildAction({ actions: { play: "none" } }, { params: { item_id: "1" } }, "play") === null);
  ok("go falls back to do", buildAction({}, { actions: { do: { cmd: ["x", "items"], params: {} } } }, "go").cmd[0] === "x");
  const parent = buildAction({ parentParams: { item_id: "P" }, actions: { go: { cmd: ["x", "items"], params: {} } } }, {}, "go");
  ok("base.parentParams appended", parent.params.item_id === "P");
}

console.log("commands");
{
  const go = buildAction(BASE, MENU.item_loop[1], "go");
  ok("a browse gets paging, then its params", eq(commandWords(go, 0, 50), ["tidal", "items", 0, 50, "menu:tidal", "item_id:1"]), commandWords(go, 0, 50));
  ok("a browse with no menu param asks for the menu format", commandWords({ cmd: ["x", "items"], params: {} }, 0, 10).includes("menu:1"));
  ok("count clamped to 500", commandWords(go, 0, 99999)[3] === 500);
  const play = buildAction(BASE, MENU.item_loop[2], "play");
  ok("a play has no paging", eq(commandWords(play, 0, 50), ["tidal", "playlist", "play", "menu:tidal", "item_id:2", "isContextMenu:1"]));
  const s = withTerm(buildAction(BASE, MENU.item_loop[0], "go"), "kid a");
  ok("the search term replaces __TAGGEDINPUT__", s.params.search === "kid a" && !JSON.stringify(s).includes(TAGGED));
}

console.log("allowlist");
{
  const tags = new Set(["tidal", "qobuz"]);
  ok("an advertised app, any verb of its own", allowedCommand(["tidal", "items"], tags) && allowedCommand(["podcasts", "items"], new Set(["podcasts"])) && allowedCommand(["tidal", "subscribe"], tags));
  ok("a standard menu with a known verb", allowedCommand(["trackinfo", "items"], tags) && allowedCommand(["jivefavorites", "add"], tags));
  ok("anything else refused", !allowedCommand(["rescan"], tags) && !allowedCommand(["pref", "x"], tags) && !allowedCommand(["playlist", "clear"], tags));
  ok("a standard menu with an unknown verb refused", !allowedCommand(["favorites", "rename"], tags));
  ok("an unadvertised plugin refused", !allowedCommand(["spotty", "items"], tags));
}

console.log("pictures");
{
  ok("absolute → url- key", rowImage({ icon: "https://a/b.jpg" }).image_key === "url-" + Buffer.from("https://a/b.jpg").toString("base64url"));
  ok("imageproxy unwrapped to its url", rowImage({ icon: "/imageproxy/https%3A%2F%2Fa%2Fb.jpg/image.jpg" }).image_key === "url-" + Buffer.from("https://a/b.jpg").toString("base64url"));
  ok("server path → image_path, rooted", rowImage({ "icon-id": "plugins/Qobuz/html/images/icon.png" }).image_path === "/plugins/Qobuz/html/images/icon.png");
  ok("a cover id → image_key", rowImage({ "icon-id": "a3f9c210" }).image_key === "a3f9c210" && rowImage({ "icon-id": "1234" }).image_key === "1234");
  ok("a negative cover id (LMS's placeholder) → nothing", eq(rowImage({ "icon-id": "-1234" }), {}));
  ok("none → nothing", eq(rowImage({}), {}));
}

console.log("rows");
{
  const seen = [];
  const mint = (act) => { seen.push(act); return "t" + (seen.length - 1); };
  const m = shapeMenu(MENU, mint);
  const [search, node, album, track, text, link] = m.rows;
  ok("title, total, offset", m.title === "TIDAL" && m.total === 6 && m.offset === 0);
  ok("search row asks for a term", search.kind === "search" && search.prompt === "Search TIDAL" && !!search.search);
  ok("a folder opens", node.kind === "node" && !!node.go && node.image_path === "/plugins/TIDAL/html/mixes.png");
  ok("an album: play, add, insert, more and open", album.kind === "playable" && album.play && album.add && album.insert && album.more && album.go && !album.tap_plays);
  ok("its two lines", album.title === "Kid A" && album.subtitle === "Radiohead");
  ok("its durable url passed through", album.url === "tidal://album:123");
  ok("a touch-to-play track plays on tap, no open", track.kind === "playable" && track.tap_plays && !track.go);
  ok("no-action row is text", text.kind === "text" && !text.go);
  ok("a weblink is a link", link.kind === "link" && link.weblink === "https://tidal.com/connect");
  ok("the client gets tokens, never commands", !JSON.stringify(m).includes("playlist") && !JSON.stringify(m).includes("item_id"));
  const login = shapeMenu({ count: 0, item_loop: [], window: { textarea: "Please sign in to TIDAL in LMS's settings." } }, mint);
  ok("a hoisted textarea is the notice", login.notice === "Please sign in to TIDAL in LMS's settings." && login.rows.length === 0);
  ok("a network error is the notice", shapeMenu({ count: 0, networkerror: "timeout" }, mint).notice === "timeout");
  const radio = shapeMenu({ item_loop: [{ text: "Random album", radio: 1, actions: { do: { cmd: ["dstm", "items"], params: {} } } }, { text: "Off", radio: 0, actions: { do: { cmd: ["dstm", "items"], params: {} } } }] }, mint);
  ok("radio choices, the chosen one marked", radio.rows[0].kind === "choice" && radio.rows[0].selected && !radio.rows[1].selected && !!radio.rows[0].do);
  ok("the Library's album grid when most rows are albums with covers", shapeMenu({ item_loop: Array(5).fill(MENU.item_loop[2]), base: BASE }, mint).layout === "albums");
}

console.log("tokens");
{
  let t = 0;
  const store = makeTokenStore({ ttlMs: 1000, cap: 3, now: () => t });
  const a = store.put({ cmd: ["x", "items"], params: {} });
  ok("a token answers its action", store.get(a).cmd[0] === "x");
  t = 2000;
  ok("an expired token answers nothing", store.get(a) === null);
  ok("an unknown token answers nothing", store.get("nope") === null && store.get(undefined) === null);
  t = 0; for (let i = 0; i < 10; i++) store.put({ cmd: ["x", "items"], params: {} });
  ok("the store is capped", store.size <= 3, store.size);
}

console.log("engine");
(async () => {
  const sent = [];
  const answers = {
    myapps: { item_loop: [{ text: "TIDAL", "icon-id": "plugins/TIDAL/html/icon.png", actions: { go: { cmd: ["tidal", "items"], params: { menu: "tidal" } } } }] },
    radios: { item_loop: [{ text: "TuneIn", actions: { go: { cmd: ["tunein", "items"], params: { menu: "radio" } } } }] },
    tidal: MENU,
  };
  const request = async (pid, words) => {
    sent.push([pid, words]);
    if (words[0] === "tidal" && words[1] === "playlist") return { count: 0 };
    if (words[0] === "spotty") { const e = new Error("socket hang up"); throw e; }
    return answers[words[0]] || {};
  };
  const log = { debug() {}, warn() {}, trace() {} };
  const apps = makeApps({ request, log });
  const l = await apps.list("aa:bb");
  ok("apps and radio listed, each with a root token", l.apps[0].tag === "tidal" && l.apps[0].image_path === "/plugins/TIDAL/html/icon.png" && !!l.apps[0].go && l.radio[0].tag === "tunein");
  ok("myapps asked with the player (condition applies)", sent[0][0] === "aa:bb" && sent[0][1][0] === "myapps");
  const root = await apps.browse(l.apps[0].go, "aa:bb", 0, 50);
  ok("the root browses with the player, paged", sent.some(s => s[0] === "aa:bb" && s[1][0] === "tidal" && s[1][2] === 0 && s[1][3] === 50) && root.rows.length === 6);
  const r = await apps.act(root.rows[2].play, "aa:bb");
  ok("play runs the merged command and says where to go", r.ok && r.next_window === "nowPlaying" && sent.some(s => s[1].join(" ") === "tidal playlist play menu:tidal item_id:2 isContextMenu:1"));
  const more = await apps.act(root.rows[2].more, "aa:bb");
  ok("more answers a menu", Array.isArray(more.menu && more.menu.rows));
  await apps.search(root.rows[0].search, "kid a", "aa:bb", 0, 20);
  ok("search sends the term", sent.some(s => s[1].includes("search:kid a")));
  let threw = null;
  try { await apps.search(root.rows[1].go, "x", "aa:bb"); } catch (e) { threw = e; }
  ok("a search on a row that takes none is refused", threw && threw.status === 400);
  threw = null;
  try { await apps.browse("forged", "aa:bb"); } catch (e) { threw = e; }
  ok("an unknown token is 410", threw && threw.status === 410 && threw.expired);
  apps.reset();
  threw = null;
  try { await apps.browse(l.apps[0].go, "aa:bb"); } catch (e) { threw = e; }
  ok("a reset forgets every token", threw && threw.status === 410);

  // Pitchfork review TEXT never reaches a client (UK-law rule): with the Pitchfork Reviews plugin installed, its rows'
  // second line carries the review's blurb ("Score 8.4/10 · date · genre - <capsule>") and its detail page a text row
  // with the whole of it (SimonArnold002/LMS-Pitchfork-Reviews Browse.pm _line2 / reviewDetail).
  const PF_BASE = { actions: { go: { cmd: ["pitchforkreviews", "items"], params: { menu: "pitchforkreviews" }, itemsParams: "params" },
    play: { cmd: ["pitchforkreviews", "playlist", "play"], params: { menu: "pitchforkreviews" }, itemsParams: "params" } } };
  const pf = makeApps({ log, request: async (pid, words) => {
    if (words[0] === "myapps") return { item_loop: [{ text: "Pitchfork Reviews", actions: { go: { cmd: ["pitchforkreviews", "items"], params: { menu: "pitchforkreviews" } } } }] };
    if (words[0] === "pitchforkreviews" && words[1] === "items") return { base: PF_BASE, item_loop: [
      { text: "Ants From Up There\nScore 8.4/10 · 2022-02-04 · Rock - A stunning, sweeping record that", type: "playlist", params: { item_id: "1.1" }, actions: { go: { cmd: ["pitchforkreviews", "items"], params: { item_id: "1.1" } } } },
      { text: "Pitchfork calls it a stunning, sweeping record that finds the band at its peak.", type: "text" },
      { text: "Read the review on Pitchfork", weblink: "https://pitchfork.com/reviews/albums/x/" }] };
    return { item_loop: [{ text: "Added. A stunning, sweeping record" }] };
  } });
  const pl = await pf.list("aa:bb");
  const pm = await pf.browse(pl.apps[0].go, "aa:bb", 0, 50);
  const said = JSON.stringify(pm);
  ok("Pitchfork Reviews: no review text reaches the client (" + pm.rows.map((x) => x.kind).join(",") + ")", !/stunning|sweeping|peak/.test(said));
  const played = pm.rows[0].play ? await pf.act(pm.rows[0].play, "aa:bb") : null;
  ok("…and an action's spoken answer says none of it", played && played.ok && played.message === null);
  ok("…its albums, their titles and the link to the review stay", pm.rows.some((x) => x.title === "Ants From Up There" && x.kind !== "text") && pm.rows.some((x) => x.kind === "link"));

  // A plugin's own context menu (Listen Later, SimonArnold002: each saved album's itemActions.info →
  // `listenlater contextmenu id:N`, whose rows run `listenlater move|remove` with nextWindow "parent").
  const llSent = [];
  const ll = makeApps({ log, request: async (pid, words) => {
    llSent.push(words.join(" "));
    if (words[0] === "myapps") return { item_loop: [{ text: "Listen Later", actions: { go: { cmd: ["listenlater", "items"], params: { menu: "listenlater" } } } }] };
    if (words[1] === "items") return { item_loop: [{ text: "Jimi Hendrix – Both Sides of the Sky (2018)", type: "playlist", params: { item_id: "1.0" },
      actions: { go: { cmd: ["listenlater", "items"], params: { item_id: "1.0" } }, play: { cmd: ["listenlater", "playlist", "play"], params: { item_id: "1.0" } },
        more: { cmd: ["listenlater", "contextmenu"], params: { id: 7 } } } }] };
    if (words[1] === "contextmenu") return { count: 2, item_loop: [
      { text: "Move to Wish List", actions: { do: { player: 0, cmd: ["listenlater", "move"], params: { id: 7, status: "wishlist" } } }, nextWindow: "parent" },
      { text: "Remove", actions: { do: { player: 0, cmd: ["listenlater", "remove"], params: { id: 7 } } }, nextWindow: "parent" }] };
    return {};
  } });
  const llList = await ll.list("aa:bb");
  const saved = await ll.browse(llList.apps[0].go, "aa:bb", 0, 50);
  const ctx = await ll.act(saved.rows[0].more, "aa:bb");
  ok("a row's More answers the plugin's menu, though its command isn't `items` (" + (ctx.menu ? ctx.menu.rows.map((x) => x.title).join(", ") : "no menu") + ")",
    !!ctx.menu && ctx.menu.rows.length === 2 && llSent.some((w) => w.startsWith("listenlater contextmenu") && w.includes("id:7")));
  ok("…its command rows can be tapped (kind do), not dead text", ctx.menu && ctx.menu.rows.every((x) => x.kind === "do" && !!x.do));
  const moved = ctx.menu ? await ll.act(ctx.menu.rows[0].do, "aa:bb") : {};
  ok("…and run the plugin's own verb, then go back to the list as it asks", moved.ok && moved.next_window === "parent"
    && llSent.some((w) => w.startsWith("listenlater move") && w.includes("id:7") && w.includes("status:wishlist")));

  // A row that changes something and redraws (Listening History's "Sorted by date (tap to change)": a link whose go says
  // nextWindow "refresh", Browse.pm _sortRow): it runs, then the list is read again — not opened as an empty page.
  const lhSent = [];
  const lh = makeApps({ log, request: async (pid, words) => {
    lhSent.push(words.join(" "));
    if (words[0] === "myapps") return { item_loop: [{ text: "Listening History", actions: { go: { cmd: ["listeninghistory", "items"], params: { menu: "listeninghistory" } } } }] };
    if (words[1] === "items" && words.includes("item_id:0.0")) return { item_loop: [] };   // the toggle: the plugin answers an empty menu
    if (words[1] === "items") return { item_loop: [
      { text: "Sorted by date (tap to change)", type: "link", actions: { go: { cmd: ["listeninghistory", "items"], params: { item_id: "0.0" }, nextWindow: "refresh" } } },
      { text: "Mezzanine\nMassive Attack", type: "playlist", params: { item_id: "0.1" }, actions: { go: { cmd: ["listeninghistory", "items"], params: { item_id: "0.1" } } } }] };
    return {};
  } });
  const lhList = await lh.list("aa:bb");
  const hist = await lh.browse(lhList.apps[0].go, "aa:bb", 0, 50);
  ok("a row whose go says nextWindow refresh is a `do`, not a folder", hist.rows[0].kind === "do" && !!hist.rows[0].do && !hist.rows[0].go);
  const sorted = await lh.act(hist.rows[0].do, "aa:bb");
  ok("…tapped, it runs the plugin's command and asks for the list again (" + JSON.stringify(sorted) + ")", sorted.ok === true && sorted.next_window === "refresh" && !sorted.menu
    && lhSent.some((w) => w.startsWith("listeninghistory items") && w.includes("item_id:0.0")));
  ok("…and the album row beside it still opens", hist.rows[1].kind === "playable" && !!hist.rows[1].go);

  // An app that files itself under Radio (Listening History's Plugin.pm: OPMLBased menu => 'radios') is listed with the
  // apps, in name order, and not under Radio as well (owner: "It is installed so I am confused why it doesn't show in apps").
  const filed = makeApps({ log, appFromRadio: require("./mpphooks").mppHooks({ records: () => [], findRecordByName: () => null }).appFromRadio, request: async (pid, words) => {
    if (words[0] === "myapps") return { item_loop: [{ text: "Qobuz", actions: { go: { cmd: ["qobuz", "items"], params: { menu: "qobuz" } } } },
      { text: "Listen Later", actions: { go: { cmd: ["listenlater", "items"], params: { menu: "listenlater" } } } }] };
    if (words[0] === "radios") return { item_loop: [{ text: "Listening History", actions: { go: { cmd: ["listeninghistory", "items"], params: { menu: "radio" } } } },
      { text: "TuneIn Radio", actions: { go: { cmd: ["radiotime", "items"], params: { menu: "radio" } } } }] };
    return {};
  } });
  const filedList = await filed.list("aa:bb", true);
  ok("Listening History is with the apps, in name order (" + filedList.apps.map((x) => x.name).join(", ") + ")",
    filedList.apps.map((x) => x.name).join("|") === "Listen Later|Listening History|Qobuz" && filedList.apps.find((x) => x.tag === "listeninghistory").kind === "app");
  ok("…and not under Radio too (" + filedList.radio.map((x) => x.name).join(", ") + ")", filedList.radio.map((x) => x.name).join("|") === "TuneIn Radio");

  // The MPP's album hook: a row it recognises carries the library album's offset (the apps open their own page).
  const hooked = makeApps({ log, albumFor: (tag, item) => (tag === "listenlater" && /Both Sides/.test(item.text) ? { offset: 7, title: "Both Sides of the Sky", subtitle: "Jimi Hendrix", image_key: "ab12" } : null), request: async (pid, words) => (words[0] === "myapps"
    ? { item_loop: [{ text: "Listen Later", actions: { go: { cmd: ["listenlater", "items"], params: {} } } }] }
    : { item_loop: [{ text: "Jimi Hendrix – Both Sides of the Sky (2018)", type: "playlist", params: { item_id: "1.0" }, actions: { go: { cmd: ["listenlater", "items"], params: { item_id: "1.0" } } } },
      { text: "Wish List (0)", type: "text" }] }) });
  const hl = await hooked.list("aa:bb");
  const hm = await hooked.browse(hl.apps[0].go, "aa:bb", 0, 50);
  ok("a row the MPP knows is a library album carries it (offset, its own title and cover); others don't", hm.rows[0].album_offset === 7 && hm.rows[0].album.title === "Both Sides of the Sky" && hm.rows[0].album.image_key === "ab12" && hm.rows[1].album_offset === undefined);

  // The MPP's folders for Listen Later (lib/listenlater.js folders): its top menu, as the plugin draws it, is a header
  // per list with that list's albums under it (Browse.pm topLevel/_section/_header).
  const folderSent = [];
  const TOP = { count: 6, item_loop: [
    { text: "Plugin Settings", weblink: "/plugins/ListenLater/settings.html", type: "link", image: "plugins/ListenLater/html/images/SettingsIcon_MTL_icon_settings.png" },
    { text: "Listen Later (2)", type: "text", icon: "plugins/ListenLater/html/later.png" },
    { text: "King Gizzard & The Lizard Wizard \u2013 Butterfly 3001 (2022)", type: "playlist", image: "plugins/ListenLater/html/images/ListenLaterIcon_svg.png", params: { item_id: "1.1" }, actions: { go: { cmd: ["listenlater", "items"], params: { item_id: "1.1" } } } },
    { text: "Agnes Obel \u2013 Aventine (Deluxe Version) (2013)", type: "playlist", image: "https://static.qobuz.com/images/covers/ab/cd/abc_600.jpg", params: { item_id: "1.2" }, actions: { go: { cmd: ["listenlater", "items"], params: { item_id: "1.2" } } } },
    { text: "Wish List (0)", type: "text" }, { text: "Played (0)", type: "text" }] };
  const fold = makeApps({ log, reshape: require("./listenlater").folders, request: async (pid, words) => {
    folderSent.push(words.join(" "));
    if (words[0] === "myapps") return { item_loop: [{ text: "Listen Later", actions: { go: { cmd: ["listenlater", "items"], params: { menu: "listenlater" } } } }] };
    if (words.some((w) => String(w).startsWith("item_id:"))) return { count: 1, item_loop: [{ text: "Chord Left", type: "audio", params: { item_id: "1.2.0" } }] };
    return TOP;
  } });
  const fl = await fold.list("aa:bb");
  const top = await fold.browse(fl.apps[0].go, "aa:bb", 0, 50);
  ok("Listen Later's lists are folders, its Settings row first (" + top.rows.map((x) => x.kind + ":" + x.title).join(", ") + ")",
    top.rows.map((x) => x.title).join("|") === "Plugin Settings|Listen Later (2)|Wish List (0)|Played (0)" && top.rows.slice(1).every((x) => x.kind === "node" && !!x.go));
  const later = top.rows[1] && top.rows[1].go ? await fold.browse(top.rows[1].go, "aa:bb", 0, 50) : { title: "", rows: [] };
  ok("a folder holds its own list's albums, titled by it (" + later.title + ": " + later.rows.map((x) => x.title.split(" \u2013 ")[0]).join(", ") + ")",
    later.title === "Listen Later" && later.rows.length === 2 && later.rows.every((x) => x.kind !== "text"));
  ok("the folders and Settings wear the app's icons, not the plugin's pictures (" + top.rows.map((x) => x.symbol).join(", ") + ")",
    top.rows.map((x) => x.symbol).join("|") === "settings|later|wishlist|played" && top.rows.every((x) => !x.image_key && !x.image_path));
  ok("a folder is an album grid, each album its title over its artist (" + later.layout + ": " + later.rows.map((x) => x.title + " / " + x.subtitle).join(", ") + ")",
    later.layout === "albums" && later.rows[0].title === "Butterfly 3001" && later.rows[0].subtitle === "King Gizzard & The Lizard Wizard" && later.rows[1].title === "Aventine (Deluxe Version)");
  ok("an album the plugin has no cover for is blank, not the plugin's icon; a cover it has is kept",
    !later.rows[0].image_key && !later.rows[0].image_path && /^url-/.test(later.rows[1].image_key || ""));
  const wish = top.rows[2] && top.rows[2].go ? await fold.browse(top.rows[2].go, "aa:bb", 0, 50) : { title: "", rows: [1] };
  ok("an empty one is empty", wish.rows.length === 0 && wish.title === "Wish List");
  ok("the folder's place never reaches LMS, and the whole list is read at once", folderSent.filter((w) => w.startsWith("listenlater items")).every((w) => !w.includes("mpp_section") && w.includes("listenlater items 0 500")));
  if (later.rows[1]) await fold.browse(later.rows[1].go, "aa:bb", 0, 50);
  ok("inside an album, the plugin's own menu as it is", folderSent[folderSent.length - 1].includes("item_id:1.2") && !folderSent[folderSent.length - 1].includes(" 0 500 "));

  console.log(`\n${pass}/${pass + fail} apps tests passed.`);
  if (fail) process.exit(1);
})();
