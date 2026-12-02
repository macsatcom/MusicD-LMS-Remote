// @ts-check
"use strict";
/*
 * Listen Later (SimonArnold002's LMS plugin, owner request: its user functions in both apps, natively). The plugin keeps
 * three lists (Listen Later, Wish List, Played) in its own database and has no read API yet, but it registers real CLI
 * verbs, needing no player (Plugin.pm addDispatch, [needClient 0]): `listenlater add|move|remove`. Its lists already
 * show and play through the generic apps engine; this adds what that cannot: "Add to Listen Later / Wish List" from an
 * album page.
 *
 *   GET  /api/listenlater         { installed }  (LMS's own `can listenlater add ?`, cached a minute)
 *   POST /api/listenlater/add     { offset, list: "later"|"wishlist" } → { ok, list } | 409 { error } (the plugin refused)
 *   POST /api/listenlater/add-album  { artist, album, service?, url?, year?, list } — an album an app's row names (albumWords)
 *
 * An add names the album by its LMS album id (source:library albumid:<id>), as the plugin's own album menu does, so it
 * replays the album the library holds; a merged album by its first part. Artist and title are the ones LMS scanned
 * (origArtist/origTitle), not an owner's edit, so the plugin's list says what LMS says.
 */

/** @typedef {{ request: (pid: string, words: any[]) => Promise<any> }} Lms */

const { bareTitle } = require("./qobuzlibrary");
const LISTS = { later: "Listen Later", wishlist: "Wish List" };

/**
 * The plugin's `add` words for a library album [rec] on [list].
 * @param {any} rec an index record (id, partIds, origTitle/title, origArtist/artist, year)
 * @param {"later"|"wishlist"} list
 * @param {string|null} [artwork] its picture (artworkOf) when the library has no Lyrion cover for it (item 110)
 * @returns {string[]|null} null when the record has no LMS album id (nothing the plugin could replay)
 */
function addWords(rec, list, artwork) {
  const id = (Array.isArray(rec && rec.partIds) && rec.partIds.length ? rec.partIds[0] : rec && rec.id);
  if (id === undefined || id === null || !/^\d+$/.test(String(id))) return null;
  const words = ["listenlater", "add", "source:library", "albumid:" + id];
  const artist = String(rec.origArtist || rec.artist || "").trim(), album = String(rec.origTitle || rec.title || "").trim();
  if (artist) words.push("artist:" + artist);
  if (album) words.push("album:" + album);
  if (rec.year) words.push("year:" + rec.year);
  const art = artworkOf({ image_key: rec.image_key }) || artwork;
  if (art) words.push("artwork:" + art);
  words.push("list:" + list);
  return words;
}

/**
 * The plugin's `add` words for an album on a streaming service (a Smart Pick, bug-list item 34): `source:<service>` as the
 * plugin spells it (qobuz, tidal, deezer, spotify), `svc:` the same; its id when the service gave one (passthrough), else
 * names only, which the plugin finds again by search when it is played (Plugin.pm _addCommand, ref_kind "search").
 * @param {{ source?: string, albumid?: string|null, artist?: string, album?: string, year?: any, artwork?: string|null }} o @param {"later"|"wishlist"|string} list
 * @returns {string[]|null} null without a source, an artist or an album
 */
function serviceWords(o, list) {
  const source = String(o.source || ""), artist = String(o.artist || "").trim(), album = String(o.album || "").trim();
  if (!/^[a-z]+$/.test(source) || !artist || !album) return null;
  const words = ["listenlater", "add", "source:" + source, "svc:" + source];
  if (o.albumid && /^[\w-]+$/.test(String(o.albumid))) words.push("albumid:" + o.albumid);
  words.push("artist:" + artist, "album:" + album);
  if (o.year) words.push("year:" + o.year);
  if (o.artwork) words.push("artwork:" + o.artwork);
  words.push("list:" + (list === "wishlist" ? "wishlist" : "later"));
  return words;
}

/**
 * The picture Listen Later keeps for a saved album, which its rows then wear (item 110: an album saved without one wears
 * the plugin's own icon, which the apps leave out, so its tile was blank). From what an app's row or a pick carries: an
 * absolute picture (image_key "url-…"), a Lyrion cover id (as "music/<id>/cover", as the plugin keeps the library's), or a
 * Lyrion path to a cover or a proxied picture. Null for anything else (a plugin's own icon is no cover), and never with a
 * space or line break (a command's tagged value ends at a line break).
 * @param {{ image_key?: any, image_path?: any }|null|undefined} b @returns {string|null}
 */
function artworkOf(b) {
  const key = String((b && b.image_key) || ""), path = String((b && b.image_path) || "");
  let out = null;
  const u = /^url-([A-Za-z0-9_-]+)$/.exec(key);
  if (u) { const s = Buffer.from(u[1], "base64url").toString("utf8"); if (/^https?:\/\/\S+$/i.test(s)) out = s; }
  else if (/^(?:[0-9a-f]{8}|[0-9]+)$/i.test(key)) out = "music/" + key + "/cover";
  else if (/^\/?(?:music\/[0-9a-f]+\/cover|imageproxy\/)\S*$/i.test(path)) out = path.replace(/^\/+/, "");
  return out && out.length <= 2000 ? out : null;
}

/** The plugin's word for each service an app's row names (its `service`, else its url's scheme). */
const SOURCES = { qobuz: "qobuz", tidal: "tidal", wimp: "tidal", deezer: "deezer", spotty: "spotify", spotify: "spotify" };

/**
 * The plugin's `add` words for an album an app's row names (owner, 2 Dec: ⋯ on a search's album, or on a plugin's album
 * page, offers Listen Later and Wish List as a library album's does): the library's album [rec] when it has it, else the
 * album on its service — `service` (lib/appalbums.js withService) or its url's scheme (tidal://album:<id>), its id from
 * the url when there is one, else names, which the plugin finds again by search.
 * The album's name goes without its service's marks (" (Hi-Res)", " [E]": bareTitle) and with its picture (artworkOf).
 * @param {{ artist?: string, album?: string, service?: string, url?: string, year?: any, image_key?: string, image_path?: string }} b @param {"later"|"wishlist"} list
 * @param {any} rec the library's album by those names (findAlbumByName), or null @returns {string[]|null}
 */
function albumWords(b, list, rec) {
  const artist = String((b && b.artist) || "").trim(), album = bareTitle((b && b.album) || "");
  if (!artist || !album) return null;
  const artwork = artworkOf(b);
  if (rec) return addWords(rec, list, artwork);
  const url = String((b && b.url) || "");
  const scheme = /^([a-z]+):/i.exec(url);
  const service = String((b && b.service) || (scheme ? scheme[1] : "")).toLowerCase();
  const id = /album[:/]+([\w-]+)/i.exec(url);
  return serviceWords({ source: /** @type {any} */ (SOURCES)[service] || "", albumid: id ? id[1] : null, artist, album, year: b.year, artwork }, list);
}

/**
 * @param {any} app Express app
 * @param {{ lms: () => Lms|null, notConnected: (res: any) => any, record: (offset: number) => any, log: any,
 *   player?: () => string|null, records?: () => any[], findRecordByName?: (title: string, artist: string) => any,
 *   albumOut?: (rec: any) => any, apps?: () => any }} deps
 */
function mountListenLater(app, deps) {
  /** @type {{ at: number, installed: boolean }|null} */
  let known = null;
  async function installed() {
    const lms = deps.lms();
    if (!lms) return false;
    if (known && Date.now() - known.at < 60 * 1000) return known.installed;
    try { const r = await lms.request("", ["can", "listenlater", "add", "?"]); known = { at: Date.now(), installed: Number(r && r._can) === 1 }; }
    catch (e) { deps.log.debug("listenlater: can failed:", /** @type {Error} */ (e).message); return known ? known.installed : false; }   // no answer: not "no" (item 57)
    return known.installed;
  }

  app.get("/api/listenlater", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!deps.lms()) return deps.notConnected(res);
    res.json({ installed: await installed() });
  });

  // Home's Listen Later and Wish List rows (owner request): a list's saved albums in the plugin's order, read from its top
  // menu once for both rows (a few seconds' cache), cut by place (sectionsOf), each found as a tap on it is (albumFinder).
  // One the library holds is the library's tile; any other (a Qobuz or TIDAL release not imported) is the plugin's own row
  // in its folder, with its artwork, opening the plugin's page for it (owner, 2 Dec: homeTiles). What neither can show is
  // counted (`others`), so the row can't claim a list is all it shows.
  /** @type {{ at: number, r: any }|null} */
  let top = null;
  const SECTION = { later: 0, wishlist: 1, played: 2 };
  app.get("/api/listenlater/albums", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const lms = deps.lms();
    if (!lms) return deps.notConnected(res);
    const list = /** @type {"later"|"wishlist"|"played"} */ (req.query.list === "wishlist" || req.query.list === "played" ? req.query.list : "later");
    if (!(await installed())) return res.json({ installed: false, list, albums: [], others: 0 });
    const pid = deps.player ? deps.player() : null;
    if (!pid) return res.json({ installed: true, list, albums: [], others: 0 });   // the plugin's menus are a player's
    try {
      if (!top || Date.now() - top.at > 5000) top = { at: Date.now(), r: await lms.request(pid, ["listenlater", "items", 0, WHOLE, "menu:1"]) };
      const sec = sectionsOf((top.r && top.r.item_loop) || []).sections[SECTION[list]];
      const find = albumFinder({ records: deps.records || (() => []), findRecordByName: deps.findRecordByName || (() => null) });
      const out = deps.albumOut || ((/** @type {any} */ rec) => ({ offset: rec.offset, title: rec.title, subtitle: rec.subtitle, image_key: rec.image_key }));
      const rows = sec ? sec.rows : [];
      const tiles = rows.map((it) => { const rec = find("listenlater", it); return rec ? out(rec) : null; });
      const engine = deps.apps ? deps.apps() : null;
      const page = await folderPage(engine, pid, list).catch(() => null);
      // the folder read only when a saved album isn't the library's: its rows carry the tokens that open the plugin's page
      const folder = page && engine && tiles.some((t, i) => !t && rows[i] && rows[i].type === "playlist")
        ? await engine.browse(page.go, pid, 0, WHOLE).then((/** @type {any} */ m) => m.rows || []).catch(() => []) : [];
      res.json({ installed: true, list, ...homeTiles(rows, tiles, folder), page });
    } catch (e) {
      top = null;
      deps.log.debug("listenlater: list failed:", /** @type {Error} */ (e).message);
      res.status(502).json({ error: "LMS didn't answer" });
    }
  });

  app.post("/api/listenlater/add", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const lms = deps.lms();
    if (!lms) return deps.notConnected(res);
    const b = req.body || {};
    const list = b.list === "wishlist" ? "wishlist" : "later";
    const offset = Number(b.offset);
    if (!Number.isInteger(offset)) return res.status(400).json({ error: "offset required" });
    const rec = deps.record(offset);
    if (!rec) return res.status(404).json({ error: "That album isn't in the library any more" });
    const words = addWords(rec, list);
    if (!words) return res.status(409).json({ error: "Listen Later can't save this album" });
    if (!(await installed())) return res.status(503).json({ error: "The Listen Later plugin isn't installed in LMS", unavailable: true });
    try {
      const r = await lms.request("", words);
      // count:1 saved (or already there); count:0 the plugin refused a source it can't replay
      if (r && Number(r.count) === 0) return res.status(409).json({ error: "Listen Later couldn't save this album" });
      deps.log.info(`listenlater: “${rec.title}” to ${LISTS[list]}`);
      top = null;   // Home's rows read the lists afresh
      res.json({ ok: true, list, said: "Added to " + LISTS[list] });
    } catch (e) {
      known = null;   // a closed socket: the verb may have gone with the plugin
      deps.log.warn("listenlater: add failed:", /** @type {Error} */ (e).message);
      res.status(502).json({ error: "LMS didn't take it" });
    }
  });
  // An album an app's row names, not by offset (owner, 2 Dec: a search's album, a plugin's album page): albumWords.
  app.post("/api/listenlater/add-album", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const lms = deps.lms();
    if (!lms) return deps.notConnected(res);
    const b = req.body || {};
    const list = b.list === "wishlist" ? "wishlist" : "later";
    const artist = String(b.artist || "").trim(), album = String(b.album || "").trim();
    if (!artist || !album) return res.status(400).json({ error: "artist and album required" });
    const words = albumWords(b, list, deps.findRecordByName ? deps.findRecordByName(bareTitle(album), artist) : null);
    if (!words) return res.status(409).json({ error: "Listen Later can't save this album" });
    if (!(await installed())) return res.status(503).json({ error: "The Listen Later plugin isn't installed in LMS", unavailable: true });
    try {
      const r = await lms.request("", words);
      if (r && Number(r.count) === 0) return res.status(409).json({ error: "Listen Later couldn't save this album" });
      deps.log.info(`listenlater: “${album}” to ${LISTS[list]}`);
      top = null;   // Home's rows read the lists afresh
      res.json({ ok: true, list, said: "Added to " + LISTS[list] });
    } catch (e) {
      known = null;
      deps.log.warn("listenlater: add failed:", /** @type {Error} */ (e).message);
      res.status(502).json({ error: "LMS didn't take it" });
    }
  });
  return { installed };   // Smart Picks' Listen Later (lib/smartsources.js)
}

/**
 * A saved album row's names: Listen Later labels a release "Artist – Album (Year)" (Browse.pm _albumRow: an en dash,
 * the year appended unless the title already ends with it). Both readings of the title are offered, the year taken off
 * and left on, since a title of its own can end in a year.
 * @param {any} text the row's label
 * @returns {{ artist: string, titles: string[] }|null}
 */
function rowNames(text) {
  const first = String(text || "").split("\n")[0];
  const at = first.indexOf(" \u2013 ");
  if (at <= 0) return null;
  const artist = first.slice(0, at).trim(), whole = first.slice(at + 3).trim();
  const bare = whole.replace(/\s*\(\d{4}\)\s*$/, "");
  return { artist, titles: bare && bare !== whole ? [bare, whole] : [whole] };
}

/**
 * The library album a Listen Later row saves, so a tap opens the app's own album page (owner: "it needs MPP treatment
 * to open to the actual Mallard album view") rather than the plugin's bare track list. A streaming release by its
 * extid (qobuz:album:<id>, as the online library imports it), a library album by its names through the index's own
 * findRecordByName, which refuses a coin toss. Rows of any other plugin are left as they are.
 * @param {{ records: () => any[], findRecordByName: (title: string, artist: string) => any }} deps
 * @returns {(tag: string, item: any) => any} the album's index record, or null
 */
function albumFinder(deps) {
  return (tag, item) => {
    if (tag !== "listenlater" || !item || item.type !== "playlist") return null;
    const ext = item.extid ? String(item.extid) : "";
    if (/:album:./.test(ext)) { const r = deps.records().find((x) => x.extid === ext); if (r) return r; }
    const n = rowNames(item.text || item.name);
    if (!n) return null;
    for (const t of n.titles) { const r = deps.findRecordByName(t, n.artist); if (r) return r; }
    return null;
  };
}

/**
 * Home's tiles for one list, in the plugin's order (owner, 2 Dec: the plugin's artwork for what the library hasn't).
 * [rows] the section's saved rows; [tiles] beside each, the library's tile for it (has an `offset`) or null; [folder] the
 * engine's rows of the list's folder (lib/apps.js: title, subtitle, image_key/image_path, go, album when the library's).
 * A library album shows once; another saved album is its folder row — the same two lines — as
 * { title, subtitle, image_key, app: { title, go } }; a row with neither is counted in `others`.
 * @param {any[]} rows @param {any[]} tiles @param {any[]} folder @returns {{ albums: any[], others: number }}
 */
function homeTiles(rows, tiles, folder) {
  const albums = [], seen = new Set(), used = new Set();
  let others = 0;
  rows.forEach((it, i) => {
    const t = tiles[i];
    if (t) { if (!seen.has(t.offset)) { seen.add(t.offset); albums.push(t); } return; }
    if (!it || it.type !== "playlist") { others++; return; }
    const a = asAlbum(it);
    const title = String(a.mpp_title || String(it.text || it.name || "").split("\n")[0]), sub = String(a.mpp_subtitle || "");
    const j = folder.findIndex((r, k) => !used.has(k) && r && !r.album && r.go && String(r.title || "") === title && String(r.subtitle || "") === sub);
    if (j < 0) { others++; return; }
    used.add(j);
    const r = folder[j];
    const cover = /^\/music\/([0-9a-f]+)\/cover/i.exec(String(r.image_path || ""));   // a Lyrion cover id the image route serves
    albums.push({ title, subtitle: sub, image_key: r.image_key || (cover ? cover[1] : null), app: { title, go: r.go } });
  });
  return { albums, others };
}

/** A section's header in Listen Later's top menu: "Listen Later (2)", a row with nothing to do (Browse.pm _header). */
const isHeader = (/** @type {any} */ it) => !!it && (it.type === "text" || /^header/.test(String(it.type || ""))) && !(it.actions && (it.actions.go || it.actions.play))
  && /\(\d+\)\s*$/.test(String(it.text || it.name || "").split("\n")[0]);

/**
 * The plugin's top menu cut at its headers: [what comes before the first (its Settings row), then each section's header
 * and rows]. The sections come in the plugin's own order (Listen Later, Wish List, Played; Browse.pm topLevel), so they
 * are known by place, never by their (translated) names.
 * @param {any[]} items @returns {{ before: any[], sections: { head: any, rows: any[] }[] }}
 */
function sectionsOf(items) {
  const before = [], sections = [];
  for (const it of items || []) {
    if (isHeader(it)) sections.push({ head: it, rows: [] });
    else if (sections.length) sections[sections.length - 1].rows.push(it);
    else before.push(it);
  }
  return { before, sections };
}

/** How many a whole list may hold, read in one go (the plugin's lists are short; a folder is never paged). */
const WHOLE = 500;

/**
 * The plugin's own page for [list] — its folder in Apps (the album grid) — for Home's row title (owner, bug-list item 43:
 * "Listen Later and Wish List carousels open their grids, as from Apps"): { title, go } (the engine's token), or null.
 * @param {any} engine lib/apps.js, or null @param {string} pid @param {string} list
 */
async function folderPage(engine, pid, list) {
  if (!engine) return null;
  const app = ((await engine.list(pid, false)).apps || []).find((/** @type {any} */ a) => a.tag === "listenlater");
  if (!app) return null;
  const row = ((await engine.browse(app.go, pid, 0, 100)).rows || []).find((/** @type {any} */ r) => r.symbol === list && r.go);
  return row ? { title: String(row.title || "").replace(/\s*\(\d+\)\s*$/, ""), go: row.go } : null;
}

/**
 * The MPP's folders for Listen Later (owner: "shouldn't Listen Later (2) be a folder with the albums within it?"): its
 * top menu lists each section's header with that section's albums under it; here each header becomes a folder, and a
 * folder is the top menu read again with only its own section kept, so a Move or Remove inside it (nextWindow
 * "parent") comes back to it up to date. The folder's place rides on its action as `mpp_section`, never sent to LMS.
 * @param {string} tag @param {any} act an action the engine is about to browse
 * @returns {{ send: any, start: number, count: number, after: (r: any) => any }|null} null: not Listen Later's top menu
 */
function folders(tag, act) {
  if (tag !== "listenlater" || !act || act.cmd[act.cmd.length - 1] !== "items" || act.menu) return null;
  const params = act.params || {};
  if ("mpp_section" in params) {
    const n = Number(params.mpp_section);
    const rest = { ...params }; delete rest.mpp_section;
    return { send: { ...act, params: rest }, start: 0, count: WHOLE, after: (r) => {
      const sec = sectionOf(r, n);
      const name = sec ? String(sec.head.text || sec.head.name || "").split("\n")[0].replace(/\s*\(\d+\)\s*$/, "") : "";
      const rows = (sec ? sec.rows : []).map(asAlbum);
      // drawn as the apps' album grids are (the owner: "show them as album grids like other album grid screens")
      return { ...r, item_loop: rows, count: rows.length, offset: 0, mpp_layout: "albums", window: { ...((r && r.window) || {}), text: name } };
    } };
  }
  if ("item_id" in params) return null;   // inside an album: as the plugin draws it
  return { send: act, start: 0, count: WHOLE, after: (r) => {
    const { before, sections } = sectionsOf((r && r.item_loop) || []);
    if (!sections.length) return r;
    // each folder, and the Settings row, wears the app's own icon in its colours, not the plugin's black-and-white
    // pictures (the owner: "change these icons to a more Mallard colour style"); known by place, as the sections are
    const own = before.map((it) => (OWN_ICON.test(String(it.image || it.icon || "")) ? { ...it, mpp_icon: "settings" } : it));
    const loop = own.concat(sections.map((s, i) => ({ text: s.head.text || s.head.name, mpp_icon: FOLDER_ICONS[i] || "later",
      type: "link", actions: { go: { cmd: act.cmd, params: { ...params, mpp_section: i } } } })));
    return { ...r, item_loop: loop, count: loop.length, offset: 0 };
  } };
}
/** The folders' icons by place (Listen Later, Wish List, Played) and the plugin's own pictures, which the apps leave out. */
const FOLDER_ICONS = ["later", "wishlist", "played"];
const OWN_ICON = /plugins\/ListenLater\/html\/images\//i;

/**
 * A saved album as an album tile: its title and artist as two lines (out of "Artist – Album (Year)"), and the plugin's
 * own section icon, which it gives an album it has no cover for, left out so the tile is the app's blank one — and, for a
 * Qobuz or TIDAL album with no picture at all, where its cover is to be found (`mpp_cover`, item 124).
 * @param {any} it a row of a folder @returns {any}
 */
function asAlbum(it) {
  if (!it || it.type !== "playlist") return it;
  const n = rowNames(it.text || it.name);
  const out = { ...it };
  if (n) { out.mpp_title = n.titles[0]; out.mpp_subtitle = n.artist; }
  if (OWN_ICON.test(String(it.image || it.icon || ""))) { delete out.image; delete out.icon; delete out["icon-id"]; }
  // no picture (saved before item 110 sent one): its cover is looked for by its album id (item 124, lib/listenlatercovers.js)
  const ext = /^(qobuz|tidal|wimp):album:([\w.-]+)$/.exec(String(it.extid || ""));
  if (ext && !out.image && !out.icon && !out["icon-id"]) out.mpp_cover = { service: ext[1] === "wimp" ? "tidal" : ext[1], id: ext[2] };
  return out;
}
/** @param {any} r @param {number} n */
function sectionOf(r, n) { return sectionsOf((r && r.item_loop) || []).sections[n] || null; }

module.exports = { mountListenLater, addWords, serviceWords, artworkOf, LISTS, albumFinder, rowNames, folders, sectionsOf, asAlbum, folderPage, homeTiles, albumWords };
