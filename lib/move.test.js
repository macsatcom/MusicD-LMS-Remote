"use strict";
// THE MOVE to Lyrion (bug-list item 70, Step 80): lib/move.js against a stand-in Lyrion (the plugin's own routes, as
// they answer), lib/retired.js's answers, and lib/move-routes.js (asked for: written down and restarted; refused without
// the plugin; a :dev build never moves by itself).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { move, atLeast, lyrionOf, identityFiles, MIN_PLUGIN } = require("./move");

/** A stand-in Lyrion: [version] of the plugin (null: none), every request remembered. */
function fakeLyrion(version) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      seen.push({ method: req.method, url: req.url, auth: req.headers.authorization || null, body });
      const json = (code, o) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      if (req.url === "/jsonrpc.js") return version ? json(200, { result: { version } }) : (req.socket.destroy());   // Lyrion closes on an unknown verb
      if (req.url === "/mallard/api/backups/upload") return json(200, { ok: true, backup: { id: "mallard-backup-x-uploaded" } });
      if (req.url === "/mallard/api/backups/mallard-backup-x-uploaded/restore") return json(200, { ok: true, written: 3, restarting: false });
      if (req.url === "/mallard/api/tailscale/identity") return json(200, { enabled: true });
      json(404, { error: "No such route" });
    });
  });
  return new Promise((resolve) => srv.listen(0, "127.0.0.1", () => resolve({ srv, seen, port: srv.address().port })));
}

function dataDir(port, extra = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "mallard-move-"));
  fs.writeFileSync(path.join(d, "lms-settings.json"), JSON.stringify({ host: "127.0.0.1", port, username: "ann", password: "pw", ...extra }));
  fs.writeFileSync(path.join(d, "favourites.json"), JSON.stringify([{ key: "k", title: "Homogenic" }]));
  fs.mkdirSync(path.join(d, "tailscale", "logs"), { recursive: true });
  fs.writeFileSync(path.join(d, "tailscale", "tailscaled.state"), "node-key");
  fs.writeFileSync(path.join(d, "tailscale", "logs", "big.log"), "x".repeat(1000));
  fs.writeFileSync(path.join(d, "tailscale", "tailscaled.log.1"), "old log");
  return d;
}

test("versions, the Lyrion it knows, the node's files (its logs left behind)", () => {
  assert.ok(atLeast("1.4.59", MIN_PLUGIN) && atLeast("1.5.0", MIN_PLUGIN) && atLeast("1.4.100", "1.4.59") && !atLeast("1.4.58", MIN_PLUGIN) && !atLeast("", MIN_PLUGIN));
  const d = dataDir(9000);
  const saved = process.env.LMS_HOST;
  delete process.env.LMS_HOST;
  assert.deepEqual(lyrionOf(d), { host: "127.0.0.1", port: 9000, username: "ann", password: "pw" });
  process.env.LMS_HOST = "lyrion.lan";
  assert.equal(lyrionOf(d).host, "lyrion.lan", "the environment first, as index.js");
  if (saved === undefined) delete process.env.LMS_HOST; else process.env.LMS_HOST = saved;
  assert.deepEqual(Object.keys(identityFiles(path.join(d, "tailscale"))), ["tailscaled.state"]);
  assert.equal(Buffer.from(identityFiles(path.join(d, "tailscale"))["tailscaled.state"], "base64").toString(), "node-key");
  assert.equal(lyrionOf(fs.mkdtempSync(path.join(os.tmpdir(), "mallard-none-"))), null);
});

test("the move: the backup taken and restored by the plugin, the node handed over, moved.json written", async () => {
  delete process.env.LMS_HOST;
  const l = await fakeLyrion("1.4.59");
  const d = dataDir(l.port);
  let waited = 0;
  let r;
  try { r = await move({ dataDir: d, version: "1.0.90", wait: async (ms) => { waited = ms; }, hostname: "musicd-lms" }); }
  finally { l.srv.close(); l.srv.closeAllConnections(); }
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(waited >= 60000, "the store's mirror window waited out");
  const urls = l.seen.map((s) => s.url);
  assert.deepEqual(urls, ["/jsonrpc.js", "/mallard/api/backups/upload", "/mallard/api/backups/mallard-backup-x-uploaded/restore", "/mallard/api/tailscale/identity"]);
  assert.ok(l.seen.every((s) => s.auth === "Basic " + Buffer.from("ann:pw").toString("base64")), "Lyrion's sign-in on every request");
  const backup = JSON.parse(l.seen[1].body);
  assert.ok(backup.files && backup.files["favourites.json"], "the backup carries the server's state");
  const id = JSON.parse(l.seen[3].body);
  assert.deepEqual(Object.keys(id.files), ["tailscaled.state"]);
  assert.equal(id.hostname, "musicd-lms");
  const moved = JSON.parse(fs.readFileSync(path.join(d, "moved.json"), "utf8"));
  assert.equal(moved.to, `http://127.0.0.1:${l.port}`);
  assert.equal(moved.tailscale, "moved");
  assert.equal(JSON.parse(fs.readFileSync(path.join(d, "move-status.json"), "utf8")).ok, true);
});

test("without the plugin (or too old a one) nothing is touched: no backup, no moved.json, the reason written", async () => {
  for (const v of [null, "1.4.58"]) {
    const l = await fakeLyrion(v);
    const d = dataDir(l.port);
    let r;
    try { r = await move({ dataDir: d, version: "1.0.90", wait: async () => { throw new Error("waited"); } }); }
    catch (e) { r = { ok: "threw", error: e.message }; }
    finally { l.srv.close(); l.srv.closeAllConnections(); }
    assert.equal(r.ok, false);
    assert.equal(r.step, "needs_plugin");
    assert.ok(!fs.existsSync(path.join(d, "moved.json")) && !fs.existsSync(path.join(d, "backups")));
    assert.equal(l.seen.length, 1, "only the version asked");
  }
});

test("retired: it says where Mallard went, and how to remove it; nothing else answers", async () => {
  const { serveRetired, removal } = require("./retired");
  const srv = serveRetired({ port: 0, moved: { to: "http://192.168.1.10:9000", at: "x", tailscale: "moved" }, version: "1.0.90", app: "musicd-lms-remote" });
  await new Promise((r) => srv.once("listening", r));
  const port = srv.address().port;
  const get = (p) => new Promise((resolve) => http.get({ host: "127.0.0.1", port, path: p }, (res) => { let b = ""; res.on("data", (c) => (b += c)); res.on("end", () => resolve({ status: res.statusCode, body: b, type: res.headers["content-type"], cache: res.headers["cache-control"] })); }));
  const st = await get("/api/status");
  assert.deepEqual(JSON.parse(st.body), { app: "musicd-lms-remote", version: "1.0.90", retired: true, moved_to: "http://192.168.1.10:9000", ready: false });
  const mv = JSON.parse((await get("/api/moved")).body);
  assert.equal(mv.moved_to, "http://192.168.1.10:9000");
  assert.equal(mv.remove.command, `docker rm -f ${removal().container}`);
  const z = await get("/api/zones");
  assert.equal(z.status, 410);
  assert.equal(z.cache, "no-store", "never cached: a cached 410 would send a browser away from a server that came back");
  assert.equal(st.cache, "no-store");
  assert.equal(JSON.parse(z.body).moved_to, "http://192.168.1.10:9000");
  const page = await get("/");
  assert.match(page.type, /text\/html/);
  assert.match(page.body, /href="http:\/\/192\.168\.1\.10:9000\/mallard\/"/);
  assert.ok(page.body.includes("docker rm -f"));
  // the plugin's repository, still answering at the address Lyrion asks by
  const repo = await new Promise((resolve) => http.get({ host: "127.0.0.1", port, path: "/lms-helper/repo.xml", headers: { Host: "192.168.0.249:3390" } }, (res) => { let b = ""; res.on("data", (c) => (b += c)); res.on("end", () => resolve({ status: res.statusCode, body: b })); }));
  assert.equal(repo.status, 200);
  assert.match(repo.body, /<url>http:\/\/192\.168\.0\.249:3390\/lms-helper\/MallardHelper\.zip<\/url>/);
  const zip = await new Promise((resolve) => http.get({ host: "127.0.0.1", port, path: "/lms-helper/MallardHelper.zip" }, (res) => { const c = []; res.on("data", (x) => c.push(x)); res.on("end", () => resolve(Buffer.concat(c))); }));
  assert.equal(zip.subarray(0, 2).toString(), "PK");
  srv.close();
});

test("the removal names THIS container: its id from Docker's mounts, never the host's name (--network host)", () => {
  const { containerId, volumeOf, removal } = require("./retired");
  const id = "3f2a9c1b7d4e" + "0".repeat(52);
  const mountinfo = [
    "612 590 0:150 / / rw,relatime master:1 - overlay overlay rw",
    "640 612 8:1 /var/lib/docker/volumes/musicd-lms-remote-data/_data /app/data rw,relatime - ext4 /dev/sda1 rw",
    `641 612 8:1 /var/lib/docker/containers/${id}/resolv.conf /etc/resolv.conf rw,relatime - ext4 /dev/sda1 rw`,
    `642 612 8:1 /var/lib/docker/containers/${id}/hostname /etc/hostname rw,relatime - ext4 /dev/sda1 rw`,
  ].join("\n");
  assert.equal(containerId(mountinfo, "0::/\n", "nas-host"), "3f2a9c1b7d4e", "host networking: the hostname is the NAS's own");
  assert.equal(containerId("", `0::/system.slice/docker-${id}.scope\n`, "nas-host"), "3f2a9c1b7d4e", "else the cgroup");
  assert.equal(containerId("", "0::/\n", "abc123def456"), "abc123def456", "else the hostname (Docker's default is the id)");
  const podman = `700 612 0:40 /containers/storage/overlay-containers/${id}/userdata/hostname /etc/hostname rw - tmpfs tmpfs rw`;
  assert.equal(containerId(podman, "", "x"), "3f2a9c1b7d4e");
  assert.equal(volumeOf(mountinfo), "musicd-lms-remote-data");
  assert.equal(volumeOf("640 612 8:1 /srv/mallard /app/data rw - ext4 /dev/sda1 rw"), null, "a folder bind-mounted: not named");
  const r = removal("3f2a9c1b7d4e", "musicd-lms-remote-data");
  assert.equal(r.command, "docker rm -f 3f2a9c1b7d4e");
  assert.ok(r.steps[3].includes("docker volume rm musicd-lms-remote-data"));
  assert.equal(removal("3f2a9c1b7d4e", null).steps.length, 3);
});

test("the routes: refused without the plugin; asked for, written down and restarted; :dev never moves by itself", async () => {
  const express = require("express");
  for (const [version, channel] of [[null, "dev"], ["1.4.59", "dev"], ["1.4.59", "release"]]) {
    const l = await fakeLyrion(version);
    const d = dataDir(l.port);
    const app = express();
    app.use(express.json());
    let exited = null;
    require("./move-routes").mountMove(app, { dataDir: d, channel, log: { info: () => {} }, exit: (c) => { exited = c; }, look: 50 });
    const s = await new Promise((r) => { const x = app.listen(0, "127.0.0.1", () => r(x)); });
    const call = (m) => new Promise((resolve) => { const q = http.request({ host: "127.0.0.1", port: s.address().port, path: "/api/move", method: m, headers: { Host: "192.168.0.249:3390" } }, (res) => { let b = ""; res.on("data", (c) => (b += c)); res.on("end", () => resolve({ status: res.statusCode, json: JSON.parse(b) })); }); q.end(); });
    const g = await call("GET");
    assert.equal(g.json.ready, !!version);
    assert.equal(g.json.auto, channel !== "dev");
    // a release build's repository is the website's (it outlives the container); a :dev build's is its own (newer)
    assert.equal(g.json.repo, channel === "dev" ? "http://192.168.0.249:3390/lms-helper/repo.xml" : require("./lmshelper").PUBLIC.repo);
    if (channel === "dev") {
      await new Promise((r) => setTimeout(r, 200));
      assert.ok(!fs.existsSync(path.join(d, "move-requested")), ":dev: never by itself");
      const p = await call("POST");
      if (!version) { assert.equal(p.status, 409); assert.equal(p.json.needs_plugin, true); assert.ok(!fs.existsSync(path.join(d, "move-requested"))); }
      else { assert.equal(p.status, 200); await new Promise((r) => setTimeout(r, 700)); assert.ok(fs.existsSync(path.join(d, "move-requested"))); assert.equal(exited, 75); }
    } else {
      await new Promise((r) => setTimeout(r, 16000));   // its first look comes 15 s after start
      assert.ok(fs.existsSync(path.join(d, "move-requested")), "a release build moves by itself once Lyrion can take it");
      await new Promise((r) => setTimeout(r, 700));
      assert.equal(exited, 75);
    }
    s.close(); l.srv.close();
  }
});
