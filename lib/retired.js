// @ts-check
"use strict";
/*
 * retired.js — the server after THE MOVE (bug-list item 70, Step 80; owner, 1 Dec: "Retire, then show removal steps").
 * The container has no Docker access, so it can't remove itself; launcher.js runs this instead of the app once
 * data/moved.json is written. It does no work at all — no Lyrion polling, no Tailscale, no players — and answers only to
 * say where Mallard went:
 *   GET /api/status   { app, version, retired: true, moved_to }   (how Mallard learns to follow: it swaps its address)
 *   GET /api/moved    { moved_to, at, tailscale, remove: { container, command, steps } }   the removal, for both apps
 *   any other /api/…  410 { retired: true, moved_to }
 *   /lms-helper/…     the plugin's repository, as before the move: Lyrion's list may name this server's (a :dev tester's
 *                     does), and a newer image pulled here still brings its plugin update while the container is kept
 *   a page            the web app's people sent on to Mallard in Lyrion (moved_to + "/mallard/"), the removal steps shown
 */
const http = require("http");
const os = require("os");

const fs = require("fs");

/** @param {string} p */
const readOr = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (e) { return ""; } };

/**
 * This container's id (12 characters, as `docker ps` shows it), from the files Docker (or Podman) mounts into every
 * container — /etc/hostname comes from /var/lib/docker/containers/<id>/. NOT the hostname: with `--network host` the
 * container has the HOST's name, and `docker rm -f <that>` removes nothing. Else the cgroup's name, else the hostname.
 * @param {string} [mountinfo] @param {string} [cgroup] @param {string} [host]
 */
function containerId(mountinfo = readOr("/proc/self/mountinfo"), cgroup = readOr("/proc/self/cgroup"), host = os.hostname()) {
  const m = /\/([0-9a-f]{64})\/(?:userdata\/)?(?:hostname|hosts|resolv\.conf)\b/.exec(mountinfo)
    || /(?:docker|libpod)[-/]([0-9a-f]{64})/.exec(cgroup);
  return m ? m[1].slice(0, 12) : host;
}

/** The named Docker volume mounted at [dir] (the data folder), or null (a folder bind-mounted, or none). @param {string} [mountinfo] @param {string} [dir] */
function volumeOf(mountinfo = readOr("/proc/self/mountinfo"), dir = "/app/data") {
  for (const line of mountinfo.split("\n")) {
    const f = line.split(" ");
    if (f[4] !== dir) continue;
    const v = /\/volumes\/([^/]+)\/_data$/.exec(f[3] || "");
    return v ? v[1] : null;
  }
  return null;
}

/** The removal of this container, as the apps show it. @param {string} [id] @param {string|null} [volume] */
function removal(id = containerId(), volume = volumeOf()) {
  return {
    container: id,
    command: `docker rm -f ${id}`,
    steps: [
      "Mallard now runs inside Lyrion: this container isn't needed any more.",
      `Remove it with: docker rm -f ${id}`,
      "Or delete it in Portainer, Unraid or Synology's Container Manager, and remove it from your docker-compose file.",
      ...(volume ? [`Its data stays in the volume ${volume} (a copy of what moved). Once you're happy, it can go too: docker volume rm ${volume}`] : []),
    ],
  };
}

/** @param {string} s */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

/** The page a browser gets: on to Mallard in Lyrion, the removal steps beside it. @param {any} moved */
function page(moved) {
  const to = String(moved.to || "") + "/mallard/";
  const r = removal();
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mallard has moved</title><meta http-equiv="refresh" content="20;url=${esc(to)}">
<style>body{font:16px/1.5 system-ui,sans-serif;background:#141210;color:#eee;margin:0;padding:32px 20px;max-width:560px}
a.go{display:inline-block;background:#c9a45c;color:#141210;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600}
code{background:#2a2621;padding:2px 6px;border-radius:6px;word-break:break-all}</style></head><body>
<h1>Mallard has moved into Lyrion</h1><p>Everything came with it: your settings, favourites, playlists and covers.</p>
<p><a class="go" href="${esc(to)}">Open Mallard</a></p>
<h2>This old server can go</h2><p>${r.steps.slice(1).map((s) => esc(s).replace(esc(r.command), `<code>${esc(r.command)}</code>`)).join("</p><p>")}</p>
</body></html>`;
}

/** @type {{ zip: Buffer, sha1: string, version: string }|null} */ let packed = null;
/** The plugin's repository file and zip, at the address Lyrion asked by. @param {http.IncomingMessage} req @param {http.ServerResponse} res @param {string} p */
function repository(req, res, p) {
  const H = require("./lmshelper");
  packed = packed || H.pack();
  const host = String(req.headers.host || "");
  if (p === "/lms-helper/repo.xml" && /^[\w.\-:[\]]+$/.test(host)) {
    res.writeHead(200, { "Content-Type": "application/xml", "Cache-Control": "no-store" });
    return res.end(H.repoXml("http://" + host, packed));
  }
  if (p === `/lms-helper/${H.NAME}.zip`) { res.writeHead(200, { "Content-Type": "application/zip" }); return res.end(packed.zip); }
  res.writeHead(404, { "Cache-Control": "no-store" });
  res.end();
}

/**
 * The retired server on [port]. @param {{ port: number, moved: any, version: string, app: string, log?: (...a: any[]) => void }} o
 * @returns {http.Server}
 */
function serveRetired(o) {
  const send = (/** @type {http.ServerResponse} */ res, /** @type {number} */ code, /** @type {any} */ body) => {
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
  };
  const srv = http.createServer((req, res) => {
    const p = String(req.url || "/").split("?")[0];
    const to = o.moved.to;
    if (p === "/api/status") return send(res, 200, { app: o.app, version: o.version, retired: true, moved_to: to, ready: false });
    if (p === "/api/moved") return send(res, 200, { moved_to: to, at: o.moved.at, tailscale: o.moved.tailscale || null, remove: removal() });
    if (p.startsWith("/lms-helper/")) return repository(req, res, p);
    if (p.startsWith("/api/")) return send(res, 410, { retired: true, moved_to: to, error: "Mallard has moved into Lyrion" });
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(page(o.moved));
  });
  srv.listen(o.port, () => { if (o.log) o.log(`retired: Mallard has moved into Lyrion at ${o.moved.to}; this server only says so (port ${o.port})`); });
  return srv;
}

module.exports = { serveRetired, removal, page, containerId, volumeOf };
