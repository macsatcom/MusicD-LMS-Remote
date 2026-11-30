// @ts-check
"use strict";
/*
 * lmspush.js — what Lyrion pushes (lib/lmscometd.js) turned into what the server's 2.5 s poll does, at once (owner,
 * bug-list item 59: "instant events for track changes, scans and plugins … less polling"):
 *   - a player's status, pushed when it changes and every 30 s (`subscribe:30`, so a play is still counted on time), read
 *     as the poll reads it (lib/lms.js statusState) — the poll then leaves that player alone while its pushes come;
 *   - the server's status, a scan done, the library changed, a player come or gone: the poll's check run now;
 *   - a plugin installed, removed or switched (`prefset plugin.state …`): its services and apps asked again now.
 * The poll stays the authority: it alone decides "connected" and it takes a player back the moment its pushes stop
 * ([fresh]: pushed within 35 s, while the session is up).
 */
const { makeCometd } = require("./lmscometd");
const { statusState } = require("./lms")._internal;

const FRESH_MS = 35 * 1000;
/** The words lib/lms.js playerStatus asks with: a pushed status reads the same. */
const STATUS = ["status", "-", 1, "tags:aldjyKcorTIYXu", "subscribe:30"];

/**
 * @param {{ target: () => any, log: any, onPlayer: (id: string, st: any) => void, onChange: (why: string) => void,
 *   onPlugins: () => void, now?: () => number, make?: typeof makeCometd }} deps
 */
function makeLmsPush(deps) {
  const now = deps.now || Date.now;
  /** @type {Map<string, number>} */ const at = new Map();
  const c = (deps.make || makeCometd)({
    target: deps.target, log: deps.log, statusWords: STATUS,
    onPlayer: (id, data) => {
      if (!data || typeof data !== "object") return;
      at.set(id, now());
      deps.onPlayer(id, statusState(data));
    },
    onServer: () => deps.onChange("server"),
    onEvent: (words) => {
      const w = words.map((x) => String(x));
      const i = w.findIndex((x) => x === "rescan" || x === "library" || x === "prefset" || x === "client");
      if (i < 0) return;
      if (w[i] === "prefset") { if (w[i + 1] === "plugin.state") deps.onPlugins(); return; }   // a plugin's state, not every setting
      if (w[i] === "rescan" && w[i + 1] !== "done") return;
      if (w[i] === "client" && !/^(new|disconnect|forget|reconnect)$/.test(w[i + 1] || "")) return;
      deps.onChange(w[i] === "client" ? "players" : "library");
    },
    onLive: (live) => { if (!live) at.clear(); },
  });
  return {
    start: () => c.start(),
    stop: () => c.stop(),
    /** The players whose status is pushed. @param {string[]} ids */
    players: (ids) => c.players(ids),
    /** Whether player [id]'s status is coming by push now (the poll leaves it alone). @param {string} id */
    fresh: (id) => c.live && at.has(id) && now() - /** @type {number} */ (at.get(id)) < FRESH_MS,
    get live() { return c.live; },
  };
}

module.exports = { makeLmsPush, FRESH_MS, STATUS };
