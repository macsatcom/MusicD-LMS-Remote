// @ts-check
"use strict";
/*
 * move-routes.js — THE MOVE to Lyrion, as the apps see it (bug-list item 70, Step 80; owner, 1 Dec: "when they tap the
 * server update button it … will move over their Tailscale and existing data"). The move itself runs with the app
 * stopped (lib/move.js, by launcher.js): asking for it writes data/move-requested and restarts (exit 75).
 *   GET  /api/move   { plugin, min, ready, repo, auto, last }: whether Lyrion runs Mallard's plugin, new enough (else the
 *                    apps show the instructions: add `repo` to Lyrion's plugin repositories, install Mallard), and how
 *                    the last attempt ended. `repo` is the WEBSITE'S on a release build — this server's own goes with
 *                    the container, and Lyrion would never hear of an update again — and this server's own on a :dev
 *                    build, whose plugin is newer than the website's (it follows main); null when it can't be named
 *   POST /api/move   the move now (409 { needs_plugin } when Lyrion can't take it yet)
 * A release build moves BY ITSELF once Lyrion can take it (looked at every 5 minutes): the update IS the move. A :dev
 * build moves only when asked — the owner's test server never moves under him.
 */
const fs = require("fs");
const path = require("path");
const { pluginVersion, lyrionOf, atLeast, MIN_PLUGIN } = require("./move");

const LOOK_MS = 5 * 60 * 1000;
const RETRY_MS = 60 * 60 * 1000;   // a move that failed (not for want of the plugin) is tried again an hour later

/**
 * @param {any} app @param {{ dataDir: string, channel: string, log: any, exit?: (code: number) => void, look?: number }} deps
 */
function mountMove(app, deps) {
  const exit = deps.exit || ((c) => process.exit(c));
  const last = () => { try { return JSON.parse(fs.readFileSync(path.join(deps.dataDir, "move-status.json"), "utf8")); } catch (e) { return null; } };
  /** @param {any} [req] */
  const repo = (req) => {
    const H = require("./lmshelper");
    if (deps.channel !== "dev") return H.PUBLIC.repo;
    const host = req ? String(req.headers.host || "") : "";
    return /^[\w.\-:[\]]+$/.test(host) && !H.unreachable(host) ? `http://${host}/lms-helper/repo.xml` : null;
  };

  /** @param {any} [req] */
  async function state(req) {
    const l = lyrionOf(deps.dataDir);
    const v = l ? await pluginVersion(l) : null;
    return { plugin: v, min: MIN_PLUGIN, ready: !!v && atLeast(v, MIN_PLUGIN), repo: repo(req), auto: deps.channel !== "dev", last: last() };
  }

  /** The move asked for: written down, then the app restarts so launcher.js runs it with nothing else going. */
  function request(/** @type {string} */ why) {
    fs.writeFileSync(path.join(deps.dataDir, "move-requested"), JSON.stringify({ at: new Date().toISOString(), why }));
    deps.log.info(`moving to Lyrion (${why}): restarting to do it with nothing else running`);
    setTimeout(() => exit(75), 500);
  }

  app.get("/api/move", async (/** @type {any} */ req, /** @type {any} */ res) => res.json(await state(req)));
  app.post("/api/move", async (/** @type {any} */ req, /** @type {any} */ res) => {
    const s = await state(req);
    if (!s.ready) return res.status(409).json({ ...s, needs_plugin: true, error: s.plugin ? `Lyrion runs Mallard ${s.plugin}: ${MIN_PLUGIN} or newer is needed` : "Add Mallard to Lyrion first" });
    res.json({ ...s, moving: true });
    request("asked");
  });

  // a release build: the update is the move — once Lyrion can take it
  if (deps.channel !== "dev") {
    const tick = async () => {
      const l = last();
      if (l && !l.ok && l.step !== "needs_plugin" && Date.now() - Date.parse(l.at) < RETRY_MS) return;
      const s = await state().catch(() => null);
      if (s && s.ready) request("the update");
    };
    const t = setInterval(() => { tick().catch(() => {}); }, deps.look || LOOK_MS);
    if (t.unref) t.unref();
    setTimeout(() => { tick().catch(() => {}); }, 15000).unref();
  }
}

module.exports = { mountMove };
