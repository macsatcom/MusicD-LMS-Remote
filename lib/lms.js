// ---------------------------------------------------------------------------
// Lyrion Music Server (LMS / formerly Logitech Media Server) adapter.
//
// This is the LMS equivalent of the Roon integration the original MusicD Remote
// used. It speaks the LMS JSON-RPC / CLI API (POST /jsonrpc.js) and exposes the
// small set of primitives the app needs, in the SAME data shapes the rest of
// the server expects, so the HTTP /api contract — and therefore the whole PWA
// frontend — is unchanged.
//
// LMS is in several ways simpler than Roon:
//   - No pairing/authorisation dance. It is an HTTP host:port. We either take a
//     configured host or auto-discover one over UDP 3483.
//   - Albums come back from a database query with a stable numeric id AND a
//     natural offset, so there is no Roon-style "filtered browse then Play Now
//     action item" navigation — a play is a single `playlistcontrol` call.
//   - Artwork is a plain HTTP URL (/music/<coverid>/cover.jpg), not a binary
//     image API, so image serving becomes a cached proxy/redirect.
//
// The API surface intentionally mirrors what index.js consumes: album lists
// (paged, for the in-memory search index), album tracks, players ("zones"),
// now-playing status, queue, and the transport/volume controls, plus server-
// and player-pref get/set so a Material-skin-level settings UI can be built on
// top.
//
// No external dependencies — Node's built-in http/dgram only.
// ---------------------------------------------------------------------------
"use strict";

const http = require("http");
const dgram = require("dgram");
const { makeLogger } = require("./log");
const { kindsOf } = require("./albumkinds");

// ---------------------------------------------------------------------------
// Low-level JSON-RPC transport
// ---------------------------------------------------------------------------

// One pooled, keep-alive agent for EVERY call to LMS. Without this Node's
// global agent runs with keepAlive:false, so each of the hundreds of calls a
// cold start makes — the whole index paged 500 albums at a time, plus a status
// poll per player every 2.5s, forever — pays a fresh TCP handshake. Reusing
// sockets is the single cheapest latency win available here.
// maxSockets caps how hard a burst (the index build) can hit the server;
// maxFreeSockets keeps a few warm for the steady-state polling.
const lmsAgent = new http.Agent({
  keepAlive: true,
  keepAliveMsecs: 15000,
  maxSockets: 8,
  maxFreeSockets: 4,
});

// A single slim.request call. `playerId` is "" for server-global commands
// (albums, players, pref, …) or a player MAC/id for player commands.
// `command` is the CLI command array, e.g. ["albums", 0, 50, "tags:lay"].
function rpc(cfg, playerId, command) {
  const payload = JSON.stringify({
    id: 1,
    method: "slim.request",
    params: [playerId || "", command]
  });

  const headers = {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload)
  };
  // LMS HTTP auth (only when the server has a username/password set).
  if (cfg.username) {
    const basic = Buffer.from(`${cfg.username}:${cfg.password || ""}`).toString("base64");
    headers["Authorization"] = "Basic " + basic;
  }

  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: cfg.host, port: cfg.port, path: "/jsonrpc.js", method: "POST", headers, agent: lmsAgent },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          if (res.statusCode === 401) return reject(new Error("LMS authentication failed (401)"));
          if (res.statusCode !== 200) return reject(new Error("LMS HTTP " + res.statusCode));
          const text = Buffer.concat(chunks).toString("utf8");
          let json;
          try { json = JSON.parse(text); }
          catch (e) { return reject(new Error("LMS returned non-JSON: " + text.slice(0, 120))); }
          // slim.request always wraps the answer in `result`.
          resolve(json && json.result ? json.result : {});
        });
      }
    );
    req.on("error", reject);
    // Guard every call — a wedged LMS must not hang a request forever.
    req.setTimeout(cfg.timeoutMs, () => req.destroy(new Error("LMS request timed out")));
    req.write(payload);
    req.end();
  });
}

// ---------------------------------------------------------------------------
// Normalisers — turn LMS loops into the flat shapes the app expects.
// ---------------------------------------------------------------------------

// LMS numeric fields arrive as strings ("2021") or numbers depending on tag.
function num(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// A remote (streaming) track has no cover of its own in LMS's database. LMS
// still answers tag `c` for one — Slim::Schema::RemoteTrack sets
// `id => -int($self)` and `coverid => id`, i.e. a NEGATIVE number derived from
// the object's address. Asking /music/<negative-id>/cover.jpg for it does not
// 404: Slim::Web::Graphics recognises the leading "-" and serves
// html/images/radio_<size>.png — its grey radio-tower placeholder — with HTTP
// 200. So the image loads, onerror never fires, and a Qobuz playlist's mosaic
// fills with towers.
//
// Treat a negative id as NO COVER so the artwork_url branch below gets its
// turn. Local cover ids are 8-hex (Track::generateCoverId) and
// artwork_track_id is a positive track id, so nothing legitimate is negative.
function isRemotePseudoCoverId(id) {
  return /^-\d+$/.test(String(id));
}

// Unwrap LMS's own image proxy. Tag K does not hand back the origin URL: it
// returns `proxiedImage($url)` = "/imageproxy/<uri-encoded absolute url>/image
// .jpg", a RELATIVE path. Storing that verbatim and later re-wrapping it in
// another /imageproxy/ call yields a double-proxied URL that 404s, which is the
// other half of why streaming covers never appeared.
function unwrapImageProxy(s) {
  const m = String(s || "").match(/^\/?imageproxy\/([^/]+)\/image/i);
  if (!m) return String(s || "");
  try {
    const u = decodeURIComponent(m[1]);
    if (/^https?:\/\//i.test(u)) return u;
  } catch (e) { /* fall through — keep the original */ }
  return String(s || "");
}

// Cover key for a row: a real cover id when LMS has one; otherwise the row's
// artwork_url (online-library albums/tracks often carry ONLY that), encoded
// as a self-identifying "url-<base64url>" key so it survives the image_key
// round-trip through the frontend and back into /api/image. Hex/numeric
// cover ids can never start with "url-", so the forms can't collide.
function coverKey(row) {
  const raw = row.coverid || row.artwork_track_id || null;
  const id = raw != null && !isRemotePseudoCoverId(raw) ? raw : null;
  if (id != null) return String(id);
  const u = row.artwork_url;
  if (u) {
    const abs = unwrapImageProxy(u);
    // Only an absolute URL is usable. A relative path we could not unwrap
    // (LMS's own placeholder, say) must be reported as NO cover rather than
    // minted into a key that resolves to a placeholder or a 404.
    if (/^https?:\/\//i.test(abs)) {
      return "url-" + Buffer.from(abs, "utf8").toString("base64url");
    }
  }
  return null;
}

// Best-effort online-source detection. LMS marks online-library albums with an
// `extid` like "qobuz:album:12345" (Tidal uses "tidal:"/"wimp:"). We read it
// defensively — it may be absent, and how a given LMS/plugin surfaces it can
// vary by version. When no signal is present we return null and the album is
// treated as a local one (no badge, no layout change).
//
// NOTE: `albums` loops don't always carry `extid` under a dedicated tag letter;
// we read `row.extid`/`row.url` from whatever the current query returns. If a
// user's LMS doesn't surface extid here, this detection may need a one-line
// live-server tweak (see ALBUM_TAGS) — see report/comments for details.
function albumSource(row) {
  const ext = String((row && (row.extid || row.url)) || "").toLowerCase();
  if (ext.startsWith("qobuz:") || ext.includes("qobuz")) return "qobuz";
  if (ext.startsWith("tidal:") || ext.startsWith("wimp:") || ext.includes("tidal")) return "tidal";
  return null;
}

// Genre off an `albums` row. LMS is inconsistent here across versions: the
// genre may arrive as `genre`, `genres` (plural, multi-genre albums) or
// `genre_name`, and multi-genre rows join with "," or ";". We take the first
// non-empty field and, for now, the FIRST genre of a joined list — an album
// facets under one genre, which matches how the existing genre filter behaves.
// UNVERIFIED against every LMS version: if a server returns none of these keys
// the album simply has no genre and drops out of the genre facet (never throws).
function albumGenre(row) {
  const raw = (row && (row.genre || row.genres || row.genre_name)) || "";
  const first = String(raw).split(/[;,]/)[0].trim();
  return first || null;
}

// Percent-decode for COMPARING two urls that mean the same album. A malformed
// escape must not throw — an undecodable url compares as itself, which is still
// a stable comparison, just a stricter one.
function decodeUrlLoose(u) {
  const s = String(u || "");
  try { return decodeURIComponent(s); } catch (e) { return s; }
}

// An album row from an `albums` query; `offset` is its place in the full, identically-sorted list (deep links).
function albumRecord(row, offset) {
  // Artwork: a local cover id, or the encoded remote artwork_url (online
  // albums) — see coverKey().
  const coverId = coverKey(row);
  return {
    id:        String(row.id),
    offset,
    title:     row.album || "",
    // The app treats an album's "subtitle" as its artist string.
    subtitle:  row.artist || row.albumartist || "",
    year:      num(row.year),
    coverId,
    // Online-library provenance ("qobuz"/"tidal"/null); best-effort, see above.
    source:    albumSource(row),
    // Raw online-library id ("qobuz:album:123…" / "tidal:album:…") — the
    // review lookup extracts the service album id from it.
    extid:     row.extid || null,
    // Album MusicBrainz id from local file tags, when LMS carries one (tag M
    // is requested; servers/rows without it simply omit the field).
    mbid:      row.musicbrainz_id || null,
    // Genre string, so a genre facet can be answered from the in-memory index
    // instead of a per-request LMS query. Which key an `albums` loop uses for
    // this varies across LMS versions (and multi-genre albums may return a
    // comma/;-joined list), so read every shape we've seen and keep the first
    // non-empty one. Absent → null, and the genre facet simply omits the album.
    genre:     albumGenre(row),
    // The URL LMS's own Favorites list stores for this album. LMS 9.0 puts it
    // on every `albums` row ungated by any tag; 8.x has no such field, so
    // `favouriteUrl()` reconstructs it. Read it back rather than building it
    // wherever it is offered — see the escaping note on favouriteUrl().
    favUrl:    row.favorites_url || null,
    artistId:  row.artist_id != null ? String(row.artist_id) : null,
    kinds:     kindsOf(row.release_type, row.compilation),   // the Shelf's Types (lib/albumkinds.js; tags W and w)
  };
}

/* The URL LMS files an album favourite under.
 *
 * Slim::Schema::Album::url is `extid || db:album.title=…&contributor.name=…`,
 * and the favourite is looked up by EXACT STRING against that, so the escaping
 * has to match LMS's byte for byte. LMS bundles its own CPAN/URI/Escape.pm and
 * puts it first on @INC; its default unsafe set is
 * `[^A-Za-z0-9\-_.!~*'()]`, which is exactly encodeURIComponent's — so
 * encodeURIComponent is the right escaper, NOT encodeURI and not a hand-rolled
 * one. (A build resolving the modern standalone URI::Escape would use RFC 3986
 * and additionally escape !*'() — which is why `favorites_url`, when the server
 * offers it, is always preferred over this.)
 *
 * `artist` must be the ALBUM's contributor — tag `a` on an `albums` row — not
 * a track artist and not the album-artist fallback: LMS builds the string from
 * albums.contributor and matches on contributor.name.
 */
function favouriteUrl({ favUrl, extid, title, artist } = {}) {
  if (favUrl) return favUrl;                       // 9.0 handed it to us
  if (extid) return extid;                         // online-library album
  if (!title) return null;
  const esc = encodeURIComponent;
  return "db:album.title=" + esc(title) + "&contributor.name=" + esc(artist || "");
}

function trackRecord(row) {
  return {
    id:       String(row.id),
    title:    row.title || "",
    trackNum: num(row.tracknum),
    disc:     num(row.disc),
    duration: num(row.duration),
    artist:   row.artist || row.trackartist || row.albumartist || "",
    album:    row.album || "",
    coverId:  coverKey(row),
    // Track URL (tag u) — required to add this track to a STORED playlist,
    // since `playlists edit cmd:add` addresses tracks by url, not by id.
    url:      row.url || null,
    // Quality fields (tags o/r/T/I) — bitrate is LMS's display string
    // ("845kbps VBR"); samplerate is Hz; samplesize is bits; type is the
    // content type ("flc", "mp3", …). All best-effort.
    type:       row.type || null,
    bitrate:    row.bitrate || null,
    samplerate: num(row.samplerate),
    samplesize: num(row.samplesize),
    mbid:       row.musicbrainz_id || null
  };
}

function playerRecord(row) {
  return {
    id:        row.playerid,
    name:      row.name || row.playerid,
    model:     row.modelname || row.model || "",
    connected: row.connected === 1 || row.connected === "1",
    power:     row.power === 1 || row.power === "1",
    isPlayer:  row.isplayer === undefined ? true : (row.isplayer === 1 || row.isplayer === "1")
  };
}

// The current track out of a `status` result. LMS puts it in playlist_loop at
// playlist_cur_index; for radio/streams it may live under remoteMeta.
function nowPlayingTrack(status) {
  const idx  = num(status.playlist_cur_index);
  const loop = status.playlist_loop || [];
  let cur = null;
  if (idx != null) cur = loop.find((t) => num(t["playlist index"]) === idx) || loop[0] || null;
  else cur = loop[0] || null;
  const meta = status.remoteMeta || null;
  const src  = cur || meta;
  if (!src) return null;
  return {
    id:       src.id != null ? String(src.id) : null,
    title:    src.title || "",
    artist:   src.artist || src.trackartist || src.albumartist || "",
    album:    src.album || "",
    duration: num(src.duration != null ? src.duration : status.duration),
    coverId:  coverKey(src), url: src.url ? String(src.url) : null, fmt: { type: src.type, bitrate: src.bitrate, rate: num(src.samplerate), bits: num(src.samplesize), gain: src.replay_gain, albumGain: src.album_replay_gain } // lib/nowquality.js
  };
}

// Full `status` → normalised now-playing state (mode/time/volume/queue index).
function statusState(status) {
  const mode = status.mode || "stop";
  return {
    mode,                                            // "play" | "pause" | "stop"
    playing:  mode === "play",
    time:     num(status.time) || 0,                 // elapsed seconds
    duration: num(status.duration),                  // current track length
    volume:   num(status["mixer volume"]),
    muted:    status["mixer muting"] === 1 || status["mixer muting"] === "1",
    index:    num(status.playlist_cur_index),
    total:    num(status.playlist_tracks) || 0,
    // LMS reports these with SPACES in the key, not underscores. Needed so the
    // Now Playing screen can paint the real state rather than guessing —
    // setShuffle/setRepeat send a concrete mode, never a blind toggle.
    shuffle:  num(status["playlist shuffle"]),      // 0 off, 1 songs, 2 albums
    repeat:   num(status["playlist repeat"]),       // 0 off, 1 track, 2 queue
    track:    nowPlayingTrack(status)
  };
}

// ---------------------------------------------------------------------------
// Adapter factory
// ---------------------------------------------------------------------------

// One-line summary of an LMS result for the command trace — a count, a
// *_loop length, or the first few keys. Never dumps the whole payload.
function summarizeResult(r) {
  if (!r || typeof r !== "object") return String(r);
  if (r.count != null) return "count=" + r.count;
  const loopKey = Object.keys(r).find(k => k.endsWith("_loop"));
  if (loopKey) return loopKey + "=" + (Array.isArray(r[loopKey]) ? r[loopKey].length : "?");
  const keys = Object.keys(r);
  return keys.length ? "{" + keys.slice(0, 6).join(",") + (keys.length > 6 ? ",…" : "") + "}" : "empty";
}

function createLms(opts = {}) {
  const cfg = {
    host:      opts.host || "127.0.0.1",
    port:      Number(opts.port) || 9000,
    username:  opts.username || null,
    password:  opts.password || null,
    timeoutMs: Number(opts.timeoutMs) || 8000, watch: opts.watch || null   // lib/lmswatch.js
  };

  const log = opts.log || makeLogger("lms");

  // Every JSON-RPC command flows through here. At trace level each command is
  // logged with its target player, a compact result summary and elapsed ms; a
  // failing command is logged at debug (the callers mostly swallow the throw,
  // so this is the only place the failure is otherwise visible).
  const request = async (playerId, command) => {
    const started = Date.now();
    const label = Array.isArray(command) ? command.slice(0, 5).map(String).join(" ") : String(command);
    const who = playerId ? playerId + " " : "", w = cfg.watch ? cfg.watch.begin(who + label) : 0;   // lib/lmswatch.js
    try {
      const result = await rpc(cfg, playerId, command); if (w) cfg.watch.end(w);
      if (log.enabled("trace")) log.trace(who + label, "→", (Date.now() - started) + "ms", summarizeResult(result));
      return result;
    } catch (e) {
      log.debug("command failed:", who + label, "—", e.message, "(" + (Date.now() - started) + "ms)"); if (w) cfg.watch.end(w, e.message);
      throw e;
    }
  };

  // ---- server / library reads ----

  async function serverStatus() {
    const r = await request("", ["serverstatus", 0, 99]);
    return {
      version:     r.version || null,
      uuid:        r.uuid || null,
      playerCount: num(r["player count"]) || 0,
      lastScan:    num(r.lastscan),
      scanning:    r.rescan === 1 || r.rescan === "1",
      players:     (r.players_loop || []).map(playerRecord)
    };
  }

  // Album-tag string: l(album) a(artist) y(year) j(coverid) S(artist_id)
  // e(extid) — extid carries the online-library provenance for streaming
  // albums, e.g. "qobuz:album:..." / "tidal:album:...", which albumSource()
  // reads to badge the tile. LMS only includes extid when the tag is asked
  // for (E is added too, harmlessly, to cover tag-letter differences across
  // LMS versions; unrecognised tags are ignored). M asks for the album
  // MusicBrainz id (present when local files are MusicBrainz-tagged).
  // K asks for artwork_url: online-library (Qobuz/Tidal) albums store a
  // remote https URL as their art and return it ONLY under this tag (j and K
  // are mutually exclusive per row) — without K their tiles have no cover.
  // g/G ask for the album's genre so the Library's genre facet can be answered
  // from the in-memory index rather than a per-request LMS query (the old
  // genre filter had to query LMS and capped at 500 rows). Both letters are
  // sent for the same reason e/E both are — which one carries genre varies by
  // LMS version, and unrecognised tags are ignored. See albumGenre(). w/W: the kinds (albumkinds.js).
  const ALBUM_TAGS = "laySjeEMKgGwW";

  function albumFilterArgs(f = {}) {
    const args = [];
    if (f.search)        args.push("search:" + f.search);
    if (f.genreId  != null) args.push("genre_id:" + f.genreId);
    if (f.artistId != null) args.push("artist_id:" + f.artistId);
    if (f.year     != null) args.push("year:" + f.year);
    if (f.compilation)   args.push("compilation:1");
    return args;
  }

  // Total album count (optionally filtered) without fetching rows.
  async function countAlbums(f = {}) {
    const r = await request("", ["albums", 0, 1, ...albumFilterArgs(f)]);
    return num(r.count) || 0;
  }

  // A page of albums, sorted identically to how the full index is built so a
  // row's absolute position is a stable offset.
  async function listAlbums({ start = 0, count = 200, sort = "album", ...filters } = {}) {
    const r = await request("", [
      "albums", start, count, "tags:" + ALBUM_TAGS, "sort:" + sort, ...albumFilterArgs(filters)
    ]);
    const loop = r.albums_loop || [];
    return {
      count:  num(r.count) || 0,
      albums: loop.map((row, i) => albumRecord(row, start + i))
    };
  }

  // Per-album "date added", derived the same way LMS derives it internally.
  //
  // There is NO album-level tag for this — confirmed against the server source:
  // the `albums` query exposes no added/updated column, and `sort:new` is
  // capped by the `browseagelimit` preference (default 100 albums, both the
  // rows AND the reported count), so it is a recently-added FEED, not an
  // ordering you can page. The value lives on tracks: tag `D` is
  // `tracks.added_time`. So we sweep the track table once (tags e=album_id,
  // D=addedTime) and take the EARLIEST added time per album, mirroring the
  // server's own MIN(tracks_persistent.added) logic.
  //
  // The same sweep also harvests each album's FORMAT, because there is no
  // album-level tag for that either and a second full pass over the track table
  // would double the cost for data that arrives on the very same rows. Tags
  // o(type) r(bitrate) T(samplerate) I(samplesize) t(tracknum).
  //
  // The album's format is taken from its FIRST track (lowest tracknum, falling
  // back to the first row seen). Owner decision: on a real library the tracks
  // of an album are near enough always the same format, and picking one track
  // avoids a per-album reconciliation that would disagree with itself on the
  // rare hybrid.
  //
  // Paged with bounded concurrency; `onProgress` reports 0..1 so the caller can
  // surface it. Returns { added: Map(albumId -> epoch seconds),
  //                       format: Map(albumId -> {type,bitrate,rate,bits,track}) }.
  async function albumAddedTimes({ page = 500, concurrency = 1, onProgress } = {}) {   // background: one modest page at a time, LMS is single-threaded
    const head = await request("", ["titles", 0, 1, "tags:e"]);
    const total = num(head.count) || 0;
    const starts = [];
    for (let start = 0; start < total; start += page) starts.push(start);
    const added = new Map();
    const format = new Map();
    let next = 0, done = 0;
    async function worker() {
      for (;;) {
        const i = next++;
        if (i >= starts.length) return;
        const r = await request("", ["titles", starts[i], page, "tags:eDorTItg"]);   // g: the track's genre (LMS's albums query has no genre tag)
        for (const row of (r.titles_loop || [])) {
          const albumId = row.album_id != null ? String(row.album_id) : null;
          if (!albumId) continue;
          const at = num(row.addedTime);
          if (at != null) {
            const cur = added.get(albumId);
            if (cur == null || at < cur) added.set(albumId, at);
          }
          const tn = num(row.tracknum);
          const prev = format.get(albumId);
          // Strictly lower tracknum wins; an untracked row only fills a gap, so
          // a numbered first track always beats an unnumbered one.
          const better = !prev
            || (tn != null && (prev.track == null || tn < prev.track));
          if (better) {
            format.set(albumId, {
              type:    row.type || null,
              bitrate: row.bitrate || null,
              rate:    num(row.samplerate),
              bits:    num(row.samplesize),
              track:   tn, genre: albumGenre(row),   // the album's genre is its first track's, as its format is
            });
          }
        }
        done++;
        if (onProgress && starts.length) onProgress(done / starts.length);
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, starts.length) }, worker));
    return { added, format };
  }

  async function searchAlbums(term, count = 30) {
    const { albums } = await listAlbums({ start: 0, count, search: term });
    return albums;
  }

  // Contributor lookup by name — the `artists` CLI query. Returns
  // [{ id, name }] so callers can run artist_id-filtered album queries (which
  // include track-level contributions LMS knows about, i.e. real
  // "appears on" data, unlike a string match over album subtitles).
  async function searchArtists(term, count = 10) {
    const r = await request("", ["artists", 0, count, "search:" + term]);
    return (r.artists_loop || []).map((row) => ({
      id:   String(row.id),
      name: row.artist || ""
    }));
  }

  // All album genres, with the album count in each. The `genres` CLI query
  // itself only returns {id, genre} — no per-genre album count — so we reuse
  // the already-filtered `countAlbums({ genreId })` path (same albumFilterArgs
  // plumbing `listAlbums` uses) instead of inventing a new, unverified LMS
  // query shape. Counts are fetched in parallel since a library can have
  // dozens of genres and this is a Home-row load, not a hot path.
  async function genres() {
    const r = await request("", ["genres", 0, 999999, "tags:s"]);
    const loop = r.genres_loop || [];
    const list = loop.map((row) => ({ id: String(row.id), title: row.genre || "" }));
    const counts = await Promise.all(list.map((g) => countAlbums({ genreId: g.id })));
    return list
      .map((g, i) => ({ id: g.id, title: g.title, count: counts[i] }))
      .sort((a, b) => b.count - a.count);
  }

  // Track/song tags: a(artist) l(album) d(duration) t(tracknum) i(disc)
  // e(album_id) c(coverid) y(year). NB: for SONGS the cover id is tag `c`
  // (`coverid`); tag `j` on a song is the coverart boolean, not the id — only
  // ALBUM queries use `j` for artwork_track_id. Getting this wrong leaves every
  // track/queue thumbnail blank. o(type) r(bitrate) T(samplerate)
  // I(samplesize) feed the queue's quality summary; M is the track
  // MusicBrainz id when files are tagged. K adds artwork_url for remote/
  // online tracks whose art isn't a local coverid. u asks for the track's
  // URL, which is the ONLY way to append a track to a STORED playlist —
  // `playlists edit cmd:add` takes title+url and has no track_id form.
  const TRACK_TAGS = "acdeiltyorTIMKu";

  async function albumTracks(albumId) {
    const r = await request("", [
      "titles", 0, 1000, "album_id:" + albumId, "tags:" + TRACK_TAGS, "sort:tracknum"
    ]);
    return (r.titles_loop || []).map(trackRecord);
  }

  // ---- players ("zones") ----

  async function players() {
    const r = await request("", ["players", 0, 99]);
    return (r.players_loop || []).map(playerRecord);
  }

  async function playerStatus(playerId) {
    // "-" + 1 asks for the current track only, with the tags we normalise.
    const r = await request(playerId, ["status", "-", 1, "tags:aldjyKcorTIYXu"]);   // o r T I Y X: the format and ReplayGain (nowquality); u: whose (qobuz://)
    return statusState(r);
  }

  // The player's playlist plus WHERE it currently is. curIndex is
  // playlist_cur_index (null when nothing is loaded) — callers use it to show
  // only the current + upcoming tracks rather than the already-played ones.
  async function queue(playerId) {
    const r = await request(playerId, ["status", 0, 9999, "tags:" + TRACK_TAGS]);
    const loop = r.playlist_loop || [];
    const tracks = loop.map((row) => {
      const t = trackRecord(row);
      t.index = num(row["playlist index"]);
      return t;
    });
    return { tracks, curIndex: num(r.playlist_cur_index) };
  }

  // ---- playback / transport ----

  // mode: "now" (replace + play), "next" (insert after current), "queue" (append)
  const PLC = { now: "load", next: "insert", queue: "add" };

  async function playAlbum(playerId, albumId, mode = "now") {
    return request(playerId, ["playlistcontrol", "cmd:" + (PLC[mode] || "load"), "album_id:" + albumId]);
  }

  async function playTracks(playerId, trackIds, mode = "now") {
    const ids = (Array.isArray(trackIds) ? trackIds : [trackIds]).join(",");
    return request(playerId, ["playlistcontrol", "cmd:" + (PLC[mode] || "load"), "track_id:" + ids]);
  }

  /* ---- LMS's OWN Favorites ----
   *
   * A different list from this app's favourites (lib/favourites.js) and from
   * the Qobuz account's. This is the server's Favorites menu, the one that
   * shows up on every other client.
   *
   * Verified against the LMS source (Slim/Plugin/Favorites/Plugin.pm):
   *  - every verb here is needs-client 0, so the player id is "" — NEVER a
   *    real one;
   *  - `add` takes url + title and NOTHING else worth sending (icon is
   *    re-derived on load for db:/file: urls, and hotkey is dead);
   *  - `add` does NOT de-duplicate on the CLI path (the Perl API does, but
   *    cliAdd bypasses it), so adding twice really does make two entries —
   *    hence the read-before-write in favouritesAdd;
   *  - `delete` accepts `url:` as well as the documented `item_id:`; item_id
   *    is a POSITIONAL index that shifts when anything before it is removed,
   *    so the url form is the only stable handle;
   *  - a bad/missing param is setStatusBadParams, and JSONRPC.pm answers a
   *    status error by CLOSING THE SOCKET — it reaches us as a bare "socket
   *    hang up", the same shape as the missing-playlist-dir case. Callers must
   *    treat a rejection as "didn't happen", not as a crash.
   * The Favorites plugin is `enforce`d in its install.xml and cannot be
   * disabled, so there is no "is it installed" probe to write.
   */

  // Every favourite URL the server holds, as a Set. Compared DECODED: the
  // stored string is percent-escaped by LMS and any disagreement about which
  // characters get escaped would make an existing favourite look absent and be
  // added a second time. Decoding both sides removes the question.
  // NB `menu:1` must NOT be sent — with it, XMLBrowser replaces a db: item's
  // url with a coderef and then omits it, so every album favourite comes back
  // with no url at all.
  async function favouriteUrls() {
    const r = await request("", ["favorites", "items", 0, 999, "want_url:1"]);
    const out = new Set();
    for (const it of (r.loop_loop || [])) {
      if (!it || !it.url) continue;
      out.add(decodeUrlLoose(it.url));
    }
    return out;
  }

  // Add unless it is already there. Returns true if the favourite exists
  // afterwards — including when it already did, which is the answer the caller
  // wants ("is this album in LMS's favourites now?").
  async function favouritesAdd(url, title) {
    if (!url || !title) throw new Error("favourite needs a url and a title");
    const have = await favouriteUrls().catch(() => null);
    if (have && have.has(decodeUrlLoose(url))) return true;
    await request("", ["favorites", "add", "url:" + url, "title:" + title]);
    return true;
  }

  // Remove by url. Deleting something that isn't there is a no-op for LMS
  // (deleteUrl looks the index up and returns if it finds none), so this is
  // safe to call unconditionally.
  async function favouritesRemove(url) {
    if (!url) throw new Error("favourite needs a url");
    await request("", ["favorites", "delete", "url:" + url]);
    return true;
  }

  // ---- stored playlists ----
  //
  // NB these are LMS's SAVED playlists, a different namespace from the live
  // per-player queue that `playlist …` / `playlistcontrol` drive. Every
  // `playlists …` command is server-global — it takes NO player id (pass "")
  // — unlike playlistcontrol, which is needs-client.

  // tags: u(url) E(extid) x(remote). The last two are what tell a playlist the
  // OWNER made from one an online-library plugin imported — an imported
  // playlist carries an extid and remote:1, a hand-made m3u carries neither.
  // That distinction gates the Delete control, because LMS's delete unlinks the
  // playlist FILE and its fallback path can take a same-titled local file with
  // it. Unknown tag letters are ignored by older servers (same defensive
  // pattern as ALBUM_TAGS e/E), so asking costs nothing.
  async function playlists({ start = 0, count = 500, search } = {}) {
    const args = ["playlists", start, count, "tags:uEx"];
    if (search) args.push("search:" + search);
    const r = await request("", args);
    return {
      total: num(r.count) || 0,
      playlists: (r.playlists_loop || []).map((row) => ({
        id:     String(row.id),
        title:  row.playlist || row.title || "",
        url:    row.url || null,
        extid:  row.extid || null,
        remote: row.remote ? 1 : 0,
      })),
    };
  }

  async function playlistTracks(playlistId, { start = 0, count = 1000 } = {}) {
    const r = await request("", [
      "playlists", "tracks", start, count, "playlist_id:" + playlistId, "tags:" + TRACK_TAGS
    ]);
    // Which loop key carries the rows varies across LMS versions; take the
    // first one that's present rather than assuming.
    const loop = r.playlisttracks_loop || r.playlist_tracks_loop || r.titles_loop || [];
    return { total: num(r.count) || 0, tracks: loop.map(trackRecord) };
  }

  // The first few DISTINCT album covers in a stored playlist, for its tile
  // mosaic. Deliberately a light probe: only the tags needed for cover + album
  // (c = song cover id, l = album, K = remote artwork_url for online tracks —
  // see the TRACK_TAGS note on why songs use `c` where albums use `j`), and
  // only the first `scan` rows rather than the whole playlist. Deduped by
  // ALBUM, so a 12-track album contributes one cover, not four.
  async function playlistArt(playlistId, { want = 4, scan = 200 } = {}) {
    const r = await request("", [
      // J = artwork_track_id (the ALBUM's cover), which rescues a local track
      // that carries no cover of its own. It does nothing for a streaming row,
      // which has no album relationship — so it is a bonus, not the fix.
      "playlists", "tracks", 0, scan, "playlist_id:" + playlistId, "tags:clKJ"
    ]);
    const loop = r.playlisttracks_loop || r.playlist_tracks_loop || r.titles_loop || [];
    const seen = new Set(), art = [], albums = [];
    for (const row of loop) {
      const album = String(row.album || "").trim();
      const artist = String(row.albumartist || row.artist || "").trim();
      const cover = coverKey(row);
      // Keyed on album+artist, not album alone: two different records sharing a
      // title would otherwise collapse into one slot. A row with no album name
      // is SKIPPED rather than keyed on its cover — keying on the cover made an
      // album-less playlist produce four different placeholders instead of one
      // entry, because a remote row's pseudo-id is unique per track.
      if (!album) continue;
      const key = album.toLowerCase() + "\u0000" + artist.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      // A streaming track often carries no cover id of its own on this query,
      // which is why a Qobuz playlist's tiles came back empty. Report the
      // album+artist as well so the caller can fill the gap from the library
      // index, which has a good image key for anything we hold.
      albums.push({ album, artist, cover: cover || null });
      if (cover) art.push(cover);
      // Stop on `want` COVERS, never on `want` albums. Stopping at four albums
      // meant a playlist whose first four albums happened to carry no cover id
      // returned a single cover and a mosaic of placeholders — which is what a
      // Qobuz playlist looks like, since streaming rows often have no cover on
      // this query. Keep a few extra album candidates past that so the caller
      // can still fill gaps from the library index.
      if (art.length >= want && albums.length >= want * 3) break;
    }
    return { art, albums, total: num(r.count) || 0 };
  }

  // Create a stored playlist. IMPORTANT: on a name collision LMS does NOT
  // create anything — it echoes `overwritten_playlist_id` instead. Surface that
  // rather than pretending a new playlist exists, so the caller can fall back
  // to appending to the existing one.
  // Whether the server has a Playlists FOLDER configured. Everything about
  // stored playlists depends on it: `playlistsNewCommand` in LMS bails with
  // setStatusBadConfig() when `getPlaylistDir()` is empty, and the JSON-RPC
  // layer answers a status-error by CLOSING THE SOCKET rather than returning an
  // error payload — so an unconfigured server surfaces as a bare
  // "socket hang up" with nothing to say what was wrong.
  //
  // Asked only AFTER a create has already failed, never before. A preflight
  // that blocked on this would turn any server whose `pref playlistdir ?`
  // answer we failed to parse into one that cannot make playlists at all —
  // trading a confusing message for a broken feature. The create itself is the
  // authority; this only explains a failure that has already happened.
  let playlistDirKnown = null;
  async function playlistFolderSet() {
    if (playlistDirKnown !== null) return playlistDirKnown;
    try {
      const dir = await getPref("playlistdir");
      playlistDirKnown = !!(dir && String(dir).trim());
    } catch (e) {
      return true;   // couldn't ask — assume nothing is wrong with the config
    }
    return playlistDirKnown;
  }
  function forgetPlaylistFolder() { playlistDirKnown = null; }

  const NO_PLAYLIST_FOLDER =
    "This server has no Playlists folder set, so it can't save playlists. " +
    "Set one in LMS Settings → Basic Settings → Playlists folder.";

  async function playlistCreate(name) {
    let r;
    try {
      r = await request("", ["playlists", "new", "name:" + name]);
    } catch (e) {
      // A closed socket here is what an unconfigured server looks like. Ask the
      // pref only now, to turn a transport error into something actionable.
      if (/socket hang up|ECONNRESET|aborted/i.test(String(e && e.message))) {
        try { if (!(await playlistFolderSet())) throw new Error(NO_PLAYLIST_FOLDER); }
        catch (inner) { if (inner.message === NO_PLAYLIST_FOLDER) throw inner; }
      }
      throw e;
    }
    const existing = r && r.overwritten_playlist_id;
    if (existing != null) return { id: String(existing), created: false };
    const id = r && r.playlist_id;
    if (id == null) throw new Error("LMS did not return a playlist id");
    return { id: String(id), created: true };
  }

  async function playlistDelete(playlistId) {
    return request("", ["playlists", "delete", "playlist_id:" + playlistId]);
  }

  async function playlistRename(playlistId, newName) {
    return request("", ["playlists", "rename", "playlist_id:" + playlistId, "newname:" + newName]);
  }

  // Append ONE track to a stored playlist. There is no documented bulk form —
  // `playlists edit cmd:add` takes a single title+url — so callers append in a
  // loop. Deliberately NOT done by filling a player's queue and running
  // `playlist save`, which would clobber whatever is currently playing.
  // `title:` is DELIBERATELY NOT SENT (verified against LMS's own
  // playlistsEditCommand). Its `add` branch does:
  //
  //     if ($title) { $playlistTrack->title($title);
  //                   $playlistTrack->titlesort(...); $playlistTrack->titlesearch(...); }
  //     $playlistTrack->update;
  //
  // — i.e. it RENAMES the library's own track row, not the playlist entry. That
  // is a metadata write back into LMS, which this app never does. Sending only
  // the url is also exactly what the Material skin does.
  //
  // Note the command de-duplicates: a url already in the playlist is silently
  // not appended, and still reports success. And each add rewrites the whole
  // list and wipes LMS's caches, so these must stay sequential.
  async function playlistAddTrack(playlistId, { url }) {
    if (!url) throw new Error("track has no URL — cannot add it to a playlist");
    return request("", ["playlists", "edit", "cmd:add", "playlist_id:" + playlistId,
      "url:" + url]);
  }

  async function playlistRemoveIndex(playlistId, index) {
    return request("", ["playlists", "edit", "cmd:delete", "playlist_id:" + playlistId, "index:" + index]);
  }

  // Play/queue a stored playlist on a player. Here `playlist_id` is a SOURCE
  // filter for playlistcontrol — it loads that playlist's tracks onto the
  // player's queue and never modifies the saved playlist itself.
  async function playPlaylist(playerId, playlistId, mode = "now") {
    return request(playerId, ["playlistcontrol", "cmd:" + (PLC[mode] || "load"), "playlist_id:" + playlistId]);
  }

  // ---- Qobuz plugin (online catalogue search + play) ----
  //
  // The LMS Qobuz plugin (Slim::Plugin::OPMLBased, tag "qobuz") exposes NO fixed
  // "search" CLI verb — search is a menu node reached through `qobuz items`, and
  // playable rows carry their own play/add ACTIONS (the same menu-action format
  // Material Skin replays). So we:
  //   1. walk the plugin root once to find the "Search" node id (cached),
  //   2. issue `qobuz items ... item_id:<search> search:<term> menu:1`, then
  //      descend one level into an "Albums" category if results come back as a
  //      category sub-menu rather than album rows,
  //   3. hand each album's play/add action back to the caller to replay later
  //      (via qobuzRunAction) — no per-plugin id parsing, so this generalises to
  //      Tidal/Deezer (different tag, identical mechanism).
  // Every `qobuz` dispatch is needs-client=1, so a real player id is required.
  let _qobuzSearchNode;                 // cached Search-node item_id (per server)
  const QOBUZ_ROOT = (pid) => request(pid, ["qobuz", "items", 0, 50, "menu:1"]);

  // Effective runnable command for one menu item's action ("play" | "add"),
  // merging the response-level `base.actions` with the item's own params (how
  // XMLBrowser splits shared cmd from per-item ids). Returns { cmd, params } or
  // null when the item isn't playable that way.
  function menuAction(base, item, which) {
    const a = (item.actions && item.actions[which]) || (base && base.actions && base.actions[which]);
    if (!a || !Array.isArray(a.cmd)) return null;
    const itemParams = a.itemsParams && item[a.itemsParams] ? item[a.itemsParams] : item.params;
    const params = { ...(a.params || {}), ...(itemParams || {}) };
    delete params.isContextMenu;      // per-row menu hints, never wanted in a replayed play/add/go
    delete params.touchToPlay;
    return { cmd: a.cmd, params };
  }
  // Split a Qobuz album row's label. Rows are "Album\nArtist (Year)"; fall back
  // to an "Artist - Album" single line if a plugin/locale differs.
  function qobuzTitleArtist(it) {
    if (it.line1 != null || it.line2 != null) return { title: it.line1 || "", artist: it.line2 || "" };
    const line = qLabel(it);
    if (line.includes("\n")) { const p = line.split("\n"); return { title: p[0].trim(), artist: (p[1] || "").trim() }; }
    const p = line.split(/\s+[–-]\s+/);
    return p.length > 1 ? { title: p.slice(1).join(" - "), artist: p[0] } : { title: line, artist: "" };
  }
  const isAlbumRow = (it) => it && (it.type === "playlist" || it.type === "audio" ||
    (it.actions && (it.actions.play || it.actions.add)) || it.play_index != null);
  // A menu row's display label — real LMS/Qobuz menus use `text`, not name/title.
  const qLabel = (it) => String((it && (it.text || it.name || it.title || it.line1)) || "");
  // Anglicise plugin CATEGORY labels only (never album/track content).
  const britishise = (s) => String(s || "").replace(/Favorite/g, "Favourite").replace(/Color/g, "Colour");
  // A Qobuz menu response that is really a re-auth / error prompt rather than
  // content (the plugin returns these as a textarea window or a lone input row).
  function qobuzNotice(r) {
    const ta = r && r.window && r.window.textarea;
    if (ta && /re-?authenticat|remove and add|expired|password/i.test(ta)) return String(ta);
    const items = (r && r.item_loop) || [];
    if (items.length && items.every(it => it.type === "search" || it.input))
      return "Qobuz needs re-authentication. In LMS: Settings → Advanced → Qobuz — remove and re-add your account.";
    return null;
  }
  // An "albums" category row within a search/favourites listing. Qobuz labels
  // the albums group "Releases" (text search) or "Albums" (favourites); both use
  // the albums icon. Match label OR icon, but never Artists/Songs/Playlists.
  const isAlbumCategory = (it) => !isAlbumRow(it) &&
    (/\b(album|release)/i.test(qLabel(it)) || /albums\.png/i.test(String(it && it.icon || ""))) &&
    !/artist|song|track|playlist/i.test(qLabel(it));
  // A row's browse item_id — the plugin puts it in the `go` action's params, not
  // a top-level `id` field, so read the action first and fall back to `id`.
  function qobuzItemId(base, it) {
    const go = menuAction(base, it, "go");
    if (go && go.params && go.params.item_id != null) return String(go.params.item_id);
    return it && it.id != null ? String(it.id) : null;
  }
  // Descend one browse level. Navigation stays on `menu:1` (the controller format
  // that carries the replayable base.actions), regardless of the menu name the
  // plugin's own actions embed.
  const qobuzNav = (playerId, itemId, start = 0, count = 200, extra = []) =>
    request(playerId, ["qobuz", "items", start, count, "item_id:" + itemId, "menu:1", ...extra]);

  // ---- streaming-service availability -------------------------------------
  // Three states have to be told apart, and no single command reports all
  // three:
  //   * plugin ABSENT/disabled — the `<tag> items` verb was never registered,
  //     so LMS logs "request not dispatchable" and CLOSES THE SOCKET without
  //     replying. That surfaces here as a rejected rpc, not an error payload.
  //   * present but LOGGED OUT — the plugin answers with a credentials prompt.
  //     Under menu:1 XMLBrowser hoists a `type:"textarea"` row out of the list,
  //     so the reply is count:0 with the message in `window.textarea`.
  //   * usable — a real root menu (Search, Favorites, …).
  // So: `can <tag> items ?` first (player-free, cheap, and documented as "is
  // this command available"), then one root fetch to separate logged-out from
  // usable.
  // true / false / null. NULL means the server didn't answer the question —
  // `can` is old and universal, but a server that doesn't report `_can` must
  // not have its plugins declared missing on that basis. The caller then falls
  // through to the root probe, which is authoritative anyway: an absent plugin
  // isn't dispatchable there either.
  async function serviceCan(tag) {
    try {
      const r = await request("", ["can", String(tag), "items", "?"]);
      if (!r || r._can === undefined || r._can === null) return null;
      return r._can === 1 || r._can === "1";
    } catch (e) { return null; }
  }

  /** { installed, usable, notice } for one service tag ("qobuz", "tidal", …).
   *  `playerId` is required for the second step — every `<tag> items` dispatch
   *  is needs-client=1. Without one we can only report `installed`, and say so
   *  rather than claiming the service works. */
  async function serviceStatus(tag, playerId) {
    const can = await serviceCan(tag);
    if (can === false) return { tag, installed: false, usable: false, notice: null };
    if (!playerId) {
      // Can't run the second step without a player. Report what `can` knew and
      // say why, rather than claiming a service works or doesn't.
      return { tag, installed: can === true, usable: false, notice: "No player connected" };
    }
    try {
      const r = await request(playerId, [String(tag), "items", 0, 20, "menu:1"]);
      const items = (r && r.item_loop) || [];
      // A credentials prompt: no real rows, message hoisted into window.textarea.
      const real = items.filter(it => it && Object.keys(it).length);
      const ta = r && r.window && r.window.textarea;
      if (!real.length) return { tag, installed: true, usable: false, notice: ta ? String(ta) : "Not signed in", empty: !ta };   // empty: no prompt either (lib/services.js)
      return { tag, installed: true, usable: true, notice: null };
    } catch (e) {
      // The root fetch is the authoritative probe: an absent plugin isn't
      // dispatchable, so LMS closes the socket and we land here. If `can` had
      // already said yes, the plugin is there but broken — either way it isn't
      // usable, and every button would otherwise 500.
      log.debug("service", tag, "probe failed:", e.message);
      return { tag, installed: can === true, usable: false, notice: e.message, failed: true };   // failed: no answer (lib/services.js)
    }
  }

  /** Streaming/app plugins the server has ENABLED, as [{ tag, name }].
   *  `apps` is itself unregistered when no app plugin is loaded, so a rejection
   *  means "none", not an error. Login state is NOT reflected here — neither
   *  the Qobuz nor the Tidal plugin declares a condition() — so this only
   *  enumerates; serviceStatus decides usability. */
  async function listApps() {
    try {
      const r = await request("", ["apps", 0, 200]);
      return ((r && r.appss_loop) || (r && r.apps_loop) || [])
        .map(it => ({ tag: String(it.cmd || "").trim(), name: String(it.name || it.cmd || "").trim() }))
        .filter(a => a.tag);
    } catch (e) { return []; }
  }


  async function qobuzSearchNode(playerId) {
    if (_qobuzSearchNode !== undefined) return _qobuzSearchNode;
    try {
      const r = await QOBUZ_ROOT(playerId);
      const node = (r.item_loop || []).find(it => it.type === "search" || /search/i.test(qLabel(it)));
      _qobuzSearchNode = node ? qobuzItemId(r.base, node) : null;
      log.debug("qobuz: search node item_id =", _qobuzSearchNode);
    } catch (e) { _qobuzSearchNode = null; }
    return _qobuzSearchNode;
  }

  // [{ title, artist, image, play:{cmd,params}, add:{cmd,params} }] for a term.
  async function qobuzSearchAlbums(playerId, term, count = 20) {
    term = String(term || "").trim();
    if (!playerId || !term) return [];
    const searchId = await qobuzSearchNode(playerId);
    if (!searchId) { log.debug("qobuz: no Search node found in root menu"); return []; }
    // Opening the Search node returns a "New search" INPUT prompt, not results —
    // its go action is a template carrying search:"__TAGGEDINPUT__". Substitute
    // the real query into that action and run it to get the actual results.
    let r = await qobuzNav(playerId, searchId, 0, count);
    let base = r.base, items = r.item_loop || [];
    const inputItem = (items || []).find(it => {
      const go = menuAction(base, it, "go");
      return go && go.params && typeof go.params.search === "string" && /TAGGEDINPUT/i.test(go.params.search);
    });
    if (inputItem) {
      const go = menuAction(base, inputItem, "go");
      const params = { ...go.params, search: term };
      delete params.menu;                                             // qobuzNav re-adds menu:1
      log.debug("qobuz search: running tagged-input search node", params.item_id, "for", JSON.stringify(term));
      r = await request(playerId, [...go.cmd, 0, count, ...paramArgs(params), "menu:1"]);
      base = r.base; items = r.item_loop || [];
    }
    log.debug("qobuz search '" + term + "': →", items.length, "items,",
      items.filter(isAlbumRow).length, "look like albums");
    // Qobuz search returns category sub-menus — for a text search these are
    // "Releases" (albums), "Artists", "Songs", "Playlists". If nothing here is
    // directly playable, descend into the albums category ("Releases"/"Albums",
    // or the row using the albums icon).
    if (items.length && !items.some(isAlbumRow)) {
      const cat = items.find(it => isAlbumCategory(it));
      const catId = cat && qobuzItemId(base, cat);
      if (catId) {
        log.debug("qobuz search: descending into category", JSON.stringify(qLabel(cat)), catId);
        const r2 = await qobuzNav(playerId, catId, 0, count);
        base = r2.base; items = r2.item_loop || [];
      } else {
        log.debug("qobuz search: no album rows and no album category — items were:",
          JSON.stringify(items.slice(0, 3).map(it => ({ label: qLabel(it), type: it.type }))));
      }
    }
    const parsed = items.filter(isAlbumRow).map(it => {
      const { title, artist } = qobuzTitleArtist(it);
      return {
        title, artist,
        image:  it.image || it.icon || it.artwork_url || null,
        play:   menuAction(base, it, "play"),
        add:    menuAction(base, it, "add"),
        favItemId: qobuzItemId(base, it),            // the album's browse node (for favourite toggle)
      };
    }).filter(a => a.play);                                            // must be playable
    if (items.length && !parsed.length) log.debug("qobuz search: rows present but none playable — check menu-action shape");
    return parsed;
  }

  // Generic browse of the Qobuz menu tree (root when itemId is null). Classifies
  // each row as a navigable NODE (category / genre / playlist folder) or a
  // playable ALBUM (a cover-art `type:playlist` row), so a native UI can walk
  // New Releases / Bestsellers / Genres / … and play or favourite from the leaves.
  async function qobuzBrowse(playerId, itemId, start = 0, count = 50) {
    if (!playerId) return { title: "", total: 0, items: [] };
    const r = itemId != null
      ? await qobuzNav(playerId, itemId, start, count)
      : await request(playerId, ["qobuz", "items", start, count, "menu:1"]);
    const base = r.base, rows = r.item_loop || [];
    const items = rows.map(it => {
      if (it.type === "search" || it.input) return null;               // the search-input node (search is separate)
      const isNode = it.addAction === "go" || it.type === "link";
      const play = menuAction(base, it, "play");
      if (!isNode && (it.type === "playlist" || it.type === "audio" || it.type === "track") && play) {
        const { title, artist } = qobuzTitleArtist(it);
        return { kind: "album", title, artist, image: it.image || it.icon || it.artwork_url || null,
          play, add: menuAction(base, it, "add"), favItemId: qobuzItemId(base, it) };
      }
      const nodeId = qobuzItemId(base, it);
      if (nodeId != null) return { kind: "node", item_id: nodeId, title: britishise(qLabel(it)), icon: it.icon || null };
      return null;
    }).filter(Boolean);
    return { title: britishise(r.title || ""), total: num(r.count) || items.length, start, items, notice: qobuzNotice(r) };
  }

  // Track listing + favourite state for one Qobuz album (descend into its menu
  // node). Rows that aren't the favourite toggle / a navigation node / a
  // play-all shortcut are treated as tracks.
  async function qobuzAlbumTracks(playerId, itemId) {
    if (!playerId || itemId == null) return { favorite: null, tracks: [] };
    const r = await qobuzNav(playerId, itemId, 0, 300);
    const base = r.base, rows = r.item_loop || [];
    const favRow = rows.find(it => FAV_RE.test(qLabel(it)));
    const favorite = favRow ? REMOVE_RE.test(qLabel(favRow)) : null;
    // A track row is a playable leaf: goAction/style "play"/"itemplay". Exclude
    // navigation children (Artist / Credits / favourite toggle) and the album's
    // metadata rows (Genre / Duration / … — type:text / action:none).
    const isTrack = (it) => {
      // Exclude everything that ISN'T a track: navigation children (Artist /
      // Credits / favourite toggle), the album's metadata rows (type:text /
      // action:none), and — the real "My Weekly Q" culprit — input / re-auth
      // prompts (type:search with an input field). Any remaining row with a
      // play action is a track (some albums' tracks set goAction:"play", others
      // only inherit base.actions.play, so we must accept the latter too).
      if (it.addAction === "go" || it.type === "link" || it.type === "text") return false;
      if (it.action === "none" || it.style === "itemNoAction") return false;
      if (it.input || it.type === "search") return false;
      if (FAV_RE.test(qLabel(it))) return false;
      return !!menuAction(base, it, "play");
    };
    const tracks = rows.filter(isTrack).map(it => {
      // Track labels are "Title\nArtist - Album". For an ALBUM the second line
      // is redundant (the header already names the artist), but this same
      // function lists a PLAYLIST's tracks too — and there every row has a
      // different artist, so dropping it would leave the listing anonymous.
      // Keep the artist and let the caller decide whether to show it.
      const label = qLabel(it);
      const [first, second] = label.split("\n");
      const artist = (second || "").split(" - ")[0].trim();
      return {
        title: (first || "").trim() || label,
        artist,
        duration: num(it.duration) || null,
        play: menuAction(base, it, "play"),
        add: menuAction(base, it, "add"),
      };
    }).filter(t => t.play);
    return { favorite, tracks, notice: qobuzNotice(r) };
  }

  const paramArgs = (params) => Object.entries(params || {}).map(([k, v]) => k + ":" + v);

  // Replay a captured menu action against a player: cmd + "key:value" params.
  async function qobuzRunAction(playerId, action) {
    if (!playerId) throw new Error("player required");
    if (!action || !Array.isArray(action.cmd)) throw new Error("no action");
    return request(playerId, [...action.cmd, ...paramArgs(action.params)]);
  }

  // ---- Qobuz favourites ----
  // The plugin exposes NO favourite CLI verb — favouriting is a menu-action
  // child inside an album's `QobuzGetTracks` menu ("Add/Remove favourite").
  // So to toggle we descend into the album (its captured `go` action), find the
  // favourite child, read its current state (an "Add…" item ⇒ not a favourite,
  // "Remove…" ⇒ already one) and invoke it only when a change is needed.
  // Read side: the user's favourite albums come from the root "Favorites" node.
  const FAV_RE = /favou?rite/i, REMOVE_RE = /remove|delete|unfavou?rite/i;

  // Toggle an album's Qobuz favourite state by descending into its browse node
  // (item_id), finding the Add/Remove-favourite child and invoking it only when
  // a change is needed. "Add…" child ⇒ not a favourite; "Remove…" ⇒ already one.
  async function qobuzAlbumFavoriteToggle(playerId, itemId, want) {
    if (!playerId) throw new Error("player required");
    if (itemId == null) throw new Error("no album item_id");
    const r = await qobuzNav(playerId, itemId, 0, 200);
    const base = r.base, items = r.item_loop || [];
    const fav = items.find(it => FAV_RE.test(qLabel(it)));
    if (!fav) throw new Error("no favourite action in album menu");
    const isFav = REMOVE_RE.test(qLabel(fav));
    if (isFav === !!want) return !!want;                     // already in the desired state
    const act = menuAction(base, fav, "go") || menuAction(base, fav, "do") || menuAction(base, fav, "play");
    if (!act) throw new Error("favourite action not runnable");
    await qobuzRunAction(playerId, act);
    return !!want;
  }

  // Every favourite album under the root "My Favorites" node (one "Albums" level down when present), each with its browse
  // node (item_id, to un-favourite it later). NULL when they couldn't all be read (item 58: a failed or part-way walk
  // answered [] — "none" — and every album in the account read as not in it, its heart turned to ⊕).
  async function qobuzFavoriteAlbums(playerId) {
    if (!playerId) return null;
    try {
      const root = await QOBUZ_ROOT(playerId);
      const favNode = (root.item_loop || []).find(it =>
        FAV_RE.test(qLabel(it)) && !/playlist|track|artist/i.test(qLabel(it)));
      const favId = favNode && qobuzItemId(root.base, favNode);
      if (!favId) return null; let node = favId, r = await qobuzNav(playerId, favId, 0, 500);   // no folder read: not "none"
      let items = r.item_loop || [];
      if (items.length && !items.some(isAlbumRow)) {   // Favorites may split into Albums/Artists/Tracks — descend into Albums
        const albCat = items.find(it => isAlbumCategory(it));
        node = albCat && qobuzItemId(r.base, albCat);
        if (node) { r = await qobuzNav(playerId, node, 0, 500); items = r.item_loop || []; }
      }   // then ALL of them, 500 at a time up to 5,000 (item 54: a big collection's later albums read as "not in Qobuz")
      for (let page = items; node && page.length && items.length < Math.min(Number(r.count) || 0, 5000);) { page = (await qobuzNav(playerId, node, items.length, 500)).item_loop || []; items = items.concat(page); }
      if (items.length < Math.min(Number(r.count) || 0, 5000)) { log.debug(`qobuz favourites: ${items.length} of ${r.count} read`); return null; }   // part-way: not the list
      const base = r.base;
      // Favourite album rows carry NO Qobuz album id — only a menu path and the
      // "Title\nArtist (Year)" label — so callers match by title+artist instead.
      return items.filter(isAlbumRow).map(it => {
        const { title, artist } = qobuzTitleArtist(it);
        return { title, artist, itemId: qobuzItemId(base, it) };
      }).filter(a => a.title && a.itemId);
    } catch (e) { log.debug("qobuz favourites walk failed:", e.message); return null; }
  }

  // Best-effort Qobuz album id from a menu row (used to match library extids).
  function qobuzAlbumId(it) {
    const cand = [it.id, it.album_id, it.params && it.params.item_id, it.url,
      it.actions && it.actions.play && it.actions.play.params && it.actions.play.params.item_id]
      .map(v => v == null ? "" : String(v));
    for (const c of cand) {
      const m = c.match(/(?:qobuz:(?:album:)?|album[:_]?)?(\d{4,})/);   // a long numeric id anywhere
      if (m) return m[1];
    }
    return null;
  }

  // action: play | pause | stop | next | prev | toggle
  async function transport(playerId, action) {
    switch (action) {
      case "play":   return request(playerId, ["play"]);
      case "pause":  return request(playerId, ["pause", "1"]);
      case "resume": return request(playerId, ["pause", "0"]);
      case "toggle": return request(playerId, ["pause"]);       // no arg = toggle
      case "stop":   return request(playerId, ["stop"]);
      case "next":   return request(playerId, ["playlist", "index", "+1"]);
      case "prev":   return request(playerId, ["playlist", "index", "-1"]);
      default: throw new Error("Unknown transport action: " + action);
    }
  }

  async function playIndex(playerId, index) {
    return request(playerId, ["playlist", "index", String(index)]);
  }

  // queue_item_id is the playlist index; deleting shifts later indices down, so
  // callers should re-fetch the queue afterwards.
  async function removeFromQueue(playerId, index) {
    return request(playerId, ["playlist", "delete", String(index)]);
  }

  async function seek(playerId, seconds) {
    return request(playerId, ["time", String(Math.max(0, Math.round(seconds)))]);
  }

  async function setVolume(playerId, vol) {
    return request(playerId, ["mixer", "volume", String(Math.max(0, Math.min(100, Math.round(vol))))]);
  }

  // Relative change, done atomically by LMS itself (`mixer volume +N` / `-N`),
  // so rapid presses accumulate correctly without a read-modify-write race.
  async function adjustVolume(playerId, delta) {
    const d = Math.round(delta);
    return request(playerId, ["mixer", "volume", (d >= 0 ? "+" : "") + d]);
  }

  async function setMute(playerId, muted) {
    return request(playerId, ["mixer", "muting", muted ? "1" : "0"]);
  }

  // ---- per-player settings primitives (native player-settings pane) ----

  // Queue MODES (not stored prefs): shuffle 0 off / 1 songs / 2 albums,
  // repeat 0 off / 1 one / 2 all. The "?" query form returns the current
  // value under _shuffle/_repeat.
  async function getPlayerModes(playerId) {
    const [sh, rp] = await Promise.all([
      request(playerId, ["playlist", "shuffle", "?"]),
      request(playerId, ["playlist", "repeat", "?"])
    ]);
    return { shuffle: num(sh._shuffle), repeat: num(rp._repeat) };
  }
  async function setShuffle(playerId, mode) {
    return request(playerId, ["playlist", "shuffle", String(mode)]);
  }
  async function setRepeat(playerId, mode) {
    return request(playerId, ["playlist", "repeat", String(mode)]);
  }

  // Player rename. READ via the `playername` pref (documented), falling back
  // to the `name ?` query; WRITE via the `name` CLI command (not a playerpref
  // set — the command also fires LMS's rename notification).
  async function getPlayerName(playerId) {
    const v = await getPlayerPref(playerId, "playername").catch(() => null);
    if (v) return v;
    const r = await request(playerId, ["name", "?"]);
    return r._value !== undefined ? r._value : null;
  }
  async function setPlayerName(playerId, name) {
    return request(playerId, ["name", String(name)]);
  }

  async function getPower(playerId) {
    const r = await request(playerId, ["power", "?"]);
    return r._power === 1 || r._power === "1";
  }
  async function setPower(playerId, on) {
    return request(playerId, ["power", on ? "1" : "0"]);
  }

  // Don't Stop The Music (bundled LMS plugin): the stock
  // `dontstopthemusicsetting` player query lists every registered provider
  // with its localized name + which is selected. Each item carries the
  // provider key at actions.do.cmd[2] ("0" = Disabled). Empty options =
  // the plugin is disabled on the server.
  async function dstmOptions(playerId) {
    const r = await request(playerId, ["dontstopthemusicsetting"]);
    const loop = r.item_loop || [];
    const options = [];
    let current = "0";
    for (const it of loop) {
      const cmd = it && it.actions && it.actions.do && it.actions.do.cmd;
      if (!Array.isArray(cmd) || cmd.length < 3) continue;
      const key = String(cmd[2]);
      options.push({ key, text: it.text || key });
      if (it.radio === 1 || it.radio === "1") current = key;
    }
    return { options, current };
  }
  async function setDstm(playerId, provider) {
    return request(playerId, ["playerpref", "plugin.dontstopthemusic:provider", String(provider || 0)]);
  }

  // Sync groups across the server: [{ members: [ids], names: [names] }].
  async function syncGroups() {
    const r = await request("", ["syncgroups", "?"]);
    const loop = r.syncgroups_loop || [];
    return loop.map((g) => ({
      members: String(g.sync_members || "").split(",").filter(Boolean),
      names:   String(g.sync_member_names || "").split(",").filter(Boolean)
    }));
  }

  // Move playback from one player to another by syncing then unsyncing, or by
  // transferring the playlist. LMS's closest primitive is playlist transfer via
  // save/load; the simplest robust move is to copy the queue and play index.
  // Left as a thin helper so callers can decide the policy.
  async function syncPlayers(masterId, slaveId) {
    return request(slaveId, ["sync", masterId]);
  }
  async function unsync(playerId) {
    return request(playerId, ["sync", "-"]);
  }

  // ---- preferences (server + per-player) for Material-skin-level settings ----

  async function getPref(name) {
    const r = await request("", ["pref", name, "?"]);
    return r._p2 !== undefined ? r._p2 : (r[name] !== undefined ? r[name] : null);
  }
  async function setPref(name, value) {
    return request("", ["pref", name, String(value)]);
  }
  // The "?" answer arrives under the positional key of the replaced token —
  // _p2 for the 3-token ["playerpref", name, "?"] form. _p3 kept as a
  // fallback for the namespaced 4-token form some LMS versions echo.
  async function getPlayerPref(playerId, name) {
    const r = await request(playerId, ["playerpref", name, "?"]);
    if (r._p2 !== undefined) return r._p2;
    if (r._p3 !== undefined) return r._p3;
    return r[name] !== undefined ? r[name] : null;
  }
  async function setPlayerPref(playerId, name, value) {
    return request(playerId, ["playerpref", name, String(value)]);
  }

  async function rescan(mode) {
    return request("", mode ? ["rescan", mode] : ["rescan"]);
  }

  // ---- artwork ----

  // Full HTTP URL for an album/track cover at a given square size. Callers that
  // proxy this add auth if needed; the URL form is LMS's resized-cover route.
  // "url-<base64url>" keys (remote artwork_url from online-library rows — see
  // coverKey) are served through LMS's imageproxy instead, which fetches,
  // caches and resizes the remote image:
  //   /imageproxy/<uri-escaped-url>/image_<W>x<H>_<mode>.jpg
  // (Slim::Web::ImageProxy::proxiedImage). Mode `o` scales to the width.
  function artworkUrl(coverId, size = 300) {
    const s = Math.max(32, Math.min(2000, Math.round(size)));
    const id = String(coverId || "unknown");
    if (id.startsWith("url-")) {
      let remote = "";
      try { remote = Buffer.from(id.slice(4), "base64url").toString("utf8"); } catch (e) { /* fall through */ }
      if (remote) {
        return `http://${cfg.host}:${cfg.port}/imageproxy/${encodeURIComponent(remote)}/image_${s}x${s}_o.jpg`;
      }
    }
    return `http://${cfg.host}:${cfg.port}/music/${id}/cover_${s}x${s}_o.jpg`;
  }

  // Reachability probe — resolves true if the server answers serverstatus.
  async function ping() {
    try { await serverStatus(); return true; }
    catch (e) { return false; }
  }

  return {
    cfg,
    request,
    serverStatus, ping,
    countAlbums, listAlbums, albumAddedTimes, searchAlbums, searchArtists, albumTracks, genres,
    players, playerStatus, queue,
    getPlayerModes, setShuffle, setRepeat, getPlayerName, setPlayerName,
    getPower, setPower, syncGroups, dstmOptions, setDstm,
    playAlbum, playTracks, transport, playIndex, removeFromQueue, seek, setVolume, adjustVolume, setMute,
    syncPlayers, unsync,
    getPref, setPref, getPlayerPref, setPlayerPref, rescan,
    artworkUrl,
    playlists, playlistTracks, playlistArt, playlistCreate, playlistDelete, playlistRename,
    playlistFolderSet, forgetPlaylistFolder,
    playlistAddTrack, playlistRemoveIndex, playPlaylist,
    serviceStatus, serviceCan, listApps, qobuzSearchAlbums, qobuzRunAction, qobuzBrowse, qobuzAlbumTracks,
    qobuzFavoriteAlbums, qobuzAlbumFavoriteToggle,
    favouriteUrls, favouritesAdd, favouritesRemove
  };
}

// ---------------------------------------------------------------------------
// UDP auto-discovery (best-effort). LMS answers a discovery datagram on UDP
// 3483 with TLV fields; we read the JSON (web/CLI port) and the responder's IP.
// A configured host always wins; discovery is the fallback for zero-config.
// ---------------------------------------------------------------------------
function discover({ timeoutMs = 2500 } = {}) {
  return new Promise((resolve) => {
    const socket = dgram.createSocket("udp4");
    // 'e' = extended discovery request; ask for the JSON (web) port + name.
    // Each tag is 4 bytes followed by a 1-byte length (0 = "please send it").
    const tags = ["NAME", "JSON", "VERS", "IPAD"];
    const parts = [Buffer.from("e")];
    for (const t of tags) parts.push(Buffer.from(t), Buffer.from([0]));
    const query = Buffer.concat(parts);

    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      try { socket.close(); } catch (e) { /* already closed */ }
      resolve(val);
    };

    socket.on("error", () => finish(null));
    socket.on("message", (msg, rinfo) => {
      // Reply starts with 'E'; then repeating [4-byte tag][1-byte len][value].
      if (!msg || msg[0] !== 0x45 /* 'E' */) return;
      const fields = {};
      let i = 1;
      while (i + 5 <= msg.length) {
        const tag = msg.toString("ascii", i, i + 4);
        const len = msg[i + 4];
        const val = msg.toString("utf8", i + 5, i + 5 + len);
        fields[tag] = val;
        i += 5 + len;
      }
      finish({
        host: rinfo.address,
        port: Number(fields.JSON) || 9000,
        name: fields.NAME || null,
        version: fields.VERS || null
      });
    });

    socket.bind(() => {
      try {
        socket.setBroadcast(true);
        socket.send(query, 0, query.length, 3483, "255.255.255.255");
      } catch (e) { finish(null); }
    });

    setTimeout(() => finish(null), timeoutMs);
  });
}

module.exports = { createLms, discover, favouriteUrl, _internal: { albumRecord, trackRecord, playerRecord, statusState, nowPlayingTrack, coverKey, decodeUrlLoose } };
