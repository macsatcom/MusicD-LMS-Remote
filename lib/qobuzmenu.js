// @ts-check
"use strict";
/*
 * qobuzmenu.js — what the LMS Qobuz plugin's menus SAY, apart from asking them (moved out of lib/lms.js for the plugin's
 * port, bug-list item 70): the Qobuz plugin has no search, favourite or album verb of its own, so everything is read from
 * its XMLBrowser menus and replayed from their actions (Material's way). lms-plugin/MallardHelper/QobuzMenu.pm is the
 * plugin's copy, held to this one by lib/plugin-parity-apps.test.js. Change one, change both.
 */

/** A number, or null. @param {any} v */
function num(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * One row's runnable action ("play" | "add" | "go" | "do"): the row's own, else the answer's base.actions, with the row's
 * params (its [itemsParams] when the action names them) over the action's. { cmd, params }, or null.
 * @param {any} base @param {any} item @param {string} which
 */
function menuAction(base, item, which) {
  const a = (item.actions && item.actions[which]) || (base && base.actions && base.actions[which]);
  if (!a || !Array.isArray(a.cmd)) return null;
  const itemParams = a.itemsParams && item[a.itemsParams] ? item[a.itemsParams] : item.params;
  const params = { ...(a.params || {}), ...(itemParams || {}) };
  delete params.isContextMenu;      // per-row menu hints, never wanted in a replayed play/add/go
  delete params.touchToPlay;
  return { cmd: a.cmd, params };
}

/** A menu row's display label: real LMS/Qobuz menus use `text`. @param {any} it */
const qLabel = (it) => String((it && (it.text || it.name || it.title || it.line1)) || "");

/** An album row's title and artist: "Album\nArtist (Year)", else "Artist - Album" on one line. @param {any} it */
function qobuzTitleArtist(it) {
  if (it.line1 != null || it.line2 != null) return { title: it.line1 || "", artist: it.line2 || "" };
  const line = qLabel(it);
  if (line.includes("\n")) { const p = line.split("\n"); return { title: p[0].trim(), artist: (p[1] || "").trim() }; }
  const p = line.split(/\s+[–-]\s+/);
  return p.length > 1 ? { title: p.slice(1).join(" - "), artist: p[0] } : { title: line, artist: "" };
}

/** A playable album/track row. @param {any} it */
const isAlbumRow = (it) => !!it && (it.type === "playlist" || it.type === "audio" || !!(it.actions && (it.actions.play || it.actions.add)) || it.play_index != null);

/** A plugin CATEGORY label anglicised (never album or track content). @param {any} s */
const britishise = (s) => String(s || "").replace(/Favorite/g, "Favourite").replace(/Color/g, "Colour");

/** An answer that is really a re-auth / error prompt, as words, or null. @param {any} r */
function qobuzNotice(r) {
  const ta = r && r.window && r.window.textarea;
  if (ta && /re-?authenticat|remove and add|expired|password/i.test(ta)) return String(ta);
  const items = (r && r.item_loop) || [];
  if (items.length && items.every((/** @type {any} */ it) => it.type === "search" || it.input))
    return "Qobuz needs re-authentication. In LMS: Settings → Advanced → Qobuz — remove and re-add your account.";
  return null;
}

/** The albums group of a search or favourites listing ("Releases", "Albums", or the albums icon). @param {any} it */
const isAlbumCategory = (it) => !isAlbumRow(it) && (/\b(album|release)/i.test(qLabel(it)) || /albums\.png/i.test(String((it && it.icon) || ""))) && !/artist|song|track|playlist/i.test(qLabel(it));

/** A row's browse item_id (its go action's params, else a top-level id), or null. @param {any} base @param {any} it */
function qobuzItemId(base, it) {
  const go = menuAction(base, it, "go");
  if (go && go.params && go.params.item_id != null) return String(go.params.item_id);
  return it && it.id != null ? String(it.id) : null;
}

const FAV_RE = /favou?rite/i, REMOVE_RE = /remove|delete|unfavou?rite/i;

/** The Search node's item_id on the plugin's root page, or null. @param {any} r */
function searchNodeId(r) {
  const node = ((r && r.item_loop) || []).find((/** @type {any} */ it) => it.type === "search" || /search/i.test(qLabel(it)));
  return node ? qobuzItemId(r.base, node) : null;
}

/**
 * The search node's "New search" input: its go action with the term put in ([term]), or null when the node's answer is
 * already results. @param {any} r @param {string} term
 */
function searchRun(r, term) {
  const base = r && r.base, items = (r && r.item_loop) || [];
  const input = items.find((/** @type {any} */ it) => { const go = menuAction(base, it, "go"); return go && go.params && typeof go.params.search === "string" && /TAGGEDINPUT/i.test(go.params.search); });
  if (!input) return null;
  const go = /** @type {any} */ (menuAction(base, input, "go"));
  const params = { ...go.params, search: term };
  delete params.menu;   // re-added as menu:1
  return { cmd: go.cmd, params };
}

/** The albums category's item_id when an answer is categories (nothing playable here), or null. @param {any} r */
function albumsCategoryId(r) {
  const items = (r && r.item_loop) || [];
  if (!items.length || items.some(isAlbumRow)) return null;
  const cat = items.find(isAlbumCategory);
  return cat ? qobuzItemId(r.base, cat) : null;
}

/** An answer's playable albums: { title, artist, image, play, add, favItemId }. @param {any} r */
function searchAlbums(r) {
  const base = r && r.base;
  return ((r && r.item_loop) || []).filter(isAlbumRow).map((/** @type {any} */ it) => {
    const { title, artist } = qobuzTitleArtist(it);
    return { title, artist, image: it.image || it.icon || it.artwork_url || null, play: menuAction(base, it, "play"), add: menuAction(base, it, "add"), favItemId: qobuzItemId(base, it) };
  }).filter((/** @type {any} */ a) => a.play);
}

/** A browse answer: navigable NODEs and playable ALBUMs. @param {any} r @param {number} start */
function browseShape(r, start) {
  const base = r && r.base, rows = (r && r.item_loop) || [];
  const items = rows.map((/** @type {any} */ it) => {
    if (it.type === "search" || it.input) return null;   // the search-input node (search is separate)
    const isNode = it.addAction === "go" || it.type === "link";
    const play = menuAction(base, it, "play");
    if (!isNode && (it.type === "playlist" || it.type === "audio" || it.type === "track") && play) {
      const { title, artist } = qobuzTitleArtist(it);
      return { kind: "album", title, artist, image: it.image || it.icon || it.artwork_url || null, play, add: menuAction(base, it, "add"), favItemId: qobuzItemId(base, it) };
    }
    const nodeId = qobuzItemId(base, it);
    if (nodeId != null) return { kind: "node", item_id: nodeId, title: britishise(qLabel(it)), icon: it.icon || null };
    return null;
  }).filter(Boolean);
  return { title: britishise((r && r.title) || ""), total: num(r && r.count) || items.length, start, items, notice: qobuzNotice(r) };
}

/** An album's menu: whether it is a favourite (null: not said), and its tracks. @param {any} r */
function albumTracks(r) {
  const base = r && r.base, rows = (r && r.item_loop) || [];
  const favRow = rows.find((/** @type {any} */ it) => FAV_RE.test(qLabel(it)));
  const favorite = favRow ? REMOVE_RE.test(qLabel(favRow)) : null;
  /** @param {any} it */
  const isTrack = (it) => {
    if (it.addAction === "go" || it.type === "link" || it.type === "text") return false;
    if (it.action === "none" || it.style === "itemNoAction") return false;
    if (it.input || it.type === "search") return false;
    if (FAV_RE.test(qLabel(it))) return false;
    return !!menuAction(base, it, "play");
  };
  const tracks = rows.filter(isTrack).map((/** @type {any} */ it) => {
    const label = qLabel(it);
    const [first, second] = label.split("\n");
    return { title: (first || "").trim() || label, artist: (second || "").split(" - ")[0].trim(), duration: num(it.duration) || null, play: menuAction(base, it, "play"), add: menuAction(base, it, "add") };
  }).filter((t) => t.play);
  return { favorite, tracks, notice: qobuzNotice(r) };
}

/** An album menu's favourite row: { isFav, act } (act: what to run to change it), or null when it has none. @param {any} r */
function favouriteRow(r) {
  const base = r && r.base, fav = ((r && r.item_loop) || []).find((/** @type {any} */ it) => FAV_RE.test(qLabel(it)));
  if (!fav) return null;
  return { isFav: REMOVE_RE.test(qLabel(fav)), act: menuAction(base, fav, "go") || menuAction(base, fav, "do") || menuAction(base, fav, "play") };
}

/** The root's "My Favorites" node's item_id (not its playlists, tracks or artists), or null. @param {any} root */
function favouritesNodeId(root) {
  const node = ((root && root.item_loop) || []).find((/** @type {any} */ it) => FAV_RE.test(qLabel(it)) && !/playlist|track|artist/i.test(qLabel(it)));
  return node ? qobuzItemId(root.base, node) : null;
}

/** The favourite albums of an answer: { title, artist, itemId } (no Qobuz id: a menu path and its label). @param {any} base @param {any[]} items */
function favouriteAlbums(base, items) {
  return items.filter(isAlbumRow).map((it) => { const { title, artist } = qobuzTitleArtist(it); return { title, artist, itemId: qobuzItemId(base, it) }; }).filter((a) => a.title && a.itemId);
}

/**
 * A favourite's key: its title (the plugin's marks off), its artist, lower case, a trailing year off, accents off (item 139:
 * a Smart Pick's "Emilíana Torrini" is Qobuz's "Emiliana Torrini"), words only (favourite rows carry no id).
 * QobuzMenu.pm favKey is the same. @param {any} title @param {any} artist
 */
function favKey(title, artist) {
  const norm = (/** @type {any} */ s) => String(s || "").toLowerCase().replace(/\s*\(\d{4}\)\s*$/, "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
  return norm(require("./qobuzlibrary").bareTitle(title)) + "|" + norm(artist);
}

/** An action's params as LMS's tagged words. @param {any} params */
const paramArgs = (params) => Object.entries(params || {}).map(([k, v]) => k + ":" + v);

module.exports = { num, menuAction, qLabel, qobuzTitleArtist, isAlbumRow, britishise, qobuzNotice, isAlbumCategory, qobuzItemId, FAV_RE, REMOVE_RE,
  searchNodeId, searchRun, albumsCategoryId, searchAlbums, browseShape, albumTracks, favouriteRow, favouritesNodeId, favouriteAlbums, paramArgs, favKey };
