"use strict";
// Mallard's helper plugin served by this server (lib/lmshelper.js, bug-list item 59): the zip LMS installs (the same
// bytes every time, so its sha1 holds), the repository file, the address LMS is told to fetch from, and the favourites
// read through the plugin — never "none" when it couldn't say.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const net = require("net");
const path = require("path");
const zlib = require("zlib");
const { pack, zip, repoXml, unreachable, crc32, makeHelper, mountHelper, older, stampOf } = require("./lmshelper");

/** The files in a zip, read back from its local headers. @param {Buffer} z */
function unzip(z) {
  const out = {};
  for (let at = 0; z.readUInt32LE(at) === 0x04034b50;) {
    const size = z.readUInt32LE(at + 18), plain = z.readUInt32LE(at + 22), n = z.readUInt16LE(at + 26), x = z.readUInt16LE(at + 28);
    const name = z.toString("utf8", at + 30, at + 30 + n), data = zlib.inflateRawSync(z.subarray(at + 30 + n + x, at + 30 + n + x + size));
    assert.equal(data.length, plain); assert.equal(crc32(data), z.readUInt32LE(at + 14), name + "'s crc");
    out[name] = data; at += 30 + n + x + size;
  }
  return out;
}

test("the plugin packed: its folder under MallardHelper/, the same bytes each time, its version as the Perl says", () => {
  const a = pack(), b = pack();
  assert.equal(a.sha1, b.sha1, "deterministic: LMS checks the sha1 the repository file gives");
  const files = unzip(a.zip);
  assert.deepEqual(Object.keys(files).filter((k) => !k.startsWith("MallardHelper/web/")).sort(), [
    "MallardHelper/Album.pm", "MallardHelper/AlbumGenres.pm", "MallardHelper/AlbumRows.pm", "MallardHelper/Albums.pm", "MallardHelper/Api.pm", "MallardHelper/ApiApps.pm", "MallardHelper/ApiArtistInfo.pm", "MallardHelper/ApiBackups.pm", "MallardHelper/ApiBookmarks.pm", "MallardHelper/ApiBrowse.pm", "MallardHelper/ApiCovers.pm", "MallardHelper/ApiDiagnostics.pm", "MallardHelper/ApiDiscography.pm", "MallardHelper/ApiDisplay.pm", "MallardHelper/ApiExtras.pm", "MallardHelper/ApiFavourites.pm", "MallardHelper/ApiImages.pm", "MallardHelper/ApiLabels.pm", "MallardHelper/ApiLbForYou.pm", "MallardHelper/ApiListenLater.pm", "MallardHelper/ApiLive.pm", "MallardHelper/ApiLmsPlugins.pm", "MallardHelper/ApiLyrion.pm", "MallardHelper/ApiPhone.pm", "MallardHelper/ApiPhoneHand.pm", "MallardHelper/ApiPhoneList.pm", "MallardHelper/ApiPitchfork.pm", "MallardHelper/ApiPlayers.pm", "MallardHelper/ApiPlaylists.pm", "MallardHelper/ApiQobuz.pm", "MallardHelper/ApiRadio.pm", "MallardHelper/ApiReviews.pm", "MallardHelper/ApiServices.pm", "MallardHelper/ApiSettings.pm", "MallardHelper/ApiShare.pm", "MallardHelper/ApiShelf.pm", "MallardHelper/ApiSignal.pm", "MallardHelper/ApiSmartPicks.pm", "MallardHelper/ApiStreamingAlbum.pm", "MallardHelper/ApiStreamingLib.pm", "MallardHelper/ApiTags.pm", "MallardHelper/ApiTailscale.pm", "MallardHelper/ApiUpdate.pm", "MallardHelper/ApiWrites.pm", "MallardHelper/ApiZones.pm", "MallardHelper/AppAlbums.pm", "MallardHelper/AppSearch.pm", "MallardHelper/Apps.pm", "MallardHelper/ArtStore.pm", "MallardHelper/ArtistInfo.pm", "MallardHelper/Artists.pm", "MallardHelper/Ask.pm", "MallardHelper/Backup.pm", "MallardHelper/Bin/MSWin32-x64-multi-thread/mallarddsp.exe", "MallardHelper/Bin/MSWin32-x64-multi-thread/opusenc.exe", "MallardHelper/Bin/aarch64-linux/mallarddsp", "MallardHelper/Bin/aarch64-linux/opusenc", "MallardHelper/Bin/arm-linux/mallarddsp", "MallardHelper/Bin/arm-linux/opusenc", "MallardHelper/Bin/armhf-linux/mallarddsp", "MallardHelper/Bin/armhf-linux/opusenc", "MallardHelper/Bin/darwin/mallarddsp", "MallardHelper/Bin/darwin/opusenc", "MallardHelper/Bin/i386-linux/mallarddsp", "MallardHelper/Bin/i386-linux/opusenc", "MallardHelper/Bin/x86_64-linux/mallarddsp", "MallardHelper/Bin/x86_64-linux/opusenc", "MallardHelper/Bookmarks.pm", "MallardHelper/Browse.pm", "MallardHelper/ById.pm", "MallardHelper/Covers.pm", "MallardHelper/DiscSets.pm", "MallardHelper/Discography.pm", "MallardHelper/DisplayVideo.pm", "MallardHelper/Engine.pm", "MallardHelper/Facts.pm", "MallardHelper/Favourites.pm", "MallardHelper/FileTags.pm", "MallardHelper/Fold.pm", "MallardHelper/Gate.pm",
    "MallardHelper/HTML/EN/plugins/ListenLater/html/images/ListenLaterIcon.png", "MallardHelper/HTML/EN/plugins/ListenLater/html/images/ListenLaterIcon.svg", "MallardHelper/HTML/EN/plugins/ListenLater/html/images/ListenLaterIcon_svg.png", "MallardHelper/HTML/EN/plugins/ListenLater/html/images/PlayedIcon.png", "MallardHelper/HTML/EN/plugins/ListenLater/html/images/PlayedIcon.svg", "MallardHelper/HTML/EN/plugins/ListenLater/html/images/PlayedIcon_svg.png", "MallardHelper/HTML/EN/plugins/ListenLater/html/images/SettingsIcon_MTL_icon_settings.png", "MallardHelper/HTML/EN/plugins/ListenLater/html/images/WishListIcon_MTL_icon_shopping_cart.png", "MallardHelper/HTML/EN/plugins/ListenLater/settings.html",
    "MallardHelper/Index.pm", "MallardHelper/IndexDisk.pm", "MallardHelper/IndexHelper.pl", "MallardHelper/IndexJob.pm", "MallardHelper/JS.pm", "MallardHelper/LabelScan.pm", "MallardHelper/LabelSources.pm", "MallardHelper/Labels.pm", "MallardHelper/Later.pm", "MallardHelper/LaterCovers.pm", "MallardHelper/Layers.pm", "MallardHelper/Leftovers.pm", "MallardHelper/Library.pm",
    "MallardHelper/ListenLater/Browse.pm", "MallardHelper/ListenLater/DB.pm", "MallardHelper/ListenLater/HomeExtras.pm", "MallardHelper/ListenLater/LICENSE", "MallardHelper/ListenLater/Played.pm", "MallardHelper/ListenLater/Plugin.pm", "MallardHelper/ListenLater/Settings.pm", "MallardHelper/ListenLater/Sources.pm", "MallardHelper/Listener.pm", "MallardHelper/LivePlaylists.pm", "MallardHelper/LmsPlugins.pm", "MallardHelper/LyrionPlays.pm", "MallardHelper/LyrionViews.pm",
    "MallardHelper/MaiSource.pm", "MallardHelper/MppHooks.pm", "MallardHelper/MppLater.pm", "MallardHelper/MppReviews.pm", "MallardHelper/MusicBrainz.pm", "MallardHelper/Nested.pm", "MallardHelper/Offsets.pm", "MallardHelper/OnlineRescan.pm", "MallardHelper/Opus.pm", "MallardHelper/Perf.pm", "MallardHelper/PhoneFiles.pm", "MallardHelper/PhoneLevel.pm", "MallardHelper/PhoneLists.pm", "MallardHelper/Phones.pm", "MallardHelper/Pitchfork.pm", "MallardHelper/PitchforkList.pm", "MallardHelper/Playlists.pm", "MallardHelper/Plays.pm", "MallardHelper/Plugin.pm", "MallardHelper/QobuzDebug.pm", "MallardHelper/QobuzMenu.pm", "MallardHelper/QobuzWorks.pm", "MallardHelper/QueueMove.pm", "MallardHelper/Radio.pm", "MallardHelper/Relay.pm", "MallardHelper/ReleaseDates.pm", "MallardHelper/Restarts.pm", "MallardHelper/ResumeInPlace.pm", "MallardHelper/Rows.pm", "MallardHelper/Scrub.pm", "MallardHelper/Search.pm", "MallardHelper/Services.pm", "MallardHelper/Settings.pm", "MallardHelper/Share.pm", "MallardHelper/Shelf.pm", "MallardHelper/SignalPath.pm", "MallardHelper/Slimproto.pm", "MallardHelper/SmartAlgo.pm", "MallardHelper/SmartBuild.pm", "MallardHelper/SmartCache.pm", "MallardHelper/SmartDebug.pm", "MallardHelper/SmartFetch.pm", "MallardHelper/SmartListen.pm", "MallardHelper/SmartSeeds.pm", "MallardHelper/SmartSources.pm", "MallardHelper/SmartStore.pm", "MallardHelper/SmartTune.pm", "MallardHelper/Store.pm", "MallardHelper/StreamingLib.pm", "MallardHelper/Tags.pm", "MallardHelper/Tailscale.pm", "MallardHelper/Transfer.pm", "MallardHelper/UrlGuard.pm", "MallardHelper/Views.pm", "MallardHelper/Web.pm", "MallardHelper/WebApp.pm", "MallardHelper/Works.pm", "MallardHelper/Writes.pm", "MallardHelper/Zones.pm", "MallardHelper/engine.txt", "MallardHelper/install.xml", "MallardHelper/strings.txt",
  ]);
  // the web app, wall and Shelf (Step 6): web/ is the server's own public/, every file, the same bytes
  const pub = path.join(__dirname, "..", "public"), want = [];
  const walk = (/** @type {string} */ d, /** @type {string} */ rel) => { for (const n of fs.readdirSync(d).sort()) { const q = path.join(d, n); if (fs.statSync(q).isDirectory()) walk(q, rel + n + "/"); else want.push(rel + n); } };
  walk(pub, "");
  assert.deepEqual(Object.keys(files).filter((k) => k.startsWith("MallardHelper/web/")).map((k) => k.slice("MallardHelper/web/".length)).sort(), want.sort());
  for (const f of want) assert.ok(files["MallardHelper/web/" + f].equals(fs.readFileSync(path.join(pub, f))), f);
  const dir = path.join(__dirname, "..", "lms-plugin", "MallardHelper");
  assert.deepEqual(files["MallardHelper/Plugin.pm"], fs.readFileSync(path.join(dir, "Plugin.pm")));
  const perl = /use constant VERSION\s*=>\s*'([^']+)'/.exec(files["MallardHelper/Plugin.pm"].toString())[1];
  assert.equal(a.version, perl, "install.xml's version and the plugin's own `mallard version` agree");
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
});

test("each version's files carry that version's date (owner: Lyrion kept showing the old name): the same bytes each time", () => {
  // Lyrion rebuilds its strings cache only when a strings file's modification time changes (Slim/Utils/Strings.pm: the
  // newest mtime and their SUM), and its unzip (Archive::Zip) gives each file the zip's date. One fixed date for every
  // version left 1.4.1's new name and description unread. A date FROM THE VERSION changes with every release, and stays
  // the same for the same version — so the sha1 Lyrion checks still holds.
  const dos = (/** @type {Buffer} */ z) => [z.readUInt16LE(10), z.readUInt16LE(12)];   // the first entry's time, date
  const a = zip([{ name: "x", data: Buffer.from("1") }], "1.4.1"), b = zip([{ name: "x", data: Buffer.from("1") }], "1.4.2");
  assert.notDeepEqual(dos(a), dos(b), "another version, another date");
  assert.deepEqual(zip([{ name: "x", data: Buffer.from("1") }], "1.4.2"), b, "the same version, the same bytes");
  const [, date] = dos(b), year = 1980 + (date >> 9);
  assert.ok(year > 2000 && year < 2100, "a real date, not the zip epoch: " + year);
  assert.ok(dos(zip([{ name: "x", data: Buffer.from("1") }], "1.10.0"))[1] > date, "a later version, a later date");
  assert.deepEqual(dos(pack().zip), dos(zip([{ name: "x", data: Buffer.from("") }], pack().version)), "the plugin packed with its own version's date");
});

test("the plugin's own programs (Bin/…: opusenc) unpack executable; everything else is written as before", () => {
  const { zip } = require("./lmshelper");
  const z = zip([{ name: "M/Bin/x86_64-linux/opusenc", data: Buffer.from("elf"), exec: true }, { name: "M/Plugin.pm", data: Buffer.from("1;") }], "1.4.56");
  /** each central directory entry's name, "made by" and external attributes */
  const ents = [];
  for (let i = z.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); i >= 0; i = z.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), i + 4)) {
    ents.push({ name: z.toString("utf8", i + 46, i + 46 + z.readUInt16LE(i + 28)), madeBy: z.readUInt16LE(i + 4), attr: z.readUInt32LE(i + 38) });
  }
  assert.deepEqual(ents, [{ name: "M/Bin/x86_64-linux/opusenc", madeBy: 0x0314, attr: (0o100755 << 16) >>> 0 }, { name: "M/Plugin.pm", madeBy: 20, attr: 0 }]);
  const py = require("child_process").spawnSync("python3", ["-I", "-c", "import zipfile,sys,io;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));print(*[oct(i.external_attr>>16) for i in z.infolist()])"], { input: z });
  if (py.status === 0) assert.equal(py.stdout.toString().trim(), "0o100755 0o0", "a zip reader agrees");
  assert.ok(pack().zip.length > 0);
});

test("the repository file names the zip at the address given, with its sha1", () => {
  const x = repoXml("http://192.168.1.5:3390", { sha1: "ab12", version: "1.0.0" });
  assert.match(x, /<plugin name="MallardHelper" version="1.0.0"/);
  assert.match(x, /<url>http:\/\/192\.168\.1\.5:3390\/lms-helper\/MallardHelper\.zip<\/url>/);
  assert.match(x, /<sha>ab12<\/sha>/);
});

test("how it shows in Lyrion's plugins (owner): Mallard, by MusicD Projects, \"A modern UI experience\", linking to the website", () => {
  const xml = repoXml("http://192.168.1.5:3390", pack());
  assert.match(xml, /<plugin name="MallardHelper"/, "the same plugin to Lyrion (its key is the module's name): it updates in place");
  assert.match(xml, /<title lang="EN">Mallard<\/title>/);
  assert.match(xml, /<desc lang="EN">A modern UI experience<\/desc>/);
  assert.match(xml, /<creator>MusicD Projects<\/creator>/);
  assert.match(xml, /<link>https:\/\/meltface-80\.github\.io\/MusicD-LMS-Remote\/<\/link>/);
  const dir = path.join(__dirname, "..", "lms-plugin", "MallardHelper");
  const install = fs.readFileSync(path.join(dir, "install.xml"), "utf8"), strings = fs.readFileSync(path.join(dir, "strings.txt"), "utf8");
  // installed, Lyrion names it by <name> only when that is a string token (Strings.pm getString: anything lower-case is shown as written)
  assert.match(install, /<name>PLUGIN_MALLARDHELPER<\/name>/);
  assert.match(strings, /^PLUGIN_MALLARDHELPER\n\tEN\tMallard$/m);
  assert.match(strings, /^PLUGIN_MALLARDHELPER_DESC\n\tEN\tA modern UI experience$/m);
  assert.match(install, /<creator>MusicD Projects<\/creator>/);
  assert.match(install, /<homepageURL>https:\/\/meltface-80\.github\.io\/MusicD-LMS-Remote\/<\/homepageURL>/);
  assert.match(install, /<module>Plugins::MallardHelper::Plugin<\/module>/, "the module, and so Lyrion's key for it, unchanged");
});

test("an address LMS can't reach: loopback and the tailnet's", () => {
  for (const h of ["127.0.0.1:34390", "localhost:3390", "[::1]:3390", "100.101.2.3:3390"]) assert.equal(unreachable(h), true, h);
  for (const h of ["192.168.1.5:3390", "10.0.0.2", "musicd.local:3390", "100.20.1.1"]) assert.equal(unreachable(h), false, h);
});

test("favourites through the helper: its list, kept a minute; null when it isn't there or couldn't say", async () => {
  let t = 1000, can = 1, answer = { count: 1, albums_loop: [{ id: 77, title: "Tungl", version: "", artist: "Eivør" }] };
  const asked = [];
  const lms = { request: async (pid, words) => { asked.push(words.join(" ")); if (words[0] === "can") return { _can: can }; return answer; } };
  const h = makeHelper({ lms: () => lms, log: { debug() {} }, now: () => t });
  assert.deepEqual(await h.favourites("tidal", "p"), [{ id: "77", title: "Tungl", version: "", artist: "Eivør" }]);
  assert.ok(asked.includes("mallard favorites service:tidal"));
  const n = asked.length; await h.favourites("tidal", "p");
  assert.equal(asked.length, n, "kept a minute");
  t += 61 * 1000; answer = { error: "TIDAL did not answer" };
  assert.equal(await h.favourites("tidal", "p"), null, "the service couldn't say: not known, never none");
  answer = { count: 0, albums_loop: [] };
  assert.deepEqual(await h.favourites("tidal", "p"), [], "none, when it says none");
  can = 0; h.reset();
  assert.equal(await h.favourites("tidal", "p", true), null, "no helper in LMS: null");
});

test("the version Lyrion really runs (item 62): `mallard version`, kept a minute; null when it doesn't say", async () => {
  let t = 1000, answer = { version: "1.0.0" };
  const asked = [];
  const lms = { request: async (pid, words) => { asked.push(words.join(" ")); if (words[0] === "can") return { _can: 1 }; if (words[1] === "version") return answer; return {}; } };
  const h = makeHelper({ lms: () => lms, log: { debug() {} }, now: () => t });
  assert.equal(await h.running(), "1.0.0");
  assert.ok(asked.includes("mallard version"));
  answer = { version: "1.1.0" }; assert.equal(await h.running(), "1.0.0", "kept a minute");
  t += 61 * 1000; assert.equal(await h.running(), "1.1.0");
  h.reset(); answer = {}; assert.equal(await h.running(), null, "no version said: null");
  assert.equal(older("1.0.0", "1.1.0"), true); assert.equal(older("1.1.0", "1.1.0"), false);
  assert.equal(older("1.10.0", "1.9.0"), false); assert.equal(older("1.1", "1.1.1"), true);
});

test("the routes: the repository at the address the app used, or this server's own on its way to LMS", async (t) => {
  const fakeLms = net.createServer((s) => s.end()); await new Promise((ok) => fakeLms.listen(0, "127.0.0.1", ok));
  t.after(() => fakeLms.close());   // closed even when an assertion fails, or the run never ends
  const routes = {};
  const app = { get: (p, f) => { routes[p] = f; } };
  let runs = "1.0.0";
  /** @type {any} */ let offer = { offered: null, repos: [], waiting: false };
  const helper = { installed: async () => true, running: async () => runs };
  mountHelper(app, /** @type {any} */ (helper), { port: 3390, lmsAt: () => ({ host: "127.0.0.1", port: fakeLms.address().port }), log: { debug() {} },
    offer: async () => { if (offer === "fails") throw new Error("LMS didn't answer"); return offer; } });
  const call = async (p, host) => { let out = null, type = null; const res = { type(x) { type = x; return res; }, send(b) { out = b; return res; }, json(j) { out = j; return res; }, status() { return res; } };
    await routes[p]({ headers: { host } }, res); return { out, type }; };
  assert.match((await call("/lms-helper/repo.xml", "192.168.1.5:3390")).out, /http:\/\/192\.168\.1\.5:3390\/lms-helper\/MallardHelper\.zip/);
  assert.match((await call("/lms-helper/repo.xml", "127.0.0.1:34390")).out, /http:\/\/127\.0\.0\.1:3390\/lms-helper/, "away (loopback): the server's own address, its own port");
  const zip = await call("/lms-helper/MallardHelper.zip", "192.168.1.5:3390");
  assert.equal(zip.type, "application/zip"); assert.ok(Buffer.isBuffer(zip.out));
  const repo = "http://192.168.1.5:3390/lms-helper/repo.xml";
  const info = (await call("/api/lms/helper", "192.168.1.5:3390")).out;
  assert.deepEqual(info, { repo, installed: true, version: pack().version, running: "1.0.0", update: false, offered: null, behind: true, added: false, waiting: false },
    "item 62: the version Lyrion runs; item 68: older than this server's, but Lyrion's repository offers no update — no Update to tap");
  offer = { offered: pack().version, repos: [repo], waiting: false };
  assert.deepEqual((await call("/api/lms/helper", "192.168.1.5:3390")).out, { ...info, update: true, offered: pack().version, added: true },
    "Lyrion lists the update (this server's repository added): Update");
  offer = { offered: null, repos: [repo], waiting: true };
  assert.equal((await call("/api/lms/helper", "192.168.1.5:3390")).out.waiting, true, "downloaded, waiting for Lyrion's restart");
  offer = "fails";
  assert.equal((await call("/api/lms/helper", "192.168.1.5:3390")).out.update, false, "Lyrion's plugin page unread: never an update it may not have");
  runs = pack().version; offer = { offered: null, repos: [], waiting: false };
  assert.equal((await call("/api/lms/helper", "192.168.1.5:3390")).out.behind, false, "running this server's one: not behind");
  assert.match((await call("/lms-helper/repo.xml", "evil\r\nx")).out, /127\.0\.0\.1:3390/, "a host header that isn't one is not echoed");
});

test("the fixed public address (docs/helper on the project's website) holds exactly what the plugin packs to", () => {
  const { stale } = require("../tools/helper-pack");
  assert.deepEqual(stale(), [], "the plugin changed without `npm run helper:pack`: Lyrion would refuse the zip's sha1");
  const xml = fs.readFileSync(path.join(__dirname, "..", "docs", "helper", "repo.xml"), "utf8");
  assert.match(xml, /<url>https:\/\/meltface-80\.github\.io\/MusicD-LMS-Remote\/helper\/MallardHelper\.zip<\/url>/);
  assert.ok(xml.includes(`<sha>${pack().sha1}</sha>`));
});

test("by album id (helper 1.2.0, item 65): asked only when LMS's helper has `mallard search`; an error is null, never an answer", async () => {
  let can = 0;
  const asked = [];
  const lms = { request: async (pid, words) => {
    asked.push(pid + " " + words.join(" "));
    if (words[0] === "can") return { _can: words[2] === "search" ? can : 1 };
    if (words[1] === "search") return { count: 1, albums_loop: [{ id: "q1", title: "Mezzanine" }] };
    if (words[1] === "library") return words.includes("id:bad") ? { error: "Qobuz did not answer" } : { in_library: 1, changed: 0, confirmed: 1 };
    if (words[1] === "play") return { count: 11, index: 0 };
    return {};
  } };
  const h = makeHelper({ lms: () => lms, log: { debug() {} }, now: () => 1 });
  assert.equal(await h.search("qobuz", "Massive Attack Mezzanine", "p"), null, "helper 1.1.0: no by-id");
  can = 1; h.reset();
  assert.deepEqual(await h.search("qobuz", "Massive Attack Mezzanine", "p"), [{ id: "q1", title: "Mezzanine" }]);
  assert.ok(asked.includes("p mallard search service:qobuz term:Massive Attack Mezzanine count:50"));
  assert.deepEqual(await h.library("qobuz", "q1", "p"), { in_library: true, changed: false, confirmed: true });
  assert.equal(await h.library("qobuz", "bad", "p", true), null, "the service couldn't say: null (the menus then)");
  assert.ok(asked.includes("p mallard library service:qobuz id:bad set:1"));
  assert.deepEqual(await h.play("tidal", "42", "add", "kitchen"), { count: 11 });
  assert.equal(await h.play("tidal", "42", "add", ""), null, "no player: nothing played");
});

test("the plugin answers through Lyrion's queued sender, never HTTP::Daemon's send_response (a VPN cut the web app short)", () => {
  // Lyrion's sockets are non-blocking: send_response's one write meeting a full send buffer stopped part-way and the
  // rest was lost (owner, 1 Dec: over a VPN the web page came up blank and the Shelf "can't reach Mallard"). Only
  // Listener.pm's few-byte refusal on its own socket may use it.
  const dir = path.join(__dirname, "..", "lms-plugin", "MallardHelper");
  const users = fs.readdirSync(dir).filter((f) => f.endsWith(".pm") && f !== "Listener.pm")
    .filter((f) => /->send_response\s*\(/.test(fs.readFileSync(path.join(dir, f), "utf8").replace(/^\s*#.*$/gm, "")));
  assert.deepEqual(users, []);
  assert.match(fs.readFileSync(path.join(dir, "Api.pm"), "utf8"), /addHTTPResponse\(\$client, \$response, \$bodyRef, 1, 0\)/);
});

test("Lyrion's order of versions, test builds included (Slim::Utils::Versions, each case asked of a real Lyrion 9.2)", () => {
  const { lyrionOrder } = require("./lmshelper");
  // a "tN" welded to the last number is a test build of that version: below it, above the one before, in N's order;
  // a "-tN" is nothing to Lyrion (1.6.65-t3 = 1.6.65-t4), which is why the tests never used one
  for (const [a, b, want] of [["1.6.65t3", "1.6.65", -1], ["1.6.65t3", "1.6.65t4", -1], ["1.6.65t9", "1.6.65t10", -1], ["1.6.65t3", "1.6.64", 1],
    ["1.7.0t1", "1.6.65t40", 1], ["1.6.65", "1.6.65", 0], ["1.10.0", "1.9.0", 1]]) {
    assert.equal(lyrionOrder(String(a), String(b)), want, a + " vs " + b);
    assert.equal(lyrionOrder(String(b), String(a)), -want || 0, b + " vs " + a);
  }
  assert.equal(older("1.6.66t1", "1.6.66"), true, "a test build is older than its release");
  assert.equal(older("1.6.66t2", "1.6.66t1"), false);
});

test("the TEST channel: install.xml's version is the NEXT release's, each test build of it tN, one up from the last (owner, 5 Dec)", () => {
  const { TEST } = require("./lmshelper");
  const { testNext, testBuild } = require("../tools/helper-pack");
  assert.deepEqual(testNext("1.6.66", "1.6.65"), { n: 1 }, "the first after the last release or plain build");
  assert.deepEqual(testNext("1.6.66", ""), { n: 1 }, "nothing published yet");
  assert.deepEqual(testNext("1.6.66", "1.6.66t4"), { n: 5 }, "one up, never a jump");
  assert.match(String(testNext("1.6.66", "1.6.66").error), /raise/, "1.6.66t1 would be older than 1.6.66 itself: refused");
  assert.match(String(testNext("1.6.66", "1.6.67t2").error), /raise/, "older than what the channel holds: refused");
  const p = pack();
  const first = testBuild("", "");
  assert.equal(first.version, p.version + "t1");
  assert.ok(!first.files["MallardHelper.zip"].equals(p.zip), "its own zip, not the release's");
  const xml = first.files["repo.xml"].toString("utf8");
  assert.ok(xml.includes(`version="${p.version}t1"`) && xml.includes(`<url>${TEST.zip}</url>`) && xml.includes(`<sha>${first.sha1}</sha>`), xml);
  assert.match(TEST.repo, /^https:\/\/github\.com\/meltface-80\/MusicD-LMS-Remote\/releases\/download\/mallard-helper-test\/repo\.xml$/);
  // what the zip says inside: Lyrion reads install.xml's version, `mallard version` Plugin.pm's — both the test build's
  const files = unzip(first.files["MallardHelper.zip"]);
  assert.match(String(files["MallardHelper/install.xml"]), new RegExp("<version>" + p.version + "t1</version>"));
  assert.match(String(files["MallardHelper/Plugin.pm"]), new RegExp("use constant VERSION => '" + p.version + "t1';"));
  // the same plugin again: nothing to publish; a changed one: t2
  assert.deepEqual(testBuild(first.version, first.sha1), { same: true });
  const next = testBuild(first.version, "0".repeat(40));
  assert.equal(next.version, p.version + "t2");
  // each test build's files are dated apart (Lyrion re-reads strings only when their date moves), all before the release's
  const s0 = stampOf(p.version), s1 = stampOf(p.version + "t1"), s2 = stampOf(p.version + "t2");
  assert.equal(s1.date, s0.date); assert.ok(s1.time < s2.time && s2.time < s0.time, JSON.stringify([s0, s1, s2]));
  assert.deepEqual(stampOf("1.6.66"), stampOf("1.6.66"), "the release's own dates unchanged");
});
