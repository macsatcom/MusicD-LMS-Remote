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
 *   a page            the web app's people sent on to Mallard in Lyrion (moved_to + "/mallard/"), the removal steps shown
 */
const http = require("http");
const os = require("os");

/** The removal of this container, as the apps show it. The container's id is its hostname (Docker's default). */
function removal() {
  const id = os.hostname();
  return {
    container: id,
    command: `docker rm -f ${id}`,
    steps: [
      "Mallard now runs inside Lyrion: this container isn't needed any more.",
      `Remove it with: docker rm -f ${id}`,
      "Or delete it in Portainer, Unraid or Synology's Container Manager, and remove it from your docker-compose file.",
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
    if (p.startsWith("/api/")) return send(res, 410, { retired: true, moved_to: to, error: "Mallard has moved into Lyrion" });
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(page(o.moved));
  });
  srv.listen(o.port, () => { if (o.log) o.log(`retired: Mallard has moved into Lyrion at ${o.moved.to}; this server only says so (port ${o.port})`); });
  return srv;
}

module.exports = { serveRetired, removal, page };
