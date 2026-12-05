# CLAUDE.md — working rules for this repo

Mallard (the project was MusicD LMS Remote: the repository, the Docker image and
`/api/status`'s `app` id keep that name): a music-discovery PWA + wall display for Lyrion Music
Server (LMS). Node/Express backend (`index.js`) talks to LMS over JSON-RPC
(`lib/lms.js`); the frontend is a no-build vanilla PWA (`public/`). Mallard
(`android/`) is the native Android remote for it; the web page is the remote
for iOS devices, installed as a PWA. See the Layout section of README.md.

The rules below are Mandarin's (meltface-80/Mandarin `CLAUDE.md`, owner
decision), adapted to this repo. Keep the habits, avoid bloat: no accidental
tags, no automatic releases, no cluttered history.

## 1. Branches: `main` is production, `dev` is integration

- **`main`** is what installs run. Nothing is committed to it directly; it
  moves only when the OWNER merges `dev` into it (protected by a ruleset, as
  is `dev`).
- **`dev`** is where finished work lands for the owner to test. Every change
  reaches it through a pull request.
- A work branch is cut from `dev` and targets `dev`. In a Claude Code cloud
  session that is the session's designated branch: restart it from
  `origin/dev` after each merge (`git checkout -B <branch> origin/dev`) —
  never stack onto merged history. One `bug-list.md` item per pull request.
- After a release, `main` is merged back into `dev` with a MERGE commit (not
  a squash) so dev's history carries the release tag — `tools/test-version.js`
  counts from it.

## 2. Tags and releases: only when asked

- **Never auto-tag.** No workflow, hook or script creates a tag or GitHub
  release on an ordinary commit or merge. `release.yml` runs only on a pushed
  `v*.*.*` tag or Run workflow, refuses a tag that isn't the commit's own
  `package.json` version, and waits for CI to pass on that commit
  (`.github/wait-for-ci.sh`).
- The release publishes the GitHub release (notes = that version's
  CHANGELOG.md section, headed What's new / What's changed / What's fixed,
  short). NO DOCKER IMAGE (owner, 2 Dec: Docker is gone; the server retired with
  v1.0.90). RELEASES ARE NUMBERED AS THE PLUGIN (owner, 2 Dec: "Why v1.0.91"):
  the bump sets package.json to install.xml's version (v1.5.26 first).
  LATEST IS THE OWNER'S CALL: Run workflow leaves the release unmarked; the
  owner marks it (Run workflow again with "latest" ticked). The in-app updater reads `releases/latest` FIRST, so a
  version on `main` is invisible to every install until it is marked — if the
  workflow fails, fix it and re-run it.
  MARKING LATEST RELEASES THE REST (owner, 4 Dec: versions change only when marked Latest): that run starts
  `pages.yml` (the website: main's pages, but `docs/helper` — Lyrion's plugin repository — from the Latest release's
  TAG and its version texts written to Latest's numbers; also run by a push to main that changes docs/, so a
  correction goes live at once, owner 4 Dec) and `mallard.yml` "stable" (the app's release), so neither moves before it.
  Pages' Source must be "GitHub Actions". README's versions are badges of the Latest releases; `docs/site.js` says the
  site's from GitHub again (`data-latest`, What's new sections newer than Latest hidden).
- **Test builds are not releases.** Every push to `dev` (after CI passes)
  publishes Mallard's `mallard-test.apk` on the rolling `mallard-test`
  PRE-release (`mallard.yml`, `0.7.6-tN`, N ONE UP from the last published:
  `.github/mallard-test-number.sh`) and, when the plugin changed, a TEST BUILD
  of the plugin's next release, `1.6.67tN`, on `mallard-helper-test`
  (`helper-test.yml`; owner, 5 Dec: no release numbers burnt on tests).
  Neither is ever "latest". No Docker image is built any more (owner, 2 Dec).

## 3. Commits and pull requests

- **Squash and merge** into `dev`: one cohesive commit per item, not the
  "fix typo" trail. (The merge-back of `main` is the one exception, above.)
- Commit messages and PR descriptions say *what* and *why*, no chatter.
- Open the PR into `dev` and merge it yourself once it is green; don't wait
  to be asked. Never push straight to `main` or `dev`.

## 4. Work goes to `dev`; a version bump only when the owner says

1. Each bug or feature is an item in `bug-list.md`, worked on its own branch.
2. Tested (`npm run check` green, each new test seen failing once, and the
   end-to-end check below), it goes into `dev` by a pull request you open and
   merge yourself. **No version change on these merges**: what each changes
   goes in CHANGELOG.md under `## Unreleased`.
3. The owner updates from `dev`. After every merge, tell them how, with both
   links:
   - the plugin (when it changed): Lyrion's test repository
     https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-helper-test/repo.xml,
     and which version it is;
   - Mallard: https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-test/mallard-test.apk
     (page: https://github.com/meltface-80/MusicD-LMS-Remote/releases/tag/mallard-test).
   Check that both workflows actually published before saying so.
4. When the owner says to bump: on one branch into `dev`, the version
   everywhere it is shown (`package.json`; Mallard `versionName` and
   `mallardBase` in `android/app/build.gradle.kts`, its notes under
   `## Mallard v<version>` in CHANGELOG.md), `## Unreleased` renamed
   to the version, and README + the Pages site (`docs/*.html`, the `data-latest`
   texts and a What's new section with `data-plugin`/`data-app`) brought fully up to
   date, so a single merge of `dev` to `main` brings everything up to date. The owner merges
   `dev` to `main`; then you run the Release workflow for that version, UNMARKED. The owner
   marks it Latest, which publishes the website and Mallard's release (§2).
   The version is the PLUGIN's (install.xml), not v1.0.x (owner, 2 Dec).
5. Mark a `bug-list.md` item Fixed only when the owner says so.

## 5. Quality gates (machine-enforced)

- **`npm run check` is green before every push**: the gates (`npm run
  gates`: file length, `@ts-check` + `tsc`, ESLint) and the whole suite. The
  pre-commit hook (`.githooks/`, enabled by the SessionStart hook in
  `.claude/settings.json`) runs the gates; CI (`ci.yml`) runs all of it on
  every push and PR, and the release waits for it. Never
  `--no-verify`, never a hook or workflow edit that skips a gate. First run in
  a fresh checkout: `npm install && npm run tools`.
- **Baselines only shrink.** A file in `tools/quality/allowance.json`, or
  under `exempt` in `tools/quality/policy.json`, is never grown: what a change
  needs goes in a new module under 400 lines (500 is the cap, 800 for tests),
  or the file is split first. `index.js` is the main offender — move routes
  out into `lib/` modules (as `lib/onlinelib.js` does) rather than adding to
  it. Never raise a length entry, add a lint suppression or `eslint-disable`,
  or add a module to `tools/quality/ts-baseline.json` to get green; if it
  seems necessary, ask first. Baselines are written by their tools (`node
  tools/quality/file-length.js accept <file>`, `npm run lint:prune`), never
  by hand.
- **Never loosen a rule to get green.** A lint rule a file breaks on purpose
  is turned off for that file in `tools/lint/eslint.config.js`, with the
  reason beside it. A test is never skipped, disabled or loosened; find the
  cause.
- **Every new server module opens with `// @ts-check`** and carries JSDoc on
  what it exports. A listed module touched for a change gains the pragma and
  leaves the list.
- **A test proves something:** break the code once and watch it fail before
  trusting it. New `lib/*.test.js` files are added to `npm test`.
- **End to end:** anything touching server or frontend behaviour is run
  against a fake LMS JSON-RPC server (spawn `index.js` with
  `LMS_HOST`/`LMS_PORT` pointed at a mock; drive the UI with Playwright —
  Chromium is at `/opt/pw-browsers/chromium`). Never leave a `data/`
  directory behind.
- **Use agent workers** to research/map the codebase (and the web, where
  sources need verifying) before implementing; implement in the main session
  — don't have several agents edit the same files.
- **This file shrinks as the tools take over.** A rule a tool can check moves
  out of here and into a gate.

## 6. iOS display geometry

**Never let the iOS display geometry regress.** `lib/safearea.test.js`
   runs in `npm test` and must stay green: the modal family
   (`.modal-close`, `.modal-share`, `.modal-edit`, `.modal-fav`,
   `.modal.np-mode .modal-home`, `.modal.np-mode .modal-body`,
   `.modal-body`'s top padding) must **never** carry
   `env(safe-area-inset-top)`, and `.topbar` / `.menu-drawer` / the bottom
   reserves must always keep theirs. Four releases (v1.0.69, .70, .75, .76)
   shipped fixes that measured GREEN in every harness and all failed on the
   owner's phone, because **no harness here can see this**: headless Chromium
   has no notch, so every inset resolves to 0 and a rule that wrongly carries
   one is indistinguishable from one that does not.
   THE RULES, in order:
   - If that test fails, the change is wrong. Don't "fix" the test.
   - Adding a safe-area inset pushes content OUT of the safe area. If a report
     says a screen should be *overlaying* / *covering* the safe zone, the
     answer is to REMOVE an inset, not add one. That misreading is exactly
     what caused this.
   - When a display bug only shows on the owner's device, **do not theorise
     about iOS** — find the last version that looked right and diff it. The
     Roon build is the reference and **v1.6.50** is the last good one:
     `git -C /workspace/musicd-remote show v1.6.50:public/style.css`
     (`add_repo meltface-80/MusicD-Remote`, then
     `git fetch --depth 1 origin tag v1.6.50` on a shallow clone). Two
     commands, and they would have ended this in one pass instead of five.
   - Don't reach for viewport-unit arithmetic, `dvh` juggling, panel-height
     overrides or a `visualViewport` runtime shim. All four were tried and all
     four were reasoning about a symptom from geometry that was already
     correct. Any new fixed/pinned element still needs an assertion in
     `e2e-v69-safearea.js`, which substitutes real iPhone insets so geometry
     can be measured — but it can only catch a rule that moves, never one that
     shouldn't have.

## Mallard (android/)

- `android/` is **Mallard**, the native Android remote for this server. It is a
  port of Mandarin Remote's Compose app (meltface-80/Mandarin `android/`), with
  everything Mandarin-only removed: downloads, editor and sign-in (Tailscale,
  phone playback, the Shelf and the USB DAC came back later, as below). Package `com.musicd.mallard`; `:core`
  is pure Kotlin/JVM (API client, models, view logic) and `:app` is Compose.
- **Look and Settings**: the look is Mandarin's (Palette, Manrope and Young
  Serif). The Settings LAYOUT is this server's page (owner decision), in
  Mandarin's colours: `SettingsLists.HOME` mirrors index.html's
  settings-nav order.
- **Builds in this sandbox**: `:core` builds and tests locally with plain
  Gradle (Kotlin plugin from the plugin portal plus Maven Central). Google
  Maven and dl.google.com are blocked here, so `:app` compiles only in CI
  (`.github/workflows/mallard.yml`). Pushes to `dev` publish the APK on the
  rolling `mallard-test` PRE-release, which never counts as "latest" for the
  server's updater.
- **API rules from this file that Mallard follows** (`ServerClient.kt`):
  - Track identity is album offset plus place. `/api/album` now also sends
    `offset` and each track's `track_id`, which is its place, plus
    `length`/`tracknum`/`disc`.
  - Transport modes are sent as concrete values to
    `/api/lms/player/:id/mode`.
  - Player ids are always passed explicitly.
  - `/api/zone-state` is polled ADAPTIVELY at 2 s/6 s, never long-polled,
    and Mandarin's `wait_for` is gone.
  - `/api/status` now names itself (`app`, `version`) so Mallard's Wi-Fi
    sweep can recognise it.
- **Duplicated logic that must stay in step**:
  - `FavouriteKey.kt` is a THIRD copy of `keyFor()` (after lib/favourites.js
    and app.js); `FavouriteKeyTest` carries the server's cases. The plugin's
    `Favourites.pm` is the FOURTH (lib/plugin-parity.test.js holds it).
  - `Artists.kt` is a third copy of the artist split (ANY_SPLIT_RE /
    ARTIST_SPLIT_RE).
  - Classical works (item 131): `lib/works.js` = `Works.pm` (lib/works.test.js runs both); the drawing and its
    per-disc numbering are web `album-works.js` and core `AlbumWorks.kt` (AlbumWorksTest, the same album).
  - Change one copy, change all of them.
  - The SHARE CARD is drawn twice, from one layout: `public/sharecard-layout.js`
    (+ `sharecard.js`, `share-sheet.js`) and Mallard's `ShareCard.kt`
    (`CardLayout`, + `ShareCardPainter.kt`, `ShareSheet.kt`). The owner rule is
    that the two apps' cards are the same picture: `lib/sharecard.test.js` and
    `ShareCardTest.kt` run the same cases with the same stand-in font, so a
    number changed in one copy alone fails a suite. Whether the card carries the
    review is the server's ONE switch (`lib/sharecardprefs.js`, extras `card.review`).
- **USB DAC** (owner request, as Mandarin): Mandarin's own USB Audio Class
  driver, ported PCM-only — `src/main/cpp/usb_jni.cc` (its JNI names
  `Java_com_musicd_mallard_*`; built by CMake with NDK 27.2.12479018, which
  `mallard.yml` installs; arm64 AND armeabi-v7a, item 213: Fire TV Sticks are 32-bit; `libmusicdnet.so` is arm64's alone), `UsbDac.kt`
  (find, permission, descriptors), `UsbDriver.kt` (the stream, the DAC's clock
  and volume), `UsbAudioSink.kt` under `WordsSink.kt` (Mandarin's DspSink
  without the DSP: each sample's own left-justified word, `PcmWords`) in
  `PhoneStreamService`'s player. It plays only the phone's own stream away from
  home; the screens at home are a remote and play nothing. Settings → Away from
  home → USB DAC. Pulled out mid-song, the sound STOPS rather than move to the
  loudspeaker. Keep `PcmWords`/`UsbGain` in step with Mandarin's.
- **Opus 24/48** (owner rule): Mallard decodes Opus with its OWN libopus
  (Media3's `decoder_opus` in `src/main/java/androidx/media3/decoder/opus`,
  `opus_jni.cc`, libopus 1.5.2 SHA-pinned in CMakeLists, fetched ahead by
  `mallard.yml`) because Android's decoder gives 16-bit; the renderers prefer
  extensions. Keep the proguard keeps (`SimpleDecoderOutputBuffer` is called
  back by name from native code). The server encodes from `-sample_fmt flt`.
- **Music on device** (owner, item 47; Mandarin's): `LocalMusic` reads ONE folder chosen with the document picker (its
  persisted read grant; no storage permission), keeps local-music.json + local-art/, keys albums with core
  `PhoneAlbumKeys`; core `PhoneMusic` makes its tiles (offsets -1, -2… — `HomeKept.phoneKey` turns a tile back into its
  key) and its page. It PLAYS on PhoneStreamService's one player in LOCAL MODE (`ACTION_PLAY_PHONE`, `LocalNow`): the
  relay (PhoneRelay) ignores the player and Lyrion's pause/resume/stop while local, and a FRESH add from Lyrion (asked
  to play to this phone again) ends local mode — Mandarin's rule. Lyrion's player for this phone is paused first.
  Lyrion is never told of these tracks: the mini player (`LocalMini`) and the lock screen's buttons follow LocalNow.
  DOWNLOADS (owner, item 172): a library album's files (never a service's) fetched by `DownloadService` through the
  plugin's /api/phone/list + /api/phone/file (original or Opus) into "Mallard Downloads" in that folder (LocalMusic skips
  it), each album's folder holding album.json (the server's page, read back if the index is lost); `PhoneDownloads`, core
  `Downloads` (keys "dl:<id>", covers "dl-<id>", tiles from `Downloads.BASE` down); Home row "downloads".
- **Android Auto** (owner, item 36): `CarService`, a FRAMEWORK MediaBrowserService (no media3-session), its lists core
  `CarShelf` (Random albums, Smart Picks; ids "al:<offset>" / "pk:{the pick}": the id carries the pick, never memory — item 189), covers sent as bitmaps (the car can't reach the
  server). Its session is NowPlayingService's (`token`), which follows this phone's player while it runs and is held up
  while the car is connected (`CarPlay.held`); a tap (`onPlayFromMediaId`) makes This phone the room, then plays there.
- **Versioning**: Mallard has its own `versionName`/`versionCode` in
  `android/app/build.gradle.kts`, separate from the server's
  `package.json`. `versionCode` is `mallardBase*1000 + N` for test build N
  (`MALLARD_TEST_BUILD`, one up from the published mallard-test build, stamped by CI on dev; never the run number) and
  `+999` for a release, so every published build installs over the last.
- **Mallard updates itself** (owner request, as Mandarin's app does):
  `AppUpdate.kt` reads `mallard.json` ({version, code, url, sha256, notes})
  from `releases/download/<tag>/`, offers it on Home (Mandarin's `up_icon`
  banner, Update Now / Not Now — Not Now hides it 24 h, core HomeToasts) and in Settings → System, and Update Now hands
  the APK to ANDROID'S DOWNLOAD SERVICE (owner, 1 Dec, "method b": DownloadManager into the SHARED Downloads folder, never Mallard's own folder, which Android's Downloads and installer
  cannot open (0.6.0-t450: tapping the notification only dismissed it); before Android 10 the browser; ONE
  copy, SHA-256 checked when done, then Android's Downloads OPENED IN FRONT of Mallard (`AppUpdate.show`, at once or on
  the next resume) where a tap installs it, or from its "downloaded" notification; the browser only as fallback).
  MALLARD NEVER INSTALLS AN APK ITSELF: no `REQUEST_INSTALL_PACKAGES`, no download-then-
  launch-the-installer (Mandarin and Rouen do: in-app download, FileProvider, ACTION_VIEW — their install history
  vouches for them). 0.2.0-t32 to t41 did, as Mandarin does, and Play
  Protect blocked every one as "Harmful app" — even signed with the owner's
  private key: a new sideloaded app with no install history that fetches and
  installs APKs is what its dropper model blocks (Mandarin's history vouches
  for Mandarin; Mallard has none). Don't add the permission back. Core's `MallardRelease.kt` decides:
  newer means a higher versionCode; a release build follows `mallard-latest`,
  a test build that AND `mallard-test`; the APK's url must be one of this
  repository's `mallard-*` releases. RULES THAT KEEP IT SAFE:
  - every Mallard release is a PRE-release, never "latest", and no Mallard tag
    starts with `v` — `releases/latest` and `v*` tags are the SERVER's, and
    `lib/updater.js` would offer a Mallard release to every server install;
  - NOTHING PUBLISHED IS EVER SIGNED WITH THE COMMITTED DEBUG KEY (Mandarin's
    rule). It is public, so an app signed with it that asks to install
    updates is indistinguishable from malware: Play Protect blocked 0.2.0-t32
    as "harmful". `mallard.yml` signs with the owner's private key —
    `MALLARD_KEYSTORE_*` secrets, else Mandarin's `MUSICD_KEYSTORE_*` (alias
    `musicd`), one key for all the owner's apps — and FAILS rather than
    publish without one. Only a pull request's build may use the debug key;
    test and release builds share the one private key, or Android refuses
    the update;
  - a Mallard release is cut when the owner marks the server release Latest: release.yml runs `mallard.yml`
    from main with "stable" (by hand only if it warns that main moved on; it publishes `mallard-v<version>` and
    refreshes `mallard-latest`). Once dev→main is merged, the next PR raises `mallardBase` and
    `versionName` to the next version, or dev's test builds (base*1000+N)
    would sit below the release's code and could never install over it.

## Plugins ("apps"), the generic engine

- **MPP = Mallard Plugin Proxy** (owner's name): everything this server does to present LMS plugins in the apps — the
  generic engine (`lib/apps.js`), the settings-page proxy and its styling (`lmsProxy`, `public/lms-embed.css`), and the
  per-plugin native pieces (`lib/listenlater.js`). THE PLUGINS THEMSELVES ARE NEVER TOUCHED (owner rule): no files
  written into them, only their own commands and pages used as they are.
  THE ONE EXCEPTION, LISTEN LATER, IS BUILT IN (owner, 3 Dec, item 130): an MIT copy of SimonArnold002's plugin in
  `lms-plugin/MallardHelper/ListenLater/` (its LICENSE kept), packages renamed `Plugins::MallardHelper::ListenLater::`,
  nothing else changed but `MALLARD`-marked lines (Perl 5.10: no s///r; `_pluginDataFor` says what its install.xml did).
  `Later.pm` starts it ONLY while the original isn't enabled (same commands, same `<cachedir>/listenlater.db`, same
  prefs, so a list carries over); its strings are appended to strings.txt, its HTML under HTML/EN/plugins/ListenLater.
  `LaterCovers.pm` fills a saved album's empty artwork (library cover, service cover by id, or by title+artist search,
  saving the found `album_id`; never another year) — latercovers.t. Keep the copy as it is; changes go in Mallard's files.

- `lib/apps.js` with `/api/apps`, `/api/apps/browse`, `/api/apps/act` and
  `/api/apps/search` browses EVERY LMS plugin's XMLBrowser menus, with no
  per-plugin code. Owner decision: Mallard supports all plugins.
- The CLIENT HOLDS ONLY OPAQUE TOKENS. Each row's actions are built
  server-side with Material's merge rule (`browseBuildCommand`):
  - action params first, then `commonParams`, then `item[itemsParams]`;
  - first writer wins, empty values and touchToPlay are dropped, then
    `base.parentParams`;
  - row params are used ONLY when the action names them via `itemsParams`.

  The older `lms.js menuAction()` differs on both counts and is left alone
  for Qobuz.
- **Tokens:**
  - They expire after 30 minutes, under LMS's own 3600 s menu-session cache.
    Item ids are positions in a cached feed tree, so nothing is a durable
    bookmark except `presetParams.favorites_url`, passed through as `url`.
  - The engine is rebuilt (dropping every token) when `state.lms` changes,
    NOT on `refreshConnection()`, which runs every 2.5 s.
- **Allowlist** (`allowedCommand`): only app tags LMS advertised, which may
  use any verb of their own, and their own `<tag>_…` commands (TIDAL's rows play through `tidal_browse`, ⋯ through
  `tidal_info`, favourite through `tidal_action`), or STANDARD info/favourites menus with a known
  verb. An undispatchable verb makes LMS CLOSE THE SOCKET; the engine never
  guesses, and maps that close to 503 `{unavailable:true}`.
- Both apps draw it: Mallard's Apps and Radio screens, and the web app's
  `public/apps-browser.js` ("Apps" — ONE side-menu row with Apps |
  Radio tabs, because the menu's height budget on a small phone has no room
  for two; Radio, tab or Mallard's row, only while Lyrion lists radio). The page holds only tokens; ▶ plays, ⋯ is the app's one dropdown
  (`window.__openOptionsMenu`) with Play next / Add to queue / More.
- `myapps items` is asked WITH a player, so each plugin's `condition()`
  applies. Without a player it falls back to `apps 0 200 menu:1`. Radio comes
  from `radios 0 200 menu:radio`.
- **A plugin's own verbs, natively**: Listen Later (SimonArnold002) registers `listenlater add|move|remove` (no
  player); `lib/listenlater.js` sends `add` for an album page's ⋯ rows (web `listen-later.js` via app.js's
  `window.__albumMenuExtras`, Mallard core `ListenLater.kt`), shown only while `can listenlater add ?` says 1.
  A saved album row the MPP recognises (`albumFinder`: a streaming release by its extid, a library one by its
  "Artist – Album (Year)" label through `findRecordByName`) carries `album`/`album_offset`, so a tap opens the app's
  own album page; a row's More always answers a MENU (`act.menu`, whatever its command's last word), and a context
  menu's plain `do` row is kind `do` (tap runs it, then `nextWindow` — Listen Later's Move/Remove say "parent").
  Its top menu's headers become FOLDERS (`folders`, the engine's `reshape` hook): known by PLACE (Listen Later, Wish
  List, Played; the names are translated), a folder's index rides as `mpp_section` and is never sent to LMS.
- **Plugins as the app's own screens** (`lib/appalbums.js`, owner): a menu that is mostly albums/playlists with REAL
  covers is layout `albums` — the Library's tiles and wall columns in both apps (tracks, `type:"audio"`, and rows wearing
  the plugin's icons stay lists); a `type:"playlist"` row with a go is `album_page` and opens the album page: the
  library's own when `serviceAlbumFinder` (favourites url → extid, else "Album\nArtist (Year)" names through
  `findRecordByName`) knows it, else the same layout filled from the plugin (web `app-album.js` through the modal's token
  mode, `album.app`; Mallard `AppAlbumPage.kt`). A row whose picture is a plugin's own file (`glyphPath`: not
  `/music/…`, not an image proxy) is `glyph`: both apps turn it into a mask and paint it brass (web `glyph.js`, core
  `Glyph.kt`, one rule and one test table). A tile's edge is looked for a few pixels IN (LMS's own menu tiles sit 8px
  inside a clear margin, and read as "a shape on nothing" they painted solid squares), only as a near-whole ring. `dressRows` never reads a REVIEW_TEXT_TAGS plugin's second line.
- **Listening History** (`lib/listeninghistory.js`; the per-plugin hooks are gathered in `lib/mpphooks.js`): an album
  row (`playlist`) or a release (`link`, "Album\nArtist" — XMLBrowser sends line1+"\n"+line2) finds the library album by
  `extid` (TIDAL's `tidal:` AND `wimp:`), else its names; entry lists stay LISTS (albums and tracks mix), releases are
  the album grid; its plugin icon is never a cover. EVERY MPP NAME MATCH GOES THROUGH `findAlbumByName` (lib/browse.js, Browse.pm): a row that names an artist is that
  artist's album or none — `findRecordByName`'s "the one album with that title" is for Lyrion's own rows only (owner, 1 Dec:
  Listen Later's "DJ Plead – Please" showed as Pet Shop Boys' Please). A row whose `go` says nextWindow refresh/parent RUNS and redraws
  (`RUN_THEN` in lib/apps.js — its sort row, Pitchfork Reviews' year sort), never opens an empty page. Its item ids are
  PLACES and shift with every new play: the apps re-read lists on each visit. Its Home shelf (`LHHome`) is Material's.
  Its `menu => 'radios'` does NOT put it under Radio: OPMLBased forces every `is_app` into the apps menu.
- **Pitchfork Reviews** (`lib/pitchforkreviews.js`): a review row is "Artist - Album" over "Score 8.4/10 · date · genre
  - CAPSULE". Its label is CUT to the first line before the engine sees it, and the ONLY thing read from the second is
  the score at its very start (`SCORE`, one translated word then N.N/10, anchored) — so the tile is album, artist ·
  score. A review PAGE's title is the opening row's whole label (Lyrion's): quiet keeps its first line, drops window.textarea
  (item 72). The engine's REVIEW_TEXT_TAGS guard stays as the second wall; `lib/pitchforkreviews.test.js` proves no text
  leaves even with one wall down. Lists are read WHOLE (500): the withheld text rows would otherwise leave LMS's count
  promising rows ("More (3 of 5)"). Names come from favorites_url's &a=/&al= (an artist may contain " - ").
  THE SIDE MENU'S PITCHFORK, QOBUZ AND TIDAL ARE THEIR PLUGINS' PAGES (owner): web `apps-browser.js` `standIn` catches
  the row's click first (capture) and opens the plugin straight (`openApp`, Back from its top closes), else lets the click
  through to the built-in screen (Pitchfork's; the native Qobuz browser, which Mallard's Search still opens); Mallard reads
  the app list with the menu (`MenuStandIns`, core `AppList.app`; a list older than 25 min isn't used: tokens live 30).
  Qobuz's rows carry no url, so `withService` (lib/appalbums.js) names an album page's service for /api/streaming/library.
- **ListenBrainz Fresh Releases** (`lib/listenbrainzfresh.js`): a release is "Artist – Album (Year)" (EN DASH) over
  "Type · Family (subs)  ★★★", a `link` to the plugin's own page (its streaming matches); a list of them is read WHOLE,
  its week dividers and "Options" header dropped (the count is what is shown), the tile "album / artist · kind". The
  library album is found by the MusicBrainz RELEASE id in its cover url (`/release/<mbid>/`, against records' `mbid`,
  LMS tag M) before the names. A release the library lacks is `release` (item 192): a tap reads its page and opens the FIRST
  streaming match (the plugin's service order) as the album page — web `__openRelease`, core `AppRow.firstMatch` — its page
  only when none; that page's prose rows lose the plugin's HTML (`plainText`). Its top menu's headers (text rows wearing its logo) become FOLDERS, as Listen Later's (`mpp_section`). Home's ListenBrainz For You row (`lib/lbforyou.js`) walks the plugin's OWN For You list through
  the engine (tokens kept, a release the library lacks opens its first match), never `LBFForYou` (Material's shelf). Its top tiles are named by DATE SPAN (the picture carries the title): named here by
  picture. Its own diagnostics (`lbf diag|cachestats|…`) and Material shelves (`LBFForYou`…) are not used.
  Its Created for You PLAYLISTS (item 75) are named by picture (`asPlaylist`) and get their first four albums' covers
  (`covers` on the row, a 2 × 2 in both apps' list and sleeve) through the engine's `more` step: a hook may return
  `more(r, {peek, rowImage})` (JS) / `more($r, $peek, $cb)` (Perl), run AFTER `after` — each playlist's page read (24 rows),
  2.5 s at most for all, kept 6 h only when found (`coversMore`, `lbfMore`). Lyrion's cover ids may be hex: /music/<id>/cover.
- **In an album grid, a row that isn't an album is a LINE above it** (`markLines`, both apps: an action, or a folder
  wearing the plugin's icon); an album with no cover at all stays a blank tile.
- **One search for everything** (`lib/appsearch.js`, `lib/search-routes.js`; owner): the library, then EVERY app's OWN
  search, found by the server through the engine (a `kind:"search"` row on its top page — TIDAL's —, else one level down
  under a row named or pictured Search — Qobuz's "New search"), kept 20 min per app and player; each app answered on its
  own (`/api/search/app`), two at a time, 12 s each, and its answer's album folder peeked by its ROWS (never a translated
  name: a search's few results never reach the engine's four-row album grid; up to SIX folders — TIDAL's answer is Everything,
  Playlists, Artists, Albums, Songs — and a row whose url says playlist is never an album, item 80). Both apps draw it with the Apps screen's
  rows and tiles (web `app-search.js` + `apps-browser.js` `__appRows`, Mallard core `AppSearch.kt`); a plugin's Search row
  opens it with that app first (`menu.tag`). REVIEW_TEXT_TAGS plugins are never searched.
- **Every album of an artist, and an album's versions** (`lib/discography.js`; owner, items 32/33): each service's
  albums of an artist found by the engine as the one search finds them (its artist row, by name, on the answer or in a
  folder; the artist's page; its album folders judged by their ROWS), kept 15 min per artist and player. The artist page
  adds those the library hasn't (a row the MPP knows as the library's, `album_offset`, is out; one edition each, the
  plain one; an album two services have, under the first). Versions group by `baseOf()`: lib/album-version.js's edition
  words, a bracketed year and bareTitle's marks off, then EVERY other bracket but a disc's (owner, item 121: "10 More (Live)" is "10 More"; an unbracketed "Live" stays another record); a remix, a soundtrack and a bracket that only repeats the title are versions (owner, 2 Dec). ＋/− go through item 30's
  `/api/streaming/library`.
  VERSIONS SEARCH "artist title" on each service (item 63: the artist-page walk found none on real pages), all at
  once, 15 s each; MANDARIN'S RULE: the same title, another year, no edition words is ANOTHER record (Peter Gabriel's).
  EVERY COPY IS A VERSION (item 67) except the library's own import from that same service — never hide a service's copy
  because the library has the album from elsewhere, nor because the MPP marked it the library's by name. `?debug=1`.
  ONE TILE PER ALBUM (item 64, `lib/albumversions.js`): the library's copies grouped by Mandarin's rules; `index.shown`
  (the main versions) is what every LIST reads (`index.shown || index.records`), `index.records`/`byId`/`byOffset` keep
  EVERY copy (opening, playing, matching, Smart Picks' owned checks, MPP's album_offset, merges must see them all).
  MANDARIN'S RELEASE GROUP FIRST (item 121): `mbGroup` (lib/releasedates.js `groups` = ReleaseDates.pm, from the release
  answer's release-group id): both known → one album iff equal, whatever title or year says. Regrouped when they land.
  Regrouped after loadRecords, when the formats land (the main is the best copy) and after an edit; a list that maps an
  LMS row or a name to a record maps a non-main copy to its main (`versionOf`). The choice: data/album-versions.json.
- **Backup and restore** (`lib/backup.js`; owner, item 41): ONE JSON file per backup in data/backups (the volume), the
  server's own STATE files and artwork/ — never caches, logs, or `tailscale/` (the node's identity). Ten of manual,
  scheduled and uploaded together, three "before" apart. A restore writes a "before" backup first, then the files, then
  exits 75 (the updater's restart: Docker's restart policy brings it back). Uploads are raw bytes (`express.raw`, sent
  as application/octet-stream: the global JSON parser's limit would refuse a big one). A new state file goes in STATE (and lib/pluginstore.js DOCS).
- **Mallard helper** (`lms-plugin/MallardHelper`, Perl; `lib/lmshelper.js`; owner, item 59): Mallard's OWN Lyrion plugin,
  for what JSON-RPC can't give. It registers only `mallard …` commands and only CALLS the Qobuz/TIDAL plugins' own
  functions, read-only, each guarded (enabled, `->can`, `eval`, a 20 s time-out, answered ONCE); a service that can't
  say is an `error` with no `count`, never "none" (`lms-plugin/test/helper.t` runs it on stand-ins, in `npm test`).
  THIS SERVER IS ITS REPOSITORY — no release: `/lms-helper/repo.xml` + `MallardHelper.zip`, packed deterministically
  (fixed dates) so the sha1 holds; the address is the Host the app used, else (loopback/tailnet) the server's own on its
  way to LMS. Bump `install.xml`'s version AND Plugin.pm's VERSION together (the test checks) or LMS won't update it.
  THE FIXED PUBLIC ADDRESS (owner): `https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml` — the website
  (pages.yml: docs/helper from the Latest release's tag) serves `docs/helper/` with the SAME zip; after changing the plugin run `npm run helper:pack`
  (`tools/helper-pack.js`), or lib/lmshelper.test.js fails (a stale zip's sha1 would make Lyrion refuse it).
  THE TEST CHANNEL (owner, 1 Dec): every dev push that changes the plugin publishes it AT ITS OWN VERSION on the rolling
  PRE-release `mallard-helper-test` (helper-test.yml, `helper-pack.js --test`, lib/lmshelper.js TEST); Lyrion follows dev at
  …/releases/download/mallard-helper-test/repo.xml. TEST BUILDS ARE tN OF THE NEXT RELEASE (owner, 5 Dec, replacing "raise the
  version with every change"): install.xml/Plugin.pm/helper.t hold the NEXT release's version, raised only once a release is
  out (as mallardBase); each changed plugin is published as <version>tN, one up (tools/helper-pack.js testBuild, which writes
  it into the zip's install.xml and Plugin.pm). Lyrion orders a "tN" WELDED to the last number below the version and in N's
  order; "-tN" is nothing to it (lib/lmshelper.js lyrionOrder, checked against Slim::Utils::Versions).
  Both apps' Plugins → Repositories add it in one tap; the install is LMS's own, from Available. 1.1.0 added
  `<player> mallard stream url:` (needsClient: the stream as that player would get it), for the phone's cache ahead.
  The apps say the version LYRION RUNS (`mallard version`, item 62; `/api/lms/helper` `running`/`update`), never the
  server's copy's number.
  1.2.0 BY ALBUM ID (`ById.pm`, item 65): `mallard search|album|library`, `<player> mallard play` — the plugins' own API
  objects (Qobuz `search` with `_dontPreCache`, `getAlbum`, `getUserFavoriteStatus` past its cache, create/deleteFavorite;
  TIDAL `getToken` FIRST, `search`, `album`+`albumTracks`, `getFavorites`, `updateFavorite`, whose read-back can lag:
  `confirmed:0`). Play builds the track list itself and touches NOTHING when it can't (core's explode clears the queue
  first). Server: `lmshelper.shared()` `byId/search/library/play`, null = not here (the menus); used by streaminglib and
  Smart Picks' play/add.
  1.3.0 THE LIBRARY FROM LYRION'S DATABASE (`Library.pm`, item 70, Step 1 of "Mallard without Docker"): `mallard albums
  <start> <count>` — LMS's OWN `albums` rows (run through its own query) each with `facts` (earliest track added, the
  first track's format and genre as genrename picks it, plays), at most 1000 a call (one thread); `facts` 0 when the
  database can't say. Server: `lib/helperfacts.js` reads it, else the track sweep. `helper.t` runs the SQL for real
  (Perl's SQLite driver; CI installs it). Every step of item 70 keeps the server's old path as the fallback.
  1.4.0 YOUR DATA IN LYRION (`Store.pm`, Step 2): `mallard store list|get|set` — documents with revisions in
  <prefs>/plugin/mallard.db (prefs, never the cache folder); a set over a newer revision is a `conflict`, never a
  silent overwrite. `lib/pluginstore.js` mirrors the state files (`DOCS`) every 15 s: push what changed here; a new or
  emptied container (or a module's empty default) PULLS and restarts (exit 75); changed in both, Lyrion's wins and this
  copy goes to data/plugin-sync/. `lms-settings.json` goes WITHOUT `KEEP` (LMS login, address, API keys) — never send a
  secret to the plugin: anyone on the LAN can ask Lyrion's JSON-RPC. A NEW STATE FILE goes in backup.js STATE AND
  pluginstore.js DOCS.
  HOW LYRION SHOWS IT (item 71, owner): "Mallard" by "MusicD Projects", "A modern UI experience", linking to the website —
  install.xml's <name> must stay the TOKEN `PLUGIN_MALLARDHELPER` (strings.txt): Lyrion shows a name with lower-case
  letters as written. The module (`Plugins::MallardHelper`) is Lyrion's key for it: never rename it, or Lyrion sees a new
  plugin. repo.xml (lib/lmshelper.js repoXml) says the same; lib/lmshelper.test.js holds the words. Each version's zip
  entries are DATED FROM THE VERSION (`stampOf`): Lyrion re-reads a plugin's strings only when a strings file's date
  changes, and a single fixed date kept 1.4.1's new name unread.
  STEP 78 (owner, 1 Dec, PRIORITY): away from home the PLUGIN pulls each track (library file, Qobuz, TIDAL), makes it as
  Mallard is set (Opus, or the file itself bit-perfect) and ALWAYS STAYS Mallard's cache-ahead count of tracks past the
  playing one, ready for the phone to take into its cache — the same for bit-perfect. This must happen.
  LYRION HAS NO OPUS ENCODER (owner): the plugin BRINGS its own, for every platform Lyrion runs on.
  opusenc is BUILT ONLY BY .github/workflows/opusenc.yml (tools/opusenc: Xiph's tarballs, SHA-pinned); the plugin's
  HEADROOM (item 178): Opus.pm turns the level down 3 dB before `rate` (SoX's steps are 32-bit integers: true peaks over
  0 dBFS were cut) and RAISE writes +3 dB into the OpusHead output gain after opusenc; decoders apply it. Not on Windows.
  1.4.55 STAYING AHEAD (`PhoneFiles.pm`, `ApiPhone.pm`, `Opus.pm`): /mallard/api/phone/ahead keeps the asked count of tracks past the
  playing one made (Opus in <cachedir>/mallard-phone, 2 GB LRU, or the original), re-kept on every playlist move; phone/file
  serves one (Range). Opus = Lyrion's own decoders + sox (rate -v 48000, float) | opusenc, as lib/relayplayer.js opusArgs.
  1.5.20 NEVER "200" AND NO AUDIO (item 94): PhoneFiles::stream says nothing until 32 KB are made (else 502), and a making
  that fails after that CUTS THE ANSWER SHORT (closeHTTPSocket) — a cleanly ended answer is a WHOLE track to the phone's
  cache. A download is kept only when whole (wholeWhy); a failed making lets it go and tries once more; Opus.pm reads every
  program's exit (status files) and keeps their errors; a streaming FLAC/MP3 is made AS IT DOWNLOADS (fedChain: a Perl
  reader of the growing .part, not on Windows). lms-plugin/test/phonefiles.t holds it on stand-ins.
  1.4.56 THIS PHONE AS LYRION'S PLAYER, FROM INSIDE LYRION (`Relay.pm` = lib/relayplayer.js, `Phones.pm` = lib/phoneplayers.js +
  relayrecover, `Slimproto.pm` = lib/slimproto.js, held by lib/plugin-parity-relay.test.js; routes ApiPhone.pm): a Slimproto
  CLIENT socket to this Lyrion's own 3483, on Lyrion's loop — every socket non-blocking and registered idle (1), the stream
  request in ONE write (Lyrion reads a request blocking). Which track a strm s is: Lyrion's own streamingSong (seekdata = part-way,
  no id). The event channel is SSE held open from a raw route (`__raw`; `addHTTPResponse(…, more 1)`, a ping every 15 s: Lyrion
  closes 75 s after the last write). The sandbox's test tracks last 2 s: use track 50 (45 s) for pause and seek.
  LYRION IS ONE THREAD: nothing a screen asks may redo whole-library work per request. Read a document for reading with
  Store::view (shared, never changed; doc() to change and put); a lookup over the records goes through Search::tableOf
  (once per index); a kept answer is keyed on what it is made of (the index, a document's revision, GEN counters).
  AN ANSWER GOES OUT THROUGH Api.pm reply (Lyrion's addHTTPResponse), NEVER HTTP::Daemon's send_response: Lyrion's sockets
  are non-blocking and one write meeting a full buffer loses the rest (a VPN cut app.js short; lib/lmshelper.test.js).
  THE PHONE PLAYS EVERY TRACK FROM THE PLUGIN BY ITS ID (owner, 1 Dec): identify gives (id, start_ms, ready) and makes the
  playing one; /phone/file sends a track AS IT IS MADE (PhoneFiles::stream); Mallard's RelayCommand.byId decides (a part-way
  start only into a whole file); Lyrion's bytes only without an id, or as the fallback. The server's adds lack `ready`.
  LYRION DOESN'T PLAY A BY-ID TRACK: the relay lets Lyrion's stream go once the phone is told to play it by id (Relay
  _fromPlugin), and says it was delivered — STMl / DSCO,STMd as a reader that took it all would, the trap kept.
  A PAUSED TRACK RESUMES BY A RESTART when its next is already streamed (Lyrion's _JumpOrResume): a streamed FLAC then
  comes headerless from a byte offset — both relays put the header back (slimproto flacFixer; one frame believed only
  when another like it follows). A fixture's FLAC starts "fLaC", as Lyrion's whole tracks do.
  1.4.57 THE PLUGIN'S OWN opusenc: Bin/<Lyrion's binArch>/opusenc (x86_64-linux, i386-linux, aarch64-linux, armhf-linux,
  arm-linux, MSWin32-x64-multi-thread/opusenc.exe, darwin = $^O, both CPUs) — Lyrion adds a plugin's Bin folders to findbin.
  Taken from an opusenc.yml run's `opusenc-all` artifact: tools/opusenc/BUILT names the run, tools/opusenc/opusenc.sha256 is
  its manifest, lib/opusenc.test.js holds every file to it. The zip packs Bin/ as Unix 0755 (lib/lmshelper.js zip `exec`).
  To replace them: run opusenc.yml, download its artifact, check it against its manifest, copy — never a binary made here.
  STEP 79 (owner, 1 Dec: "Download on switch-on"): the plugin does NOT carry the Tailscale engine; it downloads its own
  platform's from the pre-release `musicdnet-engine` (musicdnet-lyrion.yml: each build kept under its commit, a manifest of
  binary sha256, gz sha256, size per arch) and checks the pinned sha256 before running it. Run by the plugin: `-server
  -control-file -lease` (never stdin), and /serve WITH THE GATE (own=1, paths=, mark=): the engine's upstream is a listener
  of the plugin's own, never Lyrion's port 9000 — loopback passes every Lyrion check, so that would open its whole web UI.
  1.4.58 (`Engine.pm` fetch + check, `Tailscale.pm` = lib/tailscale.js, `Listener.pm` the way in, `ApiTailscale.pm`): OFF until
  switched on (pref tsEnabled), never while a server mirrors the store. TWO WALLS, both needed (the e2e took each down): the
  engine's gate (own nodes, paths incl. "/imageproxy/*" judged raw, mark) and Listener::allowed + the mark check, which turns
  anything else into /mallard/tailnet-refused before Lyrion reads it. `$Api::VIA` is the server's req.viaTailnet (phone hello's
  `away`, the away zone list). engine.txt pins a published build; to move it, copy that build's manifest under "build <sha7>".
  The real-tailnet e2e: scratchpad tsharness (Tailscale's testcontrol, AllNodesSameUser), MALLARD_TS_CONTROL_URL/ENGINE_BASE.
  STEP 80, THE MOVE (owner, 1 Dec: "seamless"): the server's update button MOVES the user to Lyrion — data and artwork as one
  backup restored into the plugin, the Tailscale node handed over (1.4.59 /mallard/api/tailscale/identity: only into a plugin
  with no node, only once the server stopped — one node, one engine), then the server RETIRES (owner: no Docker access, so
  never deletes itself: it stops all work, answers "moved" with Lyrion's address, the apps show the removal command) and
  Mallard swaps its saved address for Lyrion's on being told "moved".
  The server's half: lib/move-routes.js (/api/move; a release build moves by itself once Lyrion can take it, a :dev build
  ONLY when asked), lib/move.js (run by launcher.js with the app stopped: data/move-requested → move → data/moved.json),
  lib/retired.js (what launcher.js runs instead of the app once moved: never the app again). e2e: scratchpad e2e/move-run.sh.
  The apps follow: Mallard MoveFollow.kt (core Moved: target/usable, removal, status, words), SettingsMove.kt; the web
  moved.js (only a 410 that says `retired` — a plugin menu's expired token is a 410 too) and settings-move.js (the SAME
  words as core Moved.words: change one, change both). Every retired answer is no-store: a cached 410 would send a browser away.
  Bin/<arch>/opusenc are that run's artifact, never a binary built in a sandbox or by hand.
  THE PORT (item 70, owner: no container, the plugin on every OS Lyrion runs on; plugin versions stay 1.4.x until it is
  done, then v1.5.0): the server's logic is PORTED to the plugin's Perl, module by module. Every pure module ported is a
  THIRD copy rule: `lib/plugin-parity.test.js` runs the JavaScript and the Perl (`lms-plugin/test/parity.pl`) over one
  table and must agree — change one, change both. JavaScript's \b/\w are ASCII: the Perl says /a. A real Lyrion 9.2 runs
  from its source in the sandbox for end-to-end tests (`--user root`, our plugin linked into its InstalledPlugins).
  1.4.3 THE PLUGIN'S OWN INDEX AND API (`Index.pm`, `Rows.pm`, `Views.pm`, `Api.pm`): built from Lyrion's rows + facts +
  the store's edits/merges/versions (in that order, as buildIndex), rebuilt on scan done or a store revision; routes under
  `/mallard/api/` (raw functions: the regex sees the path WITH its leading "/"), each answer held to the server's by a
  real-Lyrion comparison. PERL→JSON TRAPS: a number that was ever used as a string (a hash key, an interpolation, `eq`)
  prints QUOTED — say `0 +` where the server sends a number; `\0` is a reference, always TRUE — store 1/0 and turn it into
  a JSON boolean only where the server sends one. Lyrion hands commands, and SQLite (sqlite_unicode) hands back, DECODED
  text: decode/encode it with `JSON::XS->new` (characters), never from_json/to_json/decode_json (UTF-8 bytes).
  1.4.4 (`Album.pm`): `/mallard/api/album` and the play routes; `tracksFor` is the plugin's ONE track order, as tracksForRecord.
  WHILE A SERVER MIRRORS THE STORE (`Store::mirrored`: it listed within 60 s) THE PLUGIN WRITES NO DOCUMENT the server keeps:
  a write there is "changed in Lyrion", so the server takes Lyrion's copy and restarts. Use it in memory; the server writes.
  A command's tagged value ends at the FIRST LINE BREAK (Request.pm `([^:]+):(.*)`): send JSON compact (lib/pluginstore.js
  local()). 1.4.5–1.4.6 (`Browse.pm` = lib/browse.js, `ApiBrowse.pm`): artist pages, stats, genres, decades, unplayed, random
  walls, Recently played, Album of the Day (homepicks `stable` ported: home-picks in the store, held while a server mirrors),
  More by, merges list, search status (1.4.7). A value JavaScript leaves UNDEFINED is left out in Perl too (`exists`), not null.
  1.4.8 favourites (`Favourites.pm`, keyFor's 4th copy); 1.4.9 stored playlists (`Playlists.pm` = lib/playlistsview.js,
  `ApiPlaylists.pm`). PERL PRECEDENCE: `=~` binds tighter than `.` — write `('' . $x) =~ /…/`, never `'' . $x =~ /…/`.
  1.4.10 the library's own changes (`Writes.pm` = albumedits setEdit + albummerges mergeRows/renameRow/resolveItems,
  `ApiWrites.pm`): refused (409, server:true) while a server mirrors. The parity test encodes with JSON::PP, which FORGIVES a
  number that was compared as text (`eq`); Lyrion's JSON::XS prints it QUOTED — compare a COPY. Only the real-Lyrion e2e sees it.
  1.4.11 the players (`Zones.pm` = lib/zonesview.js + lms.js playerRecord/statusState/nowPlayingTrack, `ApiZones.pm`).
  1.4.12 the heart (`ApiFavourites.pm`; Favourites.pm addRow/removeRow/toggleRows/lmsUrlFor/favouriteUrl) and playlist writes.
  1.4.13 the Player pane, rescan, reindex (`ApiPlayers.pm`; routes with an id in the path: Api.pm @PATTERNS).
  1.4.14 settings (`Settings.pm` = lib/features.js rules, `ApiSettings.pm`), Dynamic Playlists (`LivePlaylists.pm`, `ApiLive.pm`).
  A CONSTANT used in a message is a string after it: send `0 + CONSTANT`.
  1.4.15 radio (`Radio.pm`: radioDecision + an ENGINE on a 3 s timer, only while no server mirrors; `ApiRadio.pm`). Don't Stop
  The Music is the pref `plugin.dontstopthemusic:provider` (lib/radio.js DSTM_PREF); there is no `dontstopthemusic`.
  1.4.16 the Shelf (`Shelf.pm` = lib/shelf.js + shelf-routes factsOf/shelfAnswer + public/shelf-format.js, `ApiShelf.pm`).
  A feature flag is read with `Settings::enabled` (1/0), never `features()->{id}` (\0, a reference: always true).
  1.4.17 shares (`Share.pm` = lib/share.js + lib/shareimport.js, `ApiShare.pm`). NEVER `use IO::Compress::*`: Lyrion bundles an
  old IO::Compress::Gzip::Constants that a system IO::Compress::Gzip refuses, and the plugin stops loading — gzip is
  written by hand over Compress::Raw::Zlib, as Slim::Utils::Compress does. Only the real-Lyrion e2e sees a load failure.
  1.4.18 the services (`Services.pm` = lib/services.js decide/rootStatus + lib/onlinelib.js answer, `ApiServices.pm`): a
  command Lyrion can't dispatch (the plugin isn't there) never runs and never calls back — read the request's status.
  1.4.19 the MPP engine (`Apps.pm` = lib/apps.js pure half, `AppAlbums.pm` = lib/appalbums.js, `ApiApps.pm` tokens + routes).
  JavaScript's rules live in ONE place, `JS.pm` (\s, String(), truthiness — "0" is TRUE —, Number(), a JSON number);
  a Lyrion command asked as the server asks one goes through `Ask.pm` (answered once, 8 s). New code uses both.
  1.4.20 EVERY LYRION (an audit per platform): minVersion 9.0.0; Perl 5.10 is the floor — no /a, s///r, postfix deref
  or signatures (`lms-plugin/test/minversion.pl`, CI); \b/\w/\d as ASCII classes (JS.pm $W, [0-9]) and \s as JS.pm $WS
  (JavaScript's \s is Unicode's). Unicode::Normalize/Collate ONLY through `Fold.pm` (guarded); Digest::SHA1 (Lyrion's
  own), never Digest::SHA; no `use sort`. A COUNT IS `0 + @x`, NEVER `scalar @x`: Perl's shared zero is both number and
  text, and JSON::XS prints `scalar @empty` as "0". The parity harness prints with JSON::XS (CI installs it): a number
  that became text fails there now, not only on a real Lyrion.
  (The MPP's parity cases live in lib/plugin-parity-apps.test.js, the library's in lib/plugin-parity.test.js.)
  1.4.21 the per-plugin hooks (`MppLater.pm` = listenlater/listeninghistory hook halves, `MppReviews.pm` = pitchforkreviews/
  listenbrainzfresh, `MppHooks.pm` = lib/mpphooks.js); the engine calls them as the server's does.
  A plugin the sandbox's Lyrion lacks is tested through a STAND-IN: a sandbox-only plugin in lmsdev's InstalledPlugins
  serving menus shaped like the real one's (never a copy of it, and never in this repository).
  1.4.26 Qobuz (`QobuzMenu.pm` = lib/qobuzmenu.js, the Qobuz menus' reading out of lib/lms.js; `ApiQobuz.pm` its routes).
  1.4.27 a streaming album in its library (`StreamingLib.pm` = lib/streaminglib.js identify + smartsources' Qobuz match,
  `ApiStreamingLib.pm`). A Qobuz search node is kept only once FOUND (both sides): Qobuz starting must not make it "none" for good.
  1.4.28 an artist's albums and an album's versions (`Discography.pm` = lib/discography.js's pure functions, `ApiDiscography.pm`).
  PERL PRECEDENCE AGAIN: `grep {…} LIST ? 1 : 0` takes the ternary INTO grep's list — bracket it: `(… && grep {…} LIST) ? 1 : 0`.
  1.4.29 covers (`ApiImages.pm` = lib/coverpath.js: a 302 to Lyrion's own /music/<id>/cover_SxS_o.jpg or /imageproxy/…, never bytes
  through the plugin; Api.pm `_send` takes headers and an undef body) and the review card's match (`ApiReviews.pm` = lib/reviewmatch.js).
  No `URI.pm` in a module the parity test loads: plain Perl hasn't it (Lyrion carries its own) — read a URL by hand.
  1.4.30 the artist page (`ArtistInfo.pm` = lib/albuminfo.js's pure functions, `ApiArtistInfo.pm`). THE WEB FROM THE PLUGIN:
  `Web.pm` getJson (Lyrion's SimpleAsyncHTTP, never blocking) and `MusicBrainz.pm` (THE plugin's one gate, 1.1 s, a timer queue;
  `MDR_MB_BASE` as the server's). Text lengths are JavaScript's UTF-16 units (`ArtistInfo::u16len`). LABELS (owner): Lyrion's
  Qobuz label, then MusicBrainz, then iTunes — Music & Artist Information has none.
  1.4.31 an album's About (`ApiExtras.pm`; `Pitchfork.pm` = lib/pitchfork.js reviewAddress/judgeReview; `Gate.pm` the rate
  gate). judgeReview is the ONE place a Pitchfork review's TEXT is read (whose review is it?) and it never leaves it, on either side.
  1.4.32 finding a cover (`Covers.pm` = lib/albumart.js's pure rules, `ApiCovers.pm`; `UrlGuard.pm` = lib/urlguard.js + Lyrion's async
  DNS: EVERY caller-chosen address the plugin fetches goes through it). Bytes answer as `$done->(200, \$bytes, { 'Content-Type' => … })`.
  The parity harness stands Digest::SHA1 in from Digest::SHA where plain Perl lacks it (as helper.t); the plugin uses Lyrion's.
  1.4.33 saving covers (`ArtStore.pm`: <prefs>/plugin/mallard-artwork/, index.json, the background sweep; the edit's art_url).
  PERL: a `my` declared inside an expression isn't visible until the next statement (`open(my $fh…) ? <$fh> : …` fails to
  compile) — and minversion.pl only reads syntax: helper.t's load is what catches it.
  1.4.34 labels, read side (`Labels.pm` = lib/labels.js rules + index, `ApiLabels.pm`). The server's labels cache is a mirrored
  doc ("labels-cache"): while a server runs it finds the labels and the plugin reads them. A label opens by the name it is
  LISTED under (its key, a merged source's target, or a label displayed under that name). PERL: a sub named like a
  built-in (`index`) is never called by its bare name — the built-in wins.
  1.4.35 finding them (`LabelScan.pm`; what each answer says: lib/labelsources.js = `LabelSources.pm`): Lyrion's Qobuz label,
  MusicBrainz, iTunes — ONLY while no server mirrors the store (the server owns labels-cache then); the misses rest 30 days.
  1.4.36 merging label tiles (lib/labelmerges.js = Labels.pm mergeDoc/unmergeDoc; labels-merges). No label logos (Discogs).
  1.4.37 playlists/create and playlists/rename (ApiPlaylists.pm): stored playlists whole in the plugin.
  1.4.38 Pitchfork's listings and search/external (lib/pitchforklist.js = `PitchforkList.pm`, `ApiPitchfork.pm`; no review text).
  1.4.39 Smart Picks step 1: `SmartAlgo.pm` = lib/smartpickalgo.js, `SmartStore.pm` = lib/smartpicks.js (pure over the doc + `now`);
  their parity cases live in lib/plugin-parity-smart.test.js.
  1.4.40 step 2: `SmartTune.pm`, `SmartSeeds.pm`, `SmartListen.pm`. Tune reads genres/decades in NAME order on both sides.
  PERL: a sort block's answer is read as an INTEGER — compare with <=>, never return a float difference; grep over an
  array SLICE (@{$l}[0..2]) creates the missing elements — copy, then splice.
  1.4.41 step 3: `SmartFetch.pm` (lib/discovery.js similarRowsOf, topRowsOf, artistHit), `SmartCache.pm` (smartcache.js).
  1.4.42 step 4: `SmartSources.pm` (smartsources.js; its pure `match` rules), `ApiSmartPicks.pm` POST smart-picks/play|add|later.
  1.4.43 step 5a: `SmartBuild.pm` = buildSmartPicks (kick is the ONE gate: never while a server mirrors the store); MDR_LB_BASE/
  MDR_LB_STATS stand in for ListenBrainz as the server's.
  1.4.44 step 5b: smart-picks/why, smart-picks/tune(+/artist), smart-picks/album in `ApiSmartPicks.pm`.
  1.4.45 the play log (`Plays.pm` = lib/scrobble.js + lib/plays.js appendPlay): recorded only while no server mirrors the store.
  1.4.46 backups (`Backup.pm` = lib/backup.js, the SERVER'S FORMAT both ways; <prefs>/plugin/mallard-backups/). A restore never
  puts the server's secrets (pluginstore KEEP) into the store. A NEW STATE FILE goes in backup.js STATE, pluginstore DOCS AND Backup.pm %DOC.
  1.4.47 the wall display's data (`ApiDisplay.pm`; the clip: lib/displayvideo.js = `DisplayVideo.pm`).
  1.4.48 the diagnostic log (`ApiDiagnostics.pm`; `Scrub.pm` = lib/scrub.js): the plugin's OWN log file while on — NEVER
  change Lyrion's log levels (the owner's; Lyrion saves them). A handler that needs a header reads `$Api::REQUEST`.
  1.4.49 Lyrion itself (`ApiLyrion.pm`): connection/discover/outages answer for THIS Lyrion; the Discogs/FanArt keys are
  never kept in it (KEEP), the plugin says "not set".
  1.4.50 smart-picks/debug (`SmartDebug.pm`): the build's own steps (SmartBuild.pm), writing nothing.
  1.4.51 Lyrion's plugins (`LmsPlugins.pm`, `ApiLmsPlugins.pm`): Lyrion's own functions, never its page. DRAWING LYRION'S
  PLUGINS PAGE (as the server's read does) SCHEDULES THE REMOVAL of every installed plugin missing from its install list
  (plugin.extensions:plugin) and installs every update while auto-update is on: the plugin acts only on the plugin named.
  The sandbox's hand-installed plugins are on that list (lmsplugins-run.sh writes it), or a server read removes them.
  1.4.52 Mallard's own update (`ApiUpdate.pm`: Lyrion's offer, Lyrion's download, applied at its restart) and the Qobuz dump
  (`QobuzDebug.pm`, diagnostics on). PERL: a hash SLICE given to a sub, a for, a map or even sprintf CREATES the missing
  keys — read someone else's hash with `map { $h->{$_} } qw(…)`, never `@$h{qw(…)}`.
  STEP 6 (1.4.53, `WebApp.pm`): web/ IS public/ (a committed link; packed into the zip, lib/lmshelper.test.js holds it). Served at
  the page's OWN root paths on Lyrion's port (/api/, assets, /shelf, /display; only names web/ holds — never "/" or
  index.html, which are Lyrion's): the app is /mallard/, and the plugin's pages carry <meta name="mallard-home">, which
  any link home must read (the server serves none). WebApp::init runs after Api's (first registered match wins).
- **Tags** (item 83; `lib/tags.js` = `Tags.pm`, `lib/tag-routes.js` = `ApiTags.pm`): an album's tags keyed by favourites'
  `keyFor(title, artist)`, a copy tagged as its MAIN; the Library's facet `tag` (every FACET_IDS list carries it), its kept
  views keyed by the tags' revision (server `tagsRev`, plugin `ApiTags::revision` in Api.pm `_kept`). Web `tags.js` (album
  ⋯ via `__albumMenuExtras`, a selection via app.js's `__albumSelectExtras`, the side menu's `menu-item-tags`); Mallard
  `TagsSheet.kt` (`TagsAsk`, hosted once in NativeShell), core `Tags.kt` (TagsTest = lib/tagsui.test.js). THE LIST OF TAGS AND THE
  BOOKMARKS ARE SCREENS (item 153): web `marks-screen.js` (the album grid via app.js's `__enterFullWall`), Mallard
  `MarksScreens.kt` (CollectionRoute BOOKMARKS/TAGS); each row's 2 × 2 is its view's first four albums (core `Marks.path`, one table).
  EVERY ALBUM GRID'S ⋯ (item 155): always there while nothing is chosen — web `page-menu.js` (the top bar's
  `#page-menu-btn`), Mallard `PageMenuButton.kt` over core `PageMenu` (one table) — Play all, Add all to queue, Tags…, Select;
  on the Library its VIEW is the page (`/api/tags/set { view }`, no Play/Queue). An artist page over the Library is the artist's.
  IN LYRION (item 154, `LyrionViews.pm`): each tag and each FOCUSED bookmark is one of Lyrion's own library views (VirtualLibraries,
  not persisted; ids `mallard-tag:<lc name>` / `mallard-bookmark:<id>`), one way, looked at every minute (tags/bookmarks revision,
  index builtAt, day), never while Lyrion scans, all rebuilt after a scan or a restart (stale rows). A view's SQL holds only numbers.
- **Material-only hooks** (Home Extras, `material-skin` notifications,
  custom actions) are NOT used by the engine. If added later they must be
  gated on detecting MusicD meets Material and hidden when it is absent.

- **Lyrion's settings pages in the apps** (item 93): Lyrion's OWN /slimserver.css, /skin.css and /mobile.css never reach
  them — the server's proxy never passed them (404) and lms-embed.css is made without them; with Material, skin.css →
  mods.css makes a page wider than the phone, banded and boxed. Mallard's viewer answers them empty
  (`shouldInterceptRequest`, core `LmsEmbed.blocked`), the web's frames remove their links (`lms-embed-fix.js`, the same
  `SHEETS` rule, LmsEmbedTest); a /plugins/ page drops Lyrion's banner (`mallard-plugin-page`).

- **Installing plugins** (`lib/lmsplugins.js`, routes in `lib/lms-settings-routes.js`): LMS has NO command for
  install/update/remove, so the server drives LMS's own `settings/server/plugins.html` (verified against
  `Slim/Web/Settings/Server/Plugins.pm` + `plugins_main.html`): GET and parse it, POST `saveSettings=1`, `rand`,
  ONLY the one plugin's fields (`install:N`+`N` / `install:N` alone / `manual:N`(+`N`) / `update:N=1`) and ECHO
  `auto`, `useUnsupported`, `repos` — every save rewrites those three, so leaving one out switches it off or drops
  a repository. `X-Requested-With: XMLHttpRequest` passes LMS's CSRF check. LMS's third-party-plugins warning
  (`acceptPluginRisk`) is accepted only on the person's own tap (`accept:true`), never automatically. Plugins are
  named, never addressed: the url and sha stay in LMS. Changes apply on `restartserver`, which drops the socket.
  `lib/lmsplugins.fixture.js` renders the page as LMS's template does — keep it in step with the template.
  A DOWNLOADED update/install is listed NOWHERE until LMS restarts (`needs-install`): the server keeps it (`waiting`, both
  apps show the server's words) and a second Update is done. Restart goes through the page's own link (`?restart=1&rand=`,
  LMS waits for downloads), `restartserver` only when no restart is due. Mallard helper's row offers Update ONLY when LMS's
  page lists one (`/api/lms/helper` `update`/`offered`; `behind` = older than this server's copy, `added` = this server's
  repository in LMS's list): the website follows main, so a :dev server is ahead of it (item 68).

- **Away from home** (`lib/tailscale.js`, `lib/tailscale-routes.js`, `musicdnet/`): Mandarin's Go tsnet engine, built
  into the Docker image (a cross-compiling `golang` stage) and run as a child process; driven over a loopback HTTP API
  with a per-start secret; it exits when its stdin closes. The tailnet reaches the app ONLY through a loopback port of
  its own, and a request there is let in only from the owner's own nodes (`own_ips`) — this server has no sign-in, so
  never route tailnet traffic to the LAN port. `TS_AUTHKEY` is passed through the engine's API, never inherited.
  The web app has no Away pane (owner decision); Mallard manages the server's engine AND runs the same engine on the
  phone (`PhoneEngine.kt`/`Away.kt`, built by `mallard.yml` for arm64): away, it forwards 127.0.0.1:34390 (never
  Mandarin's 34500) to the tailnet address `/api/status` names; `/api/ping` is that engine's probe.
  THIS PHONE IS AN LMS PLAYER, AS MANDARIN'S PHONE ZONE (`lib/phoneplayers.js`, `lib/relayplayer.js`,
  `lib/slimproto.js`, `lib/phone-routes.js`): per phone the server runs its OWN Slimproto player (MAC `02:6d:…` from the
  phone's id); LMS streams it each track's own bytes, spooled (os.tmpdir(), never data/) and handed to Mallard ONE ITEM
  PER TRACK over SSE (`/api/phone/events`); Mallard plays them as an ExoPlayer playlist (`PhoneRelay.kt`) and reports
  (`/api/phone/report`). Each track (`/api/phone/track`, Range) is the FILE ITSELF (bit-perfect; at home ALWAYS) or,
  away with Opus chosen (the default), `&q=opus`: Opus 256k (or `&kbps=128|96`, item 177: its own file and cache entry; downloads always 256) made per track from the whole file with Mandarin's
  arguments (soxr to 48 kHz, from float; `opusArgs`), decoded by Mallard's own libopus at 24-bit/48 kHz. NO squeezelite,
  NO continuous stream, NO FLAC option (owner: resampled to 48 kHz it isn't lossless). LMS's ReplayGain (strm s) goes
  with the track as `gain_db` and is applied ON THE PHONE (`TrackGain` in WordsSink), as Mandarin's. THE TRAP: no
  DSCO/STMd before the first STMs of a started track (LMS would take the phone's STMs for the next track) — held, then
  STMs,DSCO,STMd. The caps' FORMAT ORDER (`wav,alc,ogg,ops,flc,…`) is what makes each a passthrough; `flc` first
  re-encodes WAV/ALAC. Player prefs `digitalVolumeControl 0`, level 100, `mp3StreamingMethod 1`; audg is ignored.
  Away, over the tailnet, `/api/zones` is that phone's player alone ("This phone").
  NO AUDIO FROM LMS (`lib/relayrecover.js`): LMS's stream answer always starts with headers, so a stream that connects
  and brings NOTHING in 6 s (`STALL_MS`) means LMS hasn't read it (busy, or out of file descriptors). The relay lets it
  go WITHOUT telling LMS — STMn or a failing DSCO make it SKIP, STMd says delivered — and the recovery probes LMS on a
  NEW connection (never the pooled one): answering → `playlist index N` (twice at most in two minutes); not → the phone
  is told (`say`). It never runs through the queue.
  CACHE AHEAD, AS MANDARIN'S (`lib/phonefiles.js`, Mallard `StreamCache`/`PhoneAhead`/`CachePlan`): LMS hands a player
  ONE track ahead, so the phone asks `/api/phone/ahead` (LMS's own play order) and fetches each track by its LMS id from
  `/api/phone/file?id=[&q=opus]` (the file via LMS's `/music/<id>/download`, Range passed through; or Opus made once and
  kept in data/cache/phone-opus, LRU 2 GB) into its own LRU cache keyed `t<id>:orig|opus`. QOBUZ'S AND TIDAL'S TOO with
  Mallard helper in LMS (`lib/phonestreams.js`, item 59, owner's choice): ids `qobuz-<n>`/`tidal-<n>` from the queue
  row's address, their stream from `<player> mallard stream`, fetched HERE (the signed address never leaves the server)
  and ONLY for a track seen in a phone's queue; core `PhoneStream.TRACK_ID` takes them. `identify` tells the phone
  which track each `strm s` is (`track_id`), so it plays it from its cache WHEN IT HOLDS IT WHOLE (else the player's bytes); a streaming service's track or a
  part-way start (a seek) has none and plays as the player's bytes. Relative addresses, resolved at open: a track
  cached at home plays away.
  THIS PHONE'S VOLUME IS THE PHONE'S (Mandarin's rule): the server sets every phone player fixed at 100%
  (`digitalVolumeControl 0` + level 100, `playerUp`), and Mallard's `ServerClient` hands every volume call for this
  phone's player to `ThisPhone.volume` (`PhoneVolume.kt`: Android's media volume, or the USB DAC's level) instead of
  the server; `/api/zone-state` for it carries the phone's level. Never send it to LMS. AT HOME, Mallard names itself
  (`X-Mallard-Device`) and `/api/zones` lists its own player (`macFor`, = core `ThisPhone.playerId`) as "This phone",
  last; choosing it says hello (`PhoneZone.here`), choosing a room says goodbye (`leaveHere`).
  OFFLINE, THE PHONE PLAYS ON (items 106-108): away, a tunnel that misses is NOT "home" (core Route.afterTunnelLook — home
  stopped the player); with the event channel down, PhoneRelay appends the next of Lyrion's queue that the cache holds WHOLE
  (core OfflineQueue: the order PhoneAhead asked, never skipping one; its own items have NEGATIVE numbers, never reported);
  back in touch it POSTs /phone/at (track, ms, playing) and Lyrion goes there; for RESYNC_MS Lyrion's stop and its restarts
  of that track are its jump, and the restart at the phone's place is taken up (alias), never started again. The screens
  for this phone's room show its OWN player (PhoneNow over RoomState.polled; ThisPhone.transport acts on it first).
  A NETWORK CHANGE NEVER STARTS PLAYBACK (item 60): a goodbye while LMS thinks the player plays makes LMS keep
  `playingAtPowerOff` and resume on the next hello. So `bye` PAUSES it in LMS first (`quiet`, at most `QUIET_MS` 2 s),
  `playerUp` sets `powerOnResume PauseOff-NoneOn`, relayrecover asks `mode ?` and starts nothing unless it plays, and
  Mallard tells LMS of its OWN pauses (noisy, focus loss; Stop too); only a FRESH add calls `play()` — an error skip or a
  non-fresh add to an idle player only prepares.
  AWAY, EVERY SCREEN'S ROOM IS THE PHONE'S (Mandarin's AwayRoom): core `AwayRooms` rewrites any room a request names
  (`zone`, `zone_or_output_id`, `/api/lms/player/<id>/…`) to this phone's player in `HttpTransport` while
  `ThisPhone.awayRoom` names it — so a screen opened on a room at home follows the phone with nothing chosen by hand.
  Never reopen screens instead. The reach banner never shows on ONE miss or while `Away.busy` (the way changing): two
  misses in a row, Mandarin's rule. At home the phone's Tailscale stays joined while the app is on screen or This phone
  plays, so going away is at once (Mandarin's keepReady).

## Gotchas worth remembering

- THE SHELF (`/shelf`, ported from the Roon build): a page of its own (`public/shelf*.js|css`, `shelf.html`,
  `shelf-off.html`), the whole library sent once by `/api/shelf/albums` (`lib/shelf.js`, `lib/shelf-routes.js`) and
  filtered in the browser. OFF BY DEFAULT (`features` id `shelf`): off, `/shelf` serves `shelf-off.html` and the list
  answers 403 WITHOUT reading the index — test that by counting reads, not by a hidden row. The switch is
  `/api/settings/shelf`, which the web app (`shelf-entry.js`: menu row + Settings → Shelf) and Mallard (Settings → Shelf) both
  read. No `/api/live` here: the page re-asks the list every 30 s with its signature and is told `same`. Its player
  bar polls ADAPTIVELY (2 s playing / 6 s not), never the Roon build's fixed 4 s. LMS has no catalogue numbers (sent
  null); release KINDS come from its `release_type` (tag W, 8.4+, ONE per album: the first a file names, so "album; live"
  is ALBUM) and `compilation` (tag w), mapped to Rouen's vocabulary by `lib/albumkinds.js`. Every tile can be LEFT OUT
  (tap: chosen → left out → off; a left-out one always wins), and Years is decades or single years: the web's
  `shelf-focus.js` and Mallard's `ShelfChoices.kt` hold the same rules (`lib/shelffocus.test.js` / `ShelfTest.kt`). Formats come from the album's first track (`fmtType/fmtRate/fmtBits` → `factsOf`, the
  Roon file codes the Formats tab reads). Every file stays under the 400-line watch: `shelf-touch.js` and
  `shelf-order.js` were cut out of the Roon build's `shelf.js` / `shelf-pick.js` for it, reaching the page's state
  through the hub as the other parts do.

- Artist strings split into separate clickable artists on ALL of " / ",
  "; ", ", ", " & ", " + " and feat./featuring/ft. (owner decision, v1.0.5 —
  band names containing " & " split too, knowingly; each part's artist page
  still lists the band's albums). Keep `lib/search.js` MAIN/ANY_SPLIT_RE and
  `public/app.js` ARTIST_SPLIT_RE in step. Artist identity comparisons go
  through `search.artistKey()` (stylization-folded: P!nk == Pink), display
  strings never do.
- Pitchfork review TEXT must never reach a client (UK-law compliance):
  score / Best-New-Music flag / link only. Review text comes ONLY from the LMS
  Music & Artist Information (MAI) plugin (`lib/albuminfo.js`).
  The generic apps engine WITHHOLDS text for plugins that carry Pitchfork review text (`REVIEW_TEXT_TAGS` in
  `lib/apps.js`: SimonArnold002's Pitchfork Reviews, whose rows' second line is the blurb): no subtitles, text rows
  or spoken answers on their pages. A new plugin that does the same goes in that set.
- Reviews / bios / artwork / artist photos come from the LMS MAI plugin
  (`musicartistinfo` albumreview/biography/albumcovers/artistphoto[s]); there is
  NO app-side Qobuz/Tidal streaming integration — those were removed (v1.0.15).
  Browsing/adding online-library albums is done on the SERVER via its own
  Qobuz/Tidal plugins; the app opens the LMS Material skin (`/material/`) in the
  embedded frame. NOTE: since the native browser landed, `server-browse-toggle`
  opens `window.__openQobuzBrowse()` in-app, NOT the Material frame. The
  `lib/labels.js` Qobuz label lookup is an unrelated PUBLIC web scrape (no
  account/API) and stays.
- Song/album LMS tag letters differ (`c` vs `j` for cover ids; see
  `lib/lms.js` TRACK_TAGS/ALBUM_TAGS comments) — check the comments before
  adding tags.
- `/api/queue` returns only current + upcoming tracks; `queue_item_id` is
  the REAL LMS playlist index (play-from-here/remove depend on it).
- THE QUEUE'S ⋯, TICKS AND GRAB PADS (item 193): web `queue-edit.js` (hooked by app.js loadQueue's `__queueDrawn`),
  Mallard `QueueScreen.kt` + `QueueParts.kt`; the menu's rows are ONE table (queue-edit.js QueueMenu = core `QueueMenu`,
  lib/queueedit.test.js / QueueMenuTest). A move is `/api/queue/move` (`queue_item_ids`, `before` | `place` next/end,
  `count` = the length as drawn → 409 when it changed, `play`) and `/api/queue/clear` (lib/queue-routes.js = ApiZones.pm):
  Lyrion moves ONE track per `playlist move <from> <to>` (out at from, in at to of what is left), so lib/queuemove.js =
  QueueMove.pm = core `QueueMoves` (the phone's own list, ExoPlayer moveMediaItem) plan the steps — never above the playing one.
- The music mount is READ-ONLY: never write artwork/metadata back to files or
  LMS. Owner album edits (`lib/albumedits.js`, `data/album-edits.json`) and
  rescued cover art (`lib/albumart.js`, `data/artwork/` + cache) live in the
  app's own DB, keyed by the ORIGINAL LMS title+artist so they survive
  rescans. Both are layered onto the LMS rows in `buildIndex` before
  `search.loadRecords`; a record carries `origTitle/origArtist/origYear/
  origImageKey` so "Remove edits" can restore LMS values. Rescued/edited
  covers use content-addressed `art-…` image keys served straight from disk by
  `/api/image` (a new cover mints a new key — immutable HTTP caching stays
  safe). Artwork sources, best-first: MAI `albumcovers` → Cover Art Archive by
  MBID (LMS tag M = release id) → MusicBrainz release-group search (artistKey
  fold, no disambiguation) → iTunes.
- Logging goes through the leveled logger `lib/log.js` (`makeLogger("tag")` →
  error/warn/info/debug/trace; `.child("sub")`, `.enabled(level)`). Level from
  env: `LOG_LEVEL` wins, else `DEBUG=1`→debug / `DEBUG=trace`→trace, else info.
  Prefer it over `console.*` in new code; pass a tagged `log:` into lib
  factories (lms/albumart/albuminfo already take one). Keep failure diagnostics
  at debug and per-request/per-command firehose at trace. COMPLIANCE: never log
  Pitchfork review TEXT — URL/score/status only. `setLogFile()` (called once in
  index.js) tees every line to a rotating file under `data/logs/` (8MB × 10
  archives, Roon-style); console output is unchanged so `docker logs` works.
- LYRION'S PUSH CHANNEL (item 59; `lib/lmscometd.js` → `lib/lmspush.js`, checked against Slim/Web/Cometd.pm): one
  long-poll session on `/cometd` (response channels MUST carry the clientId; `id` set on every subscribe). A player's
  status is pushed with lib/lms.js playerStatus's OWN tags (a test compares them) and `subscribe:30` (scrobble needs time
  moving), parsed by the same `statusState`; the 2.5 s poll skips a player while `lmsPush.fresh(id)` (pushed within
  35 s) and takes it back when pushes stop. Scan done / library changed / client new|disconnect → refreshConnection()
  now; `prefset plugin.state` → lmsChanged(). The POLL ALONE decides `state.connected`; a dead session only means
  polling as before. `/api/zone-state` is still a live call (a push lags a tap by 1.3–2.5 s).
- Transport polling is ADAPTIVE and must stay cheap: the phone app
  (`public/app.js` fetchState loop) and the wall (`public/display.js` pollLoop)
  poll `/api/zone-state` ~2s while playing, ~6s when paused/stopped (progress is
  interpolated client-side). `/api/zone-state` hits LMS live per call, so
  concurrent app+display polls are coalesced server-side (`playerStatusShared`).
  Don't reintroduce fixed fast polls.
  A request that changes what plays asks again AT ONCE: `public/play-watch.js` (wraps fetch) and Mallard's core
  `PlaybackChange.kt` (in `ServerClient.post`) hold ONE list of those paths — keep the two in step. Never a per-button poke.
- A SCREEN COMING BACK IS DRAWN AS IT WAS (owner, bug-list item 56): from what it last showed, at once, and read again
  quietly, redrawn only when what it SHOWS changed — compared by what is seen (names, covers, places), never by the
  engine's tokens, which are new in every answer (keep the newest tokens: they live 30 minutes). Web `screen-keep.js`
  (`__showsAlready`, `__listKeeper`), apps-browser.js's Back; Mallard `AlbumKept` (cleared when the albums move: an
  offset names another album after a rescan), core `AppMenuKeep`, HomeKept's `same()`. Don't bring back a "Loading…"
  over a screen that has something to show.
- STORED playlists (`playlists …` CLI) are a different namespace from the live
  player queue (`playlist …` / `playlistcontrol`). Every `playlists` command is
  server-global — pass `""` as the player id, NOT a real one. In
  `playlistcontrol`, `playlist_id:` is a SOURCE filter (load that playlist onto
  a player) and never edits the saved list.
- Lyrion has NO bulk playlist add: `playlists edit cmd:add` appends ONE track
  addressed by URL (there is no track_id form, and `title:` must NOT be sent —
  see below), so `/api/playlists/add` loops. That's why TRACK_TAGS carries `u` —
  the url is the only handle. The
  rejected alternative was playlistcontrol-into-the-queue + `playlist save`,
  which clobbers whatever is playing. A track with no url is skipped and
  counted, never fatal. `playlists new` on a NAME COLLISION creates nothing and
  returns `overwritten_playlist_id` — surfaced as `created:false` so the UI can
  say "added to the existing one" instead of implying a new playlist.
- THE ALBUM PAGE IS MALLARD'S (2026-11-29, owner: the phone web page "exactly as the Mallard android app in every
  way"; every tablet album view the Shelf's three columns). `public/album-page.css|js` draw it over app.js's modal
  through four window hooks (`__albumOpening`, `__albumShown`, `__albumExtrasShown`, `__albumButtons`): the sleeve
  centred (67vw up to 300), the facts line, the heart / Play Now / Queue / ⋯ row, Tracks | About tabs. THREE COLUMNS
  by the screen's SHAPE, not its turn — `(min-aspect-ratio: 9/10) and (min-width: 700px) and (min-height: 600px)`, so
  an opened fold (nearly square, a little taller than wide) gets them and an upright tablet doesn't; Mallard's core
  `AlbumWords.wide`/`columns` hold the same numbers, `shelf-open.css` too, and `lib/albumpage.test.js` /
  `AlbumWordsTest` run one table of screens. The 960px card and v1.0.85's full-bleed hero are GONE, so the two notes
  below (the split pill, the hero) describe history: the split pill survives only as app.js's fallback.
  A set's DISCS tab (item 91; web `album-discs.js` hides the Tracks list's own rows, Mallard `AlbumDiscPills.kt` + core
  `AlbumDiscs`, one table): shown only for two discs or more; a merged set's disc is its part's place (albumDetail `_disc`).
  A grid trap the e2e caught: a grid item sized by `aspect-ratio` alone, or a `-webkit-box` clamped title, tells the
  grid it is no height and everything below it slides up under it — say the cover's height outright.
- The album screen's PLAYBACK ROW is the app-Favourite heart plus one split
  pill (v1.0.79, owner decision; heart moved to the LEFT in v1.0.81 and back to
  the RIGHT in v1.0.82, where the pill also stopped stretching the full row):
  `[ Play Now | v ] [heart]`. The pill body plays now; the caret opens the
  app's ONE dropdown with Play next / Add to queue. The heart is a SIBLING of
  `#modal-actions`, not a child — the builders wipe that node's innerHTML — so
  its place in the row is decided by DOM order in index.html and nothing else. This REVERSES two earlier notes. (a) The heart used to be an icon in
  the modal chrome, "never a pill in `#modal-actions`", because on a Qobuz
  album it would sit beside the Qobuz heart meaning something else entirely —
  that hazard is real and is now carried instead by the two looking different:
  the Qobuz one is a LABELLED pill that paints pink, this one is a bare
  `--accent` heart that spells itself out in its title/aria-label. (b) The row
  used to be Play Now + Queue + a three-dots `.overflow-btn`; three controls
  for one decision, in a `flex-wrap: nowrap` row that could never have grown a
  fourth. `buildSplitPlayButton(main, items, label)` builds it, and draws NO
  caret when the menu would be empty — a dead affordance on the control the
  screen is built around reads as a broken button. The dropdown machinery is
  unchanged (`openOptionsMenu` → `.dropdown-menu` into `<body>`); it is closed
  from `closeModal()` and `openAlbum()` because rebuilding the row destroys its
  trigger. The Qobuz album path gets the same pill but NO "Play next" row: the
  plugin exposes only play and add, so offering one would be a button that
  lies. App favourites paint with `--accent`; the Qobuz heart stays pink —
  different colour, different system.
  Tiles mark app-favourites via `data-fav-key` + `.is-app-fav`, repainted by
  `window.__repaintFavMarks()` from `/api/favourites/keys` (that endpoint exists
  for exactly this — don't fetch the whole collection to mark a grid).
- The album modal's top corners: BACK at the top LEFT, a flex cluster at the top
  RIGHT. The × became a back chevron and moved left (v1.0.80) — a back
  affordance on the right reads as a dismiss. It keeps `data-close`, which is
  what actually wires it (it has no id, and `.modal-close` is only CSS + the
  safe-area test). It is pinned on its own, NOT a member of `.modal-chrome`, for
  the same reason `.modal-home` isn't: that cluster is an absolutely positioned
  containing block pinned to the RIGHT, so a `left` inside it measures from the
  wrong edge. Back and np-mode's Home share the left slot, which is safe only
  because np-mode hides Back.
  `.modal-chrome` (v1.0.79) holds Share and Edit as a FLEX row rather than
  buttons at hardcoded `right:` offsets. `flex-direction: row-reverse` means DOM
  order runs right-to-left, so Share is written first and sits hard in the
  corner. The point is that whichever button a mode hides or loses, the rest
  CLOSE UP: qobuz-mode hides `.modal-edit` and used to leave a 48px hole at
  `right: 108px`; np-mode needed an explicit `.modal.np-mode .modal-share {
  right: 12px }` to move Share into the ×'s spot; and Share taking that corner
  when Back left for the other side cost no rule at all. All three are now
  automatic — that is the whole reason the cluster exists, so don't reintroduce
  a per-button `right:`.
  The individual rules `.modal-close` / `.modal-share` / `.modal-edit` /
  `.modal-fav` must STAY STANDALONE AND INSET-FREE, even the ones that carry no
  geometry any more: `lib/safearea.test.js` looks each one up by exact selector
  text and hard-fails with "rule not found" if it is renamed, folded into a
  comma list, or given a `>` combinator. Vertical geometry is untouched — 12px
  top, 38px buttons, so `.modal-body`'s 64px top padding still clears them.
- Tiles built OUTSIDE `buildAlbumTile()` — the Qobuz search rows and the native
  Qobuz browser's grid — don't inherit its long-press, so they wire
  `window.__addLongPress` explicitly with `allowSelect:false` (no library offset
  to multi-select on). Any new bespoke tile builder must do the same or its
  albums silently can't be favourited.
- Album merges (`lib/albummerges.js`, `data/album-merges.json`) collapse the
  separate rows LMS makes for a multi-disc set. NOT like the label merge: labels
  are a derived projection, albums are the PRIMARY index. The collapse runs in
  `buildIndex()` AFTER the edit/artwork layering (so a renamed part still
  matches) and BEFORE `search.loadRecords` (which mints offsets and the maps).
  A merged record keeps `partIds` — every part's LMS album id in disc order —
  because LMS only understands one `album_id` at a time. `loadRecords` maps
  EVERY part id into `byId`, or the genre-facet remap and the album-of-the-day
  pick lose absorbed discs. `tracksForRecord()` and `playRecord()` in index.js
  are the only places that WALK `partIds` in order (`resolveMergeItems` reads
  `partIds[0]` for the primary's id); track identity is (offset, array
  index), so if the track list and the play path built that array differently
  the same index would mean different tracks — keep both going through
  `tracksForRecord()`. Parts key on normalised title+artist (durable across
  rescans); order is the USER'S selection order because an LMS album row
  carries no disc number (only tracks do, tag `i`). The merged title comes from
  `stripDiscSuffix()` on the primary part.
- DISC SETS MERGE BY THEMSELVES (owner, 2 Dec, item 79; `lib/discsets.js` = `DiscSets.pm`): one artist's albums whose
  titles differ only by a disc marker ("(Disc N)", "[CD N]", " - Disc N", "cd N", "Discs N of M", "(Disc N) (catalogue)", N up to 240; "(N)" or a bare
  trailing " N" with its 1 and 2 — the bare one only in one year, never after Vol/Part, never on the artist's own name — item 121),
  each number once, become a merge "auto:<style|artist|title>" at every build — never stored; `list()`/Merged albums show
  them, Unmerge puts the set in the merges document's `refused` (every writer of that document KEEPS it: ApiWrites
  `_mergesDoc`, albummerges `save`), renaming one stores it as the owner's merge, a disc in an owner's merge is left to it.
- Merge identity is the ORIGINAL LMS title+artist, never the displayed one
  (v1.0.51). The edit layer runs BEFORE `albummerges.apply()` and renames rows
  in place, so keying on the display title meant a rename changed the very
  string the key came from and the part fell out of its own merge. Rows carry
  `origTitle`/`origArtist` so both stages agree; `apply()` matches a row on
  EITHER key so pre-v1.0.51 merges still collapse. Renaming a merged album goes
  to the merge record (`albummerges.rename`), NOT to an album edit — an edit
  keys on a raw row and renaming that row is what broke it; year/artwork still
  layer onto the primary part because they don't touch the key. `apply()` sets
  the merged row's `origTitle`/`origArtist` from the primary part, or
  `search.indexRecord` would default them to the synthesised merged name that
  matches no album. `/api/albums/merge` takes each item's `offset` and resolves
  it server-side; an item that is itself a merge expands into that merge's
  parts AND carries its name over, so growing a set keeps both.
- A merge repair may only ever move the ARTIST half of a key, NEVER the title
  (v1.0.53). The title comes from the file's ALBUM tag; the artist is what LMS
  re-derives. v1.0.52 accepted a stored-id hit with no identity check, so a full
  rescan — which renumbers ids AND re-detects artists, i.e. exactly when repair
  runs — could hand a part whichever album now holds its old id. That album
  VANISHED from the library into someone else's merge and the merge file was
  rewritten with its key, unrecoverable except by unmerging. Repairs now require
  an exact normalised-title match; a moved artist additionally needs
  corroboration (another part still matching exactly, or the WHOLE set
  resolving) or it is refused.
- Owner-supplied artwork URLs go through `assertAllowedArtUrl()`, not
  `assertPublicUrl()` directly (v1.0.53): the MAI plugin returns cover
  candidates as URLs ON THE LMS HOST, which is nearly always a private address.
  Guarding those blindly made every MAI candidate unsavable — a bug that had
  been live since the guard landed. The LMS host is exempt because it is the
  server we are configured to talk to, not a caller-chosen target; everything
  else is guarded as before.
- Merge parts SELF-HEAL across a rescan (v1.0.52). The part key is
  title+artist and the ARTIST half is SCAN-DERIVED — `lib/lms.js` takes
  `row.artist || row.albumartist`, and a rescan re-runs various-artist
  detection and re-reads ALBUMARTIST/ARTIST, so a disc can come back as
  "Various Artists" with its title untouched and the key matches nothing.
  `apply()` therefore tries, in order: exact key (orig then current) → the
  stored LMS album `id` (survives a "new and changed" scan; a full rescan
  renumbers) → an UNAMBIGUOUS title match (exactly one album in the library
  carries that title). Anything recovered is written back via `healParts()` so
  the next rebuild is an exact match. It must never guess: two albums sharing a
  title with different artists is precisely the case that has to be left alone,
  because a wrong absorb HIDES an album. Album edits, rescued artwork and
  favourites key on the same fragile pair and have the same exposure — they
  just have no repair pass yet.
- NOTHING used to notice a rescan started outside the app (v1.0.52).
  `state.server.lastScan` was read only by `indexCacheSig`, and the only
  post-scan refresh was client-side (`watchLmsScan` → `POST /api/reindex`),
  which needs the page open and the scan to have been started from the app. A
  scan run from LMS's own web UI or on a schedule left a pre-scan index for up
  to `INDEX_MAX_AGE_MS` (12h). `indexScanStamp` records the lastScan each index
  was built from; `refreshConnection` rebuilds when it moves, and
  `ensureIndex()` treats a changed stamp as stale.
- STREAMING ALBUMS IN THE LIBRARY come ONLY from LMS's Online Music Library
  integration (v1.0.86, verified against slimserver and plugin-Qobuz source).
  It imports each service's FAVOURITE albums into the `albums` table
  (`extid qobuz:album:<id>`). The client-less `albums` query includes them,
  with no library_id and no remote filter, so never add a filter there.
  - **Why they can be missing:** the integration is off; its per-service
    switch `plugin.onlinelibrary:enable_PLUGIN_QOBUZ` is 0, which LMS sets
    PERMANENTLY if it ever polled with no account signed in; or they were
    never favourited (only browsed in the plugin, as Material shows them).
  - **Why the app could miss them:** imports run from LMS's POLLER without a
    rescan, so `lastScan` isn't known to move. `refreshConnection`
    therefore also compares the album count (`albums 0 1`) every
    `ALBUM_COUNT_CHECK_MS` (5 min, env-overridable for tests) and rebuilds
    when it moves.
  - **Saying why:** `/api/library/online` composes the explanation SERVER-SIDE,
    so the web app and Mallard (Settings → LMS server) say the same thing.
    Owner rule: the two apps MIRROR each other.
- Streaming services are GATED ON THE SERVER'S ACTUAL STATE (v1.0.51). Three
  states, and no single LMS command reports all three: plugin absent (the
  `<tag> items` verb was never registered, so LMS logs "not dispatchable" and
  CLOSES THE SOCKET — it surfaces as a rejected rpc, not an error payload),
  present but logged out (XMLBrowser hoists the plugin's `type:"textarea"`
  credentials row out of the list, so you get count:0 + `window.textarea`), and
  usable. `lms.serviceStatus(tag, playerId)` does `can <tag> items ?` then one
  root fetch. `can` is ADVISORY ONLY — a server that doesn't answer `_can` must
  not have its plugins declared missing, so null falls through to the root
  probe, which is authoritative. `apps 0 999` enumerates enabled app plugins
  but CANNOT see login state (neither the Qobuz nor Tidal plugin declares a
  `condition()`). `/api/services` (`lib/services.js`) caches for 5 min and coalesces concurrent
  probes; a probe that FAILED (no answer: Lyrion restarting or slow) is not an answer — the service keeps what was last
  known of it and is probed again within a minute (ITEM 57: answered from what is kept without waiting, a stale list
  probed behind it; `known:false` before any answer, and the clients keep their rows; probed by the 2.5 s poll as soon
  as a reconnect — `lmsChanged()`, also the apps engine's reset, after a plugin change or `restartserver` too — has a
  player, every 10 s for two minutes after it, when a menu back empty with no sign-in prompt is NOT an answer; the apps
  list never keeps "none"; web `menu-services.js` and Mallard `MenuKept` keep the rows on the device and ask again as
  the menu opens); `requireService()` fronts every `/api/qobuz/*` route so an unusable
  service answers 503 `{unavailable:true}` instead of a raw socket-error 500.
  The client hides the side-menu entry and the tile heart, and skips the
  external Qobuz search entirely. The Qobuz SOURCE BADGE stays — the album
  really did come from Qobuz, and hiding it would make an online album look
  local; the heart goes because it is an action against an account that isn't
  there.
- The app's favourites are MIRRORED INTO LMS's OWN Favorites (v1.0.83, owner
  decision). Still two stores, and ours is authoritative: it can hold an album
  that is not in the library at all, keys on title+artist so it survives a
  rescan, and is what the heart paints from. The LMS write RIDES ALONG and is
  best-effort — it must never fail the local favourite — but it is never
  silent either: `syncFavouriteToLms()` returns a `reason` CODE
  (ok/no-address/not-connected/failed) and the client words each differently.
  "no-address" is the EXPECTED answer for a catalogue album the library has not
  scanned — LMS has nothing to point a favourite at — so it reads as
  information, not an error; matching on message text to tell those apart would
  break the first time a string changed.
  Verified against the LMS source (`Slim/Plugin/Favorites/Plugin.pm`):
  every `favorites` verb is needs-client 0, so the player id is `""`, NEVER a
  real one. `add` takes url + title and nothing else worth sending (icon is
  re-derived on load for `db:`/`file:` urls; hotkey is dead). `add` does NOT
  de-duplicate on the CLI path — the Perl API does, `cliAdd` bypasses it — so
  `favouritesAdd()` reads the list back first or a second tap makes a second
  entry. `delete` accepts `url:` as well as the documented `item_id:`, and the
  url form is the only stable handle: `item_id` is a POSITIONAL index that
  shifts when anything before it is removed. `favorites items` returns urls
  ONLY with `want_url:1`, and must NOT be sent `menu:1` — with it XMLBrowser
  replaces a `db:` item's url with a coderef and then omits it, so every album
  favourite comes back with no url. A bad param is a status error, which
  `JSONRPC.pm` answers by CLOSING THE SOCKET — it arrives as a bare "socket
  hang up", the same shape as the missing-playlist-dir case. The Favorites
  plugin is `enforce`d in its install.xml and cannot be disabled, so there is
  no "is it installed" probe to write.
- The URL an album favourite is filed under is `extid || db:album.title=…&
  contributor.name=…` (`Slim::Schema::Album::url`), matched by EXACT STRING —
  so the escaping has to be LMS's. LMS bundles its own `CPAN/URI/Escape.pm` and
  puts it first on `@INC`; its unsafe set is `[^A-Za-z0-9\-_.!~*'()]`, exactly
  `encodeURIComponent`'s — so that is the escaper, and `!*'()` must stay
  literal. `favouriteUrl()` therefore PREFERS the server's own answer: LMS 9.0
  puts `favorites_url` on every `albums` row ungated by any tag, carried
  through `albumRecord` → `indexRecord` as `favUrl`. Reconstruction is the 8.x
  fallback only. The artist half is the ALBUM's contributor (tag `a`), not
  `row.artist || row.albumartist`, and `origTitle`/`origArtist` are used rather
  than the display strings — an owner edit renames the row in OUR index while
  LMS still knows the album by its scanned name. The record is resolved by
  OFFSET when the client sends one: `findRecordByName()` goes through
  `search.normalize()`, which folds a symbol-only title to nothing and would
  answer null for exactly the albums v1.0.82 rescued.
- THE HEART MEANS EXACTLY ONE THING (v1.0.82, owner decision): "favourite, in
  my collection", i.e. `lib/favourites.js`. The Qobuz control that used to be a
  second heart — save this catalogue album to the QOBUZ ACCOUNT — is now a
  PLUS, with a tick for "already in the account": `setHeart()` in app.js still
  has its old name (six call sites) but paints `＋ / ✓`, and the album modal's
  pill reads "＋ Add to Qobuz" / "✓ In Qobuz" instead of "♡ Favourite". Smart
  Picks had already settled this convention with its `＋ Add` button; the
  Qobuz surfaces now match it. `--heart` (pink) is likewise RESERVED for the
  app's own favourite — `.modal-fav.is-fav` and `.album-fav-mark`, and nothing
  else. The Qobuz plus paints `--accent`. Before this both systems painted
  pink and were distinguished only by position, which is why the album modal
  putting them in one row was a problem worth solving rather than styling
  around.
- A favourite key must survive a title with NO ALPHANUMERICS (v1.0.82).
  `norm()` strips everything outside `[a-z0-9]`, so "<|°_°|>", "+", "!!!" and
  "÷" all fold to the empty string and `keyFor()` answered null — which meant
  the album could not be favourited AT ALL: `has()` was false so the heart
  painted hollow forever, and `toggle()` bailed with `return false`, which the
  client reads as the NEW state and reported as "Removed from Favourites".
  A failure wearing the wording of the opposite success, on real albums
  (Caravan Palace, Ed Sheeran, !!!). `keyFor()` now falls back to `symFold()`,
  which keeps the symbols. The fallback is on the TITLE ONLY, deliberately:
  the title is what gated null, so it can only rescue albums that had no key
  and therefore no stored row — doing the same on the artist would MOVE the key
  of an already-stored favourite by a symbol-named artist and strand it.
  `public/app.js` carries a SECOND COPY of `keyFor` (no build step, and the
  client decides which hearts paint filled), so `lib/favourites.test.js`
  extracts that copy and runs both over one table — a change to either alone
  fails the build. Album edits, rescued artwork and merges key the same way and
  have the SAME defect; only favourites is fixed.
- A STREAMING ALBUM IN ITS SERVICE'S LIBRARY (owner, 30 Nov; `lib/streaminglib.js`, GET/POST /api/streaming/library, web
  `streaming-lib.js`, Mallard core `ServiceLibrary`): named by offset (extid), url (tidal://album:<id>) or Qobuz token.
  TIDAL: `tidal_info items … type:album id: menu:1` — the row's go `tidal_action add|remove` second word IS the state;
  the change is fire-and-forget, so it is held a minute. Qobuz: the favourites list says the state (rows carry no id;
  `lib/qobuzfavcache.js`: a walk that fails or stops part-way is NULL, never "none", and never replaces the last good
  read — item 58, every album flipped to ⊕);
  the album menu's own Add/Remove row changes it. While not in the library, the heart's place is a ⊕ (Add); ⋯ has Add
  to / Remove from X library. This replaces the album modal's "＋ Add to Qobuz / ✓ In Qobuz" pill described below.
- Favourites (`lib/favourites.js`, `data/favourites.json`) are THIS APP'S own
  collection, nothing to do with the Qobuz heart (which writes to the Qobuz
  account). Keyed on normalised title+artist like album edits, because ids and
  offsets move on a rescan and a catalogue album has neither — so a favourite
  can hold an album that isn't in the library at all. `/api/favourites`
  re-resolves each one to a CURRENT offset by title+artist; a null offset means
  "not in the library right now", which the UI must handle rather than opening
  nothing.
- THE LONG PRESS IS ONE, FOR EVERY DEVICE (item 194, `public/long-press.js`, `window.__addLongPress`; app.js's
  `addLongPress` calls it): pointer events, the mouse's LEFT button / a finger / a pen, 500 ms, a 10 px wobble allowed,
  the release's click SWALLOWED in the window's capture phase (only trusted clicks: a script's own `a.click()` passes).
  Never add a per-caller click swallow (artists-wall.js had one). Web long presses follow Mallard's screens: an Apps
  tile/row opens its row menu (a tile's `__longPress` hook overrides buildAlbumTile's), a Queue row starts choosing.
- Long-press on an album tile ENTERS MULTI-SELECT (v1.0.50, reverting v1.0.45's
  context sheet), and only for a tile with a library `offset` — every batch
  action keys off it, so `handleAlbumTileSelect` returns early without one. A
  Qobuz catalogue tile still gets `window.__openAlbumSheet` (always with
  `allowSelect:false`): it is the only way to favourite a catalogue album from
  the screen you found it on. A playlist/Live-Playlist tile (`.is-playlist`,
  no offset, no token) gets NOTHING — it isn't an album. Long-press while
  ALREADY selecting just toggles. Track rows are unchanged.
- The album selection actions live in a TOP-BAR OPTIONS DROPDOWN, not a bottom
  bar. `#album-select-row` REPLACES `.topbar-row` while selecting (so the grid
  never shifts), and it works on every album grid for free because it is part of
  the global top bar. The old `#album-action-bar` was five text buttons plus a
  cancel in a `flex-shrink:0` row — `flex-wrap` could not save it and Merge fell
  off a phone's right edge; a vertical list cannot overflow. The menu is
  rendered into `<body>` with fixed positioning off the button's rect: `.topbar`
  is its own stacking context, so a nested menu could not sit above the
  full-screen dismiss backdrop. Do NOT write the "N selected" readout into
  `#album-count` — the Library wall rewrites that on every page fetch;
  `#album-select-info` exists for it. Teardown lives inside
  `exitAlbumSelectMode()` so all ~15 call sites get it without edits.
  Multi-favourite is add-only EXCEPT when the whole selection is already
  favourited, when the row flips to Remove (`/api/favourites/remove-multi`) —
  long-press no longer reaches the sheet's un-favourite, so the menu carries it.
- `window.__albumAction(items, kind)` is the one way to play/queue a set of
  albums from anywhere. Library albums go by `offset` through `/api/play-multi`;
  Qobuz catalogue albums have no offset and replay by token. When mixing, only
  the FIRST item may honour `play_now` — the rest must append or each would wipe
  the one before.
- The Home "Library" row follows the Library wall's SORT (not its Focus facets —
  the row is labelled "Library" and links to the whole thing, so silently
  filtering it would surprise). `applyLibView()` marks it stale; `showHome()`
  reloads it.
- Multi-select is TWO independent systems. Albums: `albumSelectMode` +
  `.album.is-selected` + `#album-select-row` (the top-bar Options row, v1.0.50 —
  the old `#album-action-bar` is gone), entered by long-press, and a tap in
  select mode toggles selection even on tiles with a custom onClick (Home
  carousels, Library wall) — EXCEPT a tile with no `offset`, which can't be
  selected and so opens as usual rather than being inert. It must be cleared on every view change —
  `showHome`/`showLibraryWall`/`exitLibraryWall`/`showUnplayedWall`/
  `exitArtistView`/search/labels — or the bar strands over the next screen.
  Track selection has its OWN control (`.t-check`) at the RIGHT of each row —
  a hollow ring, a filled tick when picked — and ONLY that control toggles.
  The row body deliberately does nothing while selecting: a track line carries
  clickable artist links, and a row-wide hit area made following one a coin
  toss. Keep the 44px padded tap target; the ring is drawn on `::before`.
  Tracks: `trackSelectMode` + `.t-row.is-picked` + `#track-action-bar`, scoped
  to the open album modal and reset by `closeModal()` AND `openAlbum()`.
  Deliberately NOT `.is-selected` — that selector is shared with the
  labels-merge `.label-tile.is-first-selected` flow. Long-press only on rows
  built by `fetchAlbumDetail()`; `fetchQobuzAlbumDetail()` rows share `.t-row`
  but have no album offset, so they must stay unselectable.
- The client is never given LMS track ids — track identity is (album `offset`,
  array index). `/api/play-track` and `/api/play-tracks` therefore re-read the
  album and resolve indices POSITIONALLY, with a 409 when nothing resolves; the
  batch endpoint skips indices that have gone out of range rather than failing
  the whole request (a rescan mid-selection must not lose the valid tracks).
- Cold-open cost is dominated by the INDEX, not the connection. The built
  index is cached to `data/index-cache.json`, keyed on LMS's own `lastScan` +
  album count, so a restart doesn't re-page the library; pages are fetched with
  bounded concurrency; and `lib/lms.js` uses ONE pooled keep-alive agent (Node's
  default is keepAlive:false, so every call was a fresh TCP handshake). The
  2.5s poll already self-heals, so "the connection never dies" — don't add a
  reconnect layer, cut work instead.
- "Date added" has NO album-level LMS tag, and `sort:new` is capped by the
  server's `browseagelimit` pref (default 100 albums — rows AND count), so it
  cannot drive a full-library sort. The plugin reads it from Lyrion's database
  (Library.pm `facts`, item 186): the album's earliest `tracks_persistent.added`
  (when Lyrion first saw the track, kept across a clear-and-rescan; on the very
  first scan the file's date), as LMS's own New Music orders — NOT
  `tracks.added_time`, which is only when this scan made the row (and tag `D`,
  which the old server's track sweep read). Unknown `addedAt` is held out of
  the ordering exactly like an unknown `year`.
- Album of the Day / Label of the Week are PERSISTED (`lib/homepicks.js`,
  `data/home-picks.json`) keyed by date / ISO week. Both used to be positional
  (`pool[hash(period) % pool.length]`) over an in-memory array rebuilt on every
  restart, and the label's cache invalidated whenever the label map GREW — which
  the background scan does for as long as it runs. Store the stable IDENTITY
  (album id, label key), never the position, and re-validate on read so a pick
  that no longer exists is re-picked rather than returned.
- Focus facets come from ONE table, `libFacetDefs()` (v1.0.55). Counting
  (`/api/library/facets`) and filtering (`libraryView`) call the SAME `values()`
  function per facet, because they used to be written twice — three bespoke
  `if` blocks against three hand-built Maps — and could silently disagree about
  what a count meant. Adding a facet is now one entry. An album with no value
  returns `[]` and matches only while that facet is unselected.
- Facet values are STRINGS end to end, and a leading `!` means EXCLUDE
  (`facetMatch()`): excludes always win, and a selection made only of excludes
  needs no positive hit. Never parse a facet value — `sanitizeView()` in
  lib/liveplaylists.js used to `parseInt` the decade, which destroyed `!1990`
  before the matcher saw it; validation must split the prefix off, check the
  value, and put it back. The same strings persist into Live Playlists, so the
  wire shape, the stored shape and the matcher agree by construction.
- `addedAt` is epoch SECONDS (LMS tag `D`), not milliseconds. The "Added in the
  last" facet compares it against `Date.now()`, so it must scale first — the
  first cut didn't, and every album read as ~55 years old so no window matched.
  Its windows NEST deliberately: an album returns every window containing it,
  so picking "3 months" can't exclude what arrived this week.
- The Library wall (`/api/library/albums`, `/api/library/facets`) is the ONLY
  deterministic browse — every other wall is a random sample. Semantics mirror
  the Roon build: facet values OR within a group, groups AND together; `dir`
  literally reverses the comparator for every sort; ties break on `sortTitle`
  so equal-ranked albums can't reshuffle between pages. TRAPS: (a) `year` must
  NOT be a plain reverse — undated albums are held out, sorted separately and
  appended, or "newest first" floats every undated album to the top; (b)
  `random` uses `seededRank()` (a pure hash of title+artist+seed), never
  Math.random(), so paging is stable with no stored permutation; (c) offset
  clamps to `total`, not total-1 — asking past the end returns an empty page,
  which is how the client's infinite scroll detects the end (it never does
  offset+count<total arithmetic). Sorted views are memoised per parameter
  combination, keyed partly on `index.builtAt` so a reindex invalidates them.
- `search.sortKey()` powers A-Z ordering ("The Beatles" files under B) and is
  DISTINCT from `normalize()` (search matching) and `artistKey()` (identity
  folding) — don't collapse them. `sortTitle`/`sortArtist` are precomputed at
  index time and must be recomputed in `reindexRecord()` when an owner edit
  renames an album, or it stays filed under its old name.
- Play history (`lib/plays.js`) is a title-keyed JSON log capped at ~13 months
  / 5000 rows, so "Most played" / "Last played" are approximations over recent
  history, NOT all-time, and two albums sharing a title share a bucket. The
  Library sort notes say so — keep any new UI equally honest.
- Album genre is its FIRST TRACK's, read in the background track sweep (`albumAddedTimes`, `titles … tags:…g`) beside
  its format. LMS's `albums` query has NO genre tag (verified in Slim/Control/Queries.pm albumsQuery) — the old belief
  that tags g/G carried it left every album genre-less, the Shelf's Genres tab and the genre facet empty. The
  added-times cache marks `withGenres` (and `withChannels`), so an older cache re-sweeps. An album LMS gives no genre drops out of the facet.
- Qobuz albums' RECORD LABELS come from LMS's own album info first (`lib/lmslabels.js`: `albuminfo items` → the Qobuz
  plugin's "On Qobuz" section → "Music Label: …"), owner request; the public qobuz.com scrape stays the fallback.
- Live Playlists (`lib/liveplaylists.js`) store a saved LIBRARY VIEW, never a
  track list — opening one re-runs `libraryView()`, so there is no second query
  engine. The rule vocabulary is INJECTED from `LIB_SORTS` so a saved rule can
  never name a sort the Library doesn't implement, and every record is
  re-sanitised on READ (not just on write) so an old or hand-edited file
  degrades instead of breaking. Facet values are STRINGS end to end.
  Three traps, all pinned by tests: (a) the edit target must be a PARAMETER of
  `openLibFocusSheet`, never module state, or an abandoned edit silently
  overwrites the next playlist you save — and the Focus pill must call
  `() => openLibFocusSheet(null)`, since a bare handler receives a click Event
  that would arrive as an edit target; (b) opening Edit must apply the saved
  rules WITHOUT persisting them, restoring the user's own view on any dismissal
  (X, backdrop, or a footer button that doesn't commit); (c) saving under an
  existing NAME with no id is a save-over, not a new playlist, and the 50-item
  cap applies only to genuinely new records so edits still work when full.
- Whole-house actions (pause / mute / unmute EVERY zone) live in the ZONE
  PICKER, above "Play on", under an "All zones" heading — not in the side menu
  (v1.0.56). Three menu rows took the list to 16 items / 905px of content and
  pushed Settings off the bottom of a phone. They belong with the zone picker
  anyway, since that is where "which zones" is already the subject. Both
  pickers carry the section (`#mt-zone-popover` and `#np-device-popover`);
  the handler is ONE delegated `[data-all]` listener at app.js top level,
  because those two popovers live in separate sibling IIFEs.
- The side-menu drawer is `height: 100dvh` (with `100%` as the preceding
  fallback) and its bottom reserve lives on `.menu-list`, NOT on `.menu-drawer`
  (v1.0.56). `100%` resolves against iOS Safari's LARGE viewport, so the last
  row sat under the retracted toolbar however far you scrolled; and
  `padding-bottom` on an `overflow-y:auto` container is not added to scrollable
  overflow in WebKit, so the reserve there bought nothing. NOTE: headless
  Chromium reproduces NEITHER — it has no retracting toolbar and no safe-area
  inset — so a Playwright hit test PASSES on the broken build. Verified by
  running the new test against the pre-fix commit. The e2e guards the other
  half (a menu that outgrows the screen); the iOS half is guarded by the CSS.
  Keep the menu under ~800px of content on a 375x667 phone.
- THE MODAL FAMILY MUST **NOT** CARRY `env(safe-area-inset-top)` (v1.0.78).
  `.modal-close`, `.modal-share`, `.modal-edit`, `.modal-fav`,
  `.modal.np-mode .modal-home` and `.modal.np-mode .modal-body` use plain
  12px/14px, and `.modal-body` uses the plain `padding: 64px 18px 40px`
  shorthand. (Since v1.0.79 the top-right three of those get their 12px from
  the `.modal-chrome` cluster that holds them, and `.modal-fav` from the
  playback row — same numbers, same inset-free geometry; the rules themselves
  still exist standalone because the test looks them up by name.)
  THIS REVERSES v1.0.69 AND v1.0.70, which were wrong: the owner's
  report was that the now-playing screen and the screens with the mini
  transport were "not OVERLAYING the iOS safe zone", and those releases read it
  backwards — a top inset pads content OUT of the safe area, which is the
  opposite of what was asked, and it pushed the whole screen down the display
  by the status-bar height. HOW IT WAS FINALLY FOUND: the Roon build's
  **v1.6.50** is the last version that displays correctly on the owner's phone;
  diffing it against Roon v1.7.43 (which carries the same fault as ours) shows
  every one of these top insets present ONLY in the broken version, and nothing
  else in the vertical box chain differing. Our six rules are now byte-equal to
  v1.6.50's. The insets that REMAIN are in v1.6.50 too and are correct —
  `.topbar`, `.filter-bar`, `.filter-panel`, the browse-sheet pin,
  `.menu-drawer`. BOTTOM insets are untouched everywhere: the home indicator is
  a real obstruction. Pinned by `lib/safearea.test.js`, a STATIC test, because
  headless Chromium has no notch — every inset resolves to 0 there, so a rule
  that wrongly carries one measures identically to one that does not.
- FOUR RELEASES OF WRONG FIXES SIT BEHIND THAT ONE LINE — don't repeat them.
  v1.0.69/70 added padding inside the panels; v1.0.75 re-sized the panel off
  its fixed parent instead of `dvh`; v1.0.76 added a `--app-gap` runtime shim
  that moved every full-screen fixed container off a `visualViewport`
  measurement, and switched the status-bar style. All four measured GREEN in
  every harness and all four failed on the device, because each was reasoning
  about a symptom from geometry that was already correct. v1.0.78 removed the
  shim and the standalone height overrides entirely. THE LESSON: when a display
  bug only shows on the owner's phone, do not theorise about iOS — find the
  last build that worked and diff it. `git -C /workspace/musicd-remote show
  v1.6.50:public/style.css` is two commands and would have ended this in one
  pass. The status-bar style stays `black` (not `black-translucent`): that part
  of v1.0.76 is independently right, since `black` lays the web view out below
  the status bar as an ordinary viewport, which is the geometry v1.6.50 gets.
- OPT-IN FEATURES are gated so the WORK stops, not just the paint (v1.0.72,
  `lib/features.js`). Labels and Smart Picks both reach the network on their
  own schedule, so both default OFF. The gates: ONE funnel for Smart Picks
  (`kickSmartPicks`, and the check sits ABOVE the `force` handling — the
  rebuild button is reachable from any client showing a stale settings pane);
  the labels gate wraps the reseed+scan at the index rebuild, the hourly
  auto-rescan tick, and every write/network route (409). `startSmartPicksMaintenance`
  returns null while off, so there is not even a timer; the settings route
  starts/stops it so enabling needs no restart. TWO DELIBERATE DIVERGENCES from
  the Roon build, both because its version has the defect: (a) SEARCH is
  explicitly gated rather than relying on `labelsIndex.map` being empty — the
  reference relies on emptiness and has a live path that fills the map anyway,
  silently un-omitting labels; (b) the flag is THREE-VALUED (true/false/ABSENT)
  and absent infers from evidence of prior use, so an upgrade cannot switch an
  existing install off — and an UNREADABLE store defers rather than answering
  "no", because writing that down would switch someone off permanently and
  repairing the store would not undo it. Test the gate by COUNTING OUTBOUND
  REQUESTS, not by checking a row is hidden.
- Playlist track rows carry ARTWORK and play FROM THAT TRACK (v1.0.74). The art
  was already on the wire — `/api/playlist/tracks` has returned `image_key` per
  track since it was written — and was simply never drawn. A playlist is the one
  list where consecutive rows are usually DIFFERENT albums, which is why the
  cover and the `artist · album` sub-line matter there and not on an album
  screen. `/api/playlist/play-track` is TWO STEPS because LMS has no "load this
  playlist starting at track N": `playlistcontrol load` then `playlist index N`,
  the same shape as /api/play-from-here. The index is BOUNDS-CHECKED against the
  loaded queue rather than trusted — a playlist can be edited from LMS's own web
  UI between the list being drawn and a row being tapped — and an out-of-range
  index plays from the top rather than erroring, because a tap that clearly
  meant "play this" should not become a dialog.
- Random album radio IS in Settings → Playback again (v1.0.73), reversing the
  v1.0.7 removal. That removal's stated reason was "the backend route was never
  ported" — `lib/radio.js` and `/api/radio` exist now and the feature is live,
  so the reason is spent, and the pill on the now-playing screen was its only
  entry point. It does NOT duplicate DSTM: the two coexist by design, radio
  standing down while LMS's own Don't Stop The Music is on for that player.
  The switch is PER ZONE and follows the zone picker directly above it —
  showing another zone's state there would be worse than not showing it.
- `libView.prefix` must be held OUT of `saveLibView` (v1.0.73). Stringifying
  the whole object persisted it while the loader's sanitiser dropped it again,
  so the stored view churned between two shapes for the same view and the
  Live-Playlist "abandoned edit restores your own view" test caught it.
- The Library NAME FILTER matches on `sortTitle`/`sortArtist` (v1.0.73), i.e.
  `search.sortKey` — the SAME fold A-Z ordering uses, so "The Bends" is found
  under "be". A filter that disagreed with the order it filters would be its
  own bug. It matches title OR artist, is folded server-side into the cache
  signature (an empty prefix must not be set, or the same view gets two cache
  entries), and `libView.prefix` is deliberately NOT persisted: a filter set to
  find one album must not still be narrowing the Library next session with
  nothing on screen to say why. The input is DEBOUNCED — a query per keystroke
  re-fetched a screenful of covers for states nobody asked to see.
- "Recently played" reads the play log's NEWEST rows (v1.0.72,
  `playsLog.recentAlbums`). Two things it must not do: (a) key on title alone
  — "Greatest Hits" is not one album, so it folds on title+artist; (b) confuse
  its 30-day DISPLAY window with the log's ~13-month RETENTION. "Not played in
  6 months", the play-count sort and Focus→Never-played all read further back,
  and the sibling Roon build shipped exactly that conflation and destroyed a
  year of history on one Home visit. It sorts by `ts` rather than walking the
  array backwards: the log is append-ordered in practice, but "newest first"
  is the contract. A play naming an album no longer in the library is SKIPPED,
  never painted as a tile that opens nothing.
- HOME ROWS are server-persisted as an ordered `[{id,on}]` array (v1.0.72) —
  one array, because order and membership are one fact and splitting them is
  how they end up contradicting each other. `HOME_ROW_TITLES` in app.js is the
  single vocabulary (exposed as `window.__homeRowTitles`), matched to each
  section's `data-row` in index.html. Traps, all pinned by the e2e: reordering
  must `appendChild` the EXISTING node (it moves it, preserving every tile's
  listeners) and never rebuild from markup; `applyHomeLayout` must `toggle`
  `.hidden`, never `add`, or a row switched back on stays hidden for the
  session because the renderers write into the inner carousel; `saveHomeRows`
  must REDRAW the settings list after the POST, because the server answers
  with fresh `{id,on}` objects and replacing the array orphans every checkbox
  handler still closing over the old one; an id the stored layout has never
  heard of is appended switched ON, or shipping a new row would mean nobody
  with an existing install ever saw it.
- `/diag.html` REPORTS THE DEVICE'S OWN GEOMETRY (v1.0.71). Three releases of
  safe-area guesswork failed because headless Chromium cannot reproduce an
  iPhone: at 393x852 with real insets substituted the now-playing screen
  measures CORRECT (`tab-album` applied, padding-bottom 48px, panel height ==
  innerHeight, artwork 305px against a 357px cap) while the owner's phone
  shows ~146px of dead space. The page prints, from the real device:
  standalone vs browser, `innerHeight` against `100dvh`/`100vh`/`100svh`/
  `100lvh`, the resolved insets, and then loads the app in a hidden same-origin
  iframe, drives it to the now-playing screen and measures the live rects. It
  is READ-ONLY and self-contained. LEADING HYPOTHESIS it exists to test: that
  `100dvh` under-reports in a standalone PWA — `.modal-panel` is sized with it,
  so if it comes back short, no padding arithmetic INSIDE the panel can reach
  the bottom of the display. (That hypothesis is the one v1.0.75 acted on; see
  below.) Copy uses `execCommand` first (plain http, so the clipboard API
  usually does not exist).
- THE STATUS-BAR STYLE IS `black`, NEVER `black-translucent` (v1.0.76).
  `public/index.html` (and `public/diag.html`, which must MIRROR it or its
  readings do not describe the app). This was THE difference from the Roon
  build: a rule-by-rule audit found the two stylesheets' layout CSS
  byte-identical, the DOM chains identical, and no ancestor in either build
  capturing fixed positioning — the only thing we add that touches VIEWPORT
  GEOMETRY is this meta, and Roon has no equivalent because it ships no PWA
  metas at all and can only run in Safari on iOS. `black-translucent` makes
  iOS run the web view FULL-BLEED under the status bar; installed, that shifted
  the app down the display and took its bottom off the screen, so the mini
  transport and the bottom of the Now playing screen sat below the visible
  area. NOTHING INSIDE THE PAGE CAN FIX THAT — three releases of safe-area
  padding (v1.0.69/70) and panel-height arithmetic (v1.0.75) all measured green
  in every harness and all failed on the device, because the geometry really
  was correct relative to a viewport that had been pushed off the display.
  `black` keeps the app installed and chrome-free but has iOS lay the web view
  out below the status bar as an ordinary viewport — the same geometry Roon
  gets in Safari. `env(safe-area-inset-top)` then resolves to 0 and every top
  reserve collapses to its base value; the bottom inset stays live for the home
  indicator, so don't strip the insets from the rules — they are correct, they
  simply measure 0 in this mode.
- The np RADIO control is an ICON IN `.np-secondary`, never a row of its own
  (v1.0.71, Roon parity): device left, radio centre, volume right. It was a
  labelled pill on its own centred row, which cost a whole row on a screen
  that NEVER SCROLLS and where the artwork is the flexible piece — so every
  extra row comes straight off the artwork. `.np-vol` is `flex: 0 0 auto` for
  the same reason: with `flex: 1` it claimed the slack and pushed the radio
  off centre.
- iOS SAFE AREAS are per-rule, and a rule that forgets the inset CANNOT be
  caught by the e2e harness (v1.0.69). `viewport-fit=cover` is set on both app
  pages and ~30 rules carry `env(safe-area-inset-*)`, so the machinery works —
  what goes wrong is one rule missing it while its neighbours have it. Headless
  Chromium has no notch or home indicator, so every inset resolves to 0 and a
  broken rule measures IDENTICALLY to a fixed one; `e2e-v69-safearea.js`
  therefore fetches the real stylesheet, substitutes concrete iPhone values
  (59px top / 34px bottom) and appends it as an override sheet, then measures
  geometry for real. Any new fixed/pinned element needs an assertion there.
  What was wrong: `.modal.np-mode .modal-home` was the ONLY one of the modal's
  five corner buttons without the top inset, so installed as a PWA (the app is
  `apple-mobile-web-app-status-bar-style: black-translucent`, i.e. drawn under
  the status bar) it sat on the clock; `.modal-body`'s `padding-top: 64px` was
  inset-free while the buttons pinned above it move down by the inset, so they
  collided once the inset passed ~52px; `.toast` at `bottom: 28px` was under
  the 34px home indicator; and `.settings-info-toast`'s hardcoded `bottom:
  88px` did not track the inset, so it rendered BEHIND the transport bar (use
  `calc(78px + env(safe-area-inset-bottom))`, the same anchor as
  `.mt-vol-popover`). The mini transport itself was already right: its
  background reaches the physical bottom edge while its controls are lifted by
  the inset — keep both halves.
- An `env(safe-area-inset-*)` inside an IFRAME is always 0 — insets resolve
  only in the top-level browsing context (v1.0.69). So the embedded LMS
  settings frame could not have fixed itself; the reserve lives on OUR side, as
  `padding-bottom` on `.lmsset-overlay`. Same reason `index.js`'s
  `LMS_EMBED_VIEWPORT` needs no `viewport-fit=cover`.
- Use padding LONGHANDS on anything whose bottom reserve carries a safe-area
  inset (v1.0.69). `main`'s responsive `padding:` shorthands reset
  `padding-bottom`, and the inset-bearing rule survived only by coming later in
  source order — one reordering from silently losing it. `display.css`'s
  `.bottombar` had the live version of this bug: a 3-value shorthand applied
  `env(safe-area-inset-left)` to BOTH sides, so the wrong edge was padded in
  landscape.
- The mini transport is HIDDEN while the side menu is open (`body.menu-open`,
  v1.0.66) and no z-index will do it instead. `.app` is `z-index: 0`, i.e. its
  own stacking context, and `#menu-overlay` lives INSIDE it while
  `#mini-transport` is a root-level sibling at 70 — so the overlay's 95 is
  scoped to .app and can never rise above the bar. With something playing on a
  360x740 phone the bar sat straight over Settings, and scrolling was no
  rescue: the drawer's content FITS (scrollHeight === clientHeight), so the row
  was occluded, not clipped. The v1.0.56 e2e passed on the broken build because
  its fake LMS reported `mode: "stop"` and the bar never appeared — ANY menu
  test must assert the transport is really up, and must wait for it: the first
  poll fires before `#zone-select` is populated and the loop then backs off to
  6s, so the bar cannot exist before then.
- THE APP IS GLASS (v1.0.84), ported from the Roon build's v1.7.81–v1.7.89 arc.
  FOUR TOKENS, in every palette, and `lib/glass.test.js` recomputes them rather
  than trusting the file:
  `--bg-veil` is THE palette's own `--bg` written as `rgba()` at `.84` — never a
  lighter colour of its own. That identity is the whole design: over an
  unscrolled page the backdrop IS `--bg`, so a veiled bar composites to exactly
  the page and there is no seam at the top of any screen; once the page moves,
  album art passes underneath and tints it. The Roon build shipped a lighter
  translucent surface (`--glass-bg`) for one release and had to take it back
  out — two materials meant to look alike never quite did. `--glass-edge` is the
  lit 1px edge and is LOAD-BEARING, not decoration: where nothing is behind a
  veil it settles to the page colour, and that border plus the drop shadow are
  all that stop it reading as a hole. `--glass-fill` / `--glass-fill-strong` are
  a white/ink wash for CONTROLS sitting on a veiled surface — a control painted
  `--bg-veil` on the page ground composites to exactly the page and vanishes.
  Those two are OURS, not the reference's: the Roon build never glassed Settings.
  `--bg-translucent` is gone (it was the top bar's, and `--bg-veil` replaced it).
  NEVER ADD A `backdrop-filter` TO ANYTHING THAT SITS OVER A SCROLLER — the top
  bar, the transport pill, the volume/zone popovers, the sheets, any sticky
  band. iOS Safari re-samples and re-blurs every pixel beneath one on EVERY
  scroll frame, and `saturate()` does not only soften the backdrop, it BRIGHTENS
  it, so a filter toggled on scroll is visibly two different bars over a wall of
  covers. The Roon build shipped that twice and removed it twice. Dismiss
  BACKDROPS keep theirs and are at 14px: nothing moves behind a scrim, so it is
  composited once. The five 2px blurs left are the TILE CHIPS, welded to a cover.
  TWO SURFACES ARE DELIBERATELY OPAQUE: `.dropdown-menu` and the toasts. They
  float over LIVE CONTENT with no scrim and carry TWO TIERS OF TEXT (a row plus
  the sentence under it), and at 84% over album art the second tier stops being
  readable — measured, not guessed. They keep the lit edge so they still belong
  to the set. Same rule for the wall display's `.playpanel` in `display.css`,
  which stays hand-written (no tokens: the wall is always dark and has no
  palettes) but is matched to the dark palette's numbers.
- THE TOP BAR OVERLAYS THE SCROLLER (v1.0.84): `position: absolute` on `.app`,
  not a flex sibling of `<main>`. That is what puts album art behind it — before
  this it could never be see-through, because nothing was ever behind it. Three
  parts, and all three are needed: (a) the bar is absolute; (b) `<main>` reserves
  its height in a `padding-top` rule that comes AFTER all three responsive
  `padding` shorthands, or one of them resets it; (c) anything else that was an
  in-flow child of the shell moved INSIDE `<main>` (the Docker banner and the
  update toast), or it would sit under the bar. `--topbar-h` is MEASURED by a
  ResizeObserver at the end of app.js and written onto `.app` — the height is not
  a constant (it grows with the status-bar inset, and changes when the search row
  hides or `#album-select-row` replaces the normal one). The `:root` value is
  only the one frame before that runs. `.filter-bar` and `.filter-panel` read the
  same variable; they used to hard-code 56px/60px and drift.
- DISMISS CONTROLS NEVER SCROLL AWAY (v1.0.84, owner decision). THREE
  MECHANISMS, and which one a screen uses is decided by WHAT SCROLLS on it:
  (1) the scroller is `<main>` → the control lives in `.topbar`, which is pinned
  and glass, or in a band that sticks to the top of the scroller
  (`.labels-bar`); (2) the screen is a full-screen PANEL → the control is
  absolutely positioned on `.modal-panel`, outside `.modal-body`
  (`.modal-close`, `.modal-home`, `.modal-chrome` — these were always right);
  (3) the screen is a SHEET, i.e. the sheet itself is the scroller → the head is
  `position: sticky; top: 0` and takes THE SHEET'S OWN VEIL (two 84% layers
  composite to 97.4%, so rows passing under are invisible AND there is no step
  between head and sheet; an opaque head on a translucent sheet is a seam).
  A SINGLE-LAYER sticky band over live content — `.filter-bar`,
  `.track-select-row`, `.labels-bar` — must stay OPAQUE: one veil there ghosts
  the rows at 16%.
  TRAP, and it cost a pass: a sticky child's offset is measured from the
  SCROLLER'S CONTENT BOX, and `<main>`'s content box already starts below the
  overlaid bar. `top: var(--topbar-h)` inside `<main>` therefore counts the bar
  twice and parks the band a bar-height too low. Use `top: 0`.
  That is why the ARTIST VIEW'S Back is now `#topbar-back` rather than a band of
  its own: `window.__setTopbarBack(fn)` overrides where the shared chevron goes
  (the artist view returns to the screen it was opened from, not Home), and
  `setTopbarNav()` clears the override so a screen that leaves without its own
  teardown cannot send the next Back somewhere unrelated. `.artist-view-back` is
  gone and the test fails if it comes back.
  The four overlays that were missing from the old id list — Favourites, Merged
  albums, Playlists, Dynamic Playlists — carry exactly the `.qobuz-sheet` /
  `.qobuz-pin` markup and were 86vh with an unpinned head. The rules are keyed
  on the CLASS now, which cannot fall out of step with the markup the way that
  list did. Settings home and the Filter sheet had NO dismiss control at all
  (backdrop or Escape only); both have a close button now, and the
  `data-settings-close` handler had to move from `hasAttribute` to `closest`
  because a tap lands on the SVG inside the button.
- ON A PHONE OR TABLET IN THE MALLARD THEME THE WEB PAGE IS MALLARD'S, SCREEN BY SCREEN (item 86):
  `public/touch-layout.css` (touch media query + hifi only; loaded last). The mini player there is DOCKED on the bottom
  row (--mt-gap 0, still lifted by the base rule's one `bottom`: no inset in that file — lib/safearea.test.js reads it),
  its kicker "ROOM · FORMAT" from `mt-kicker.js` (= core formatWord); the bottom row stays over the album page and Now
  playing (touch-nav.js leaves the page on a tap). The floating pill below is the other palettes' and the desktop's.
  Walls there: #album-count is written again as #wall-head (wall-head.js, a 24 serif heading at the page's head), the
  Library's controls are fixed pills at the top right (top = --topbar-h − 52, level with the 40 disc) and the bottom
  row's Search opens the Library's name filter. A screen with its own heading row (#content-count, #labels-bar) hides it.
- THE TRANSPORT IS A FLOATING PILL (v1.0.84). LIFT OR PAD, NEVER BOTH: its
  `bottom` carries `env(safe-area-inset-bottom)`, which moves the whole pill
  clear of the home indicator; the old full-bleed bar padded instead, and doing
  both puts 34px of dead glass INSIDE the pill on any device that has one.
  `lib/safearea.test.js` counts the inset across EVERY `.mini-transport` block
  and requires exactly one, because headless Chromium reports every inset as 0
  and measures a perfectly proportioned pill either way. The COVER (`#mt-art`,
  54px) is the pill's height driver and every control is sized under it, which
  is how the bar got taller without the extra room becoming empty glass. The
  progress line is the TOP BORDER of a full-height fill clipped to a pill-shaped
  box, not a 2px strip: CSS scales a radius down until two corners fit their
  side, so an 18px radius on a 2px strip becomes 2px and the line overhangs the
  glass at both ends. The clip lives on `.mt-progress`, never on
  `.mini-transport` — that element's overflow must stay visible or the zone and
  volume popovers cannot open upwards out of it.
- THE ALBUM SCREEN LEADS WITH THE ARTWORK TOO (v1.0.85), the same treatment as
  Now playing and the same arithmetic — `width: calc(100% + 36px); margin: 0
  -18px` are literally `.modal-body`'s 18px padding, a mask rather than an
  overlaid gradient, and the title UNDER the art, never on it. Three things are
  particular to this screen:
  (a) it is SCOPED with `@media (max-width: 719px)`, not left to source order
  the way the Roon build leaves it. At ≥720px `.modal-panel` is a 960px CENTRED
  CARD with 28px padding and a two-column body, and "full-bleed" there bleeds
  off the card's own padding — a misalignment, not a bleed.
  (b) `.modal-body`'s `padding-top: 0` is what lets the cover reach the top of
  the panel, and it is THE ONLY rule allowed to give that reserve up: the base
  64px is what keeps the track list clear of the pinned corner buttons on every
  other screen. `lib/safearea.test.js` pins exactly that — at most one
  `.modal-body` block may zero it, and its selector must name `:not(.np-mode)`.
  (c) Back, Share and Edit sit ON the cover, so they take a DARK scrim
  (`rgba(0,0,0,.42)`, white icons) in every palette. Not the glass chip they
  wear elsewhere: a 7% wash vanishes into half the covers in a library, and
  white-on-dark is the only pair that survives an unknown sleeve. Written as
  their own `:not(.np-mode)` selectors, never folded into the standalone
  `.modal-close` / `.modal-share` / `.modal-edit` rules — see the test note
  below. Now playing does NOT get this scrim: it keeps its top padding and its
  tabs row, so its art starts below the buttons.
  Two PRE-EXISTING defects fell out of building it. `.modal-art` was never a
  positioning context (it only declares `position: relative` inside the
  `@supports not (aspect-ratio)` fallback, which modern browsers skip), so
  `#modal-quality` resolved against `.modal-body` and rendered on the
  SCROLLPORT rather than on the cover — invisible only because the badge is off
  by default. And the hero's mask is on the `img` while `.modal-art` still
  painted `--bg-elev-2`, so the cover dissolved into an opaque rectangle one
  step lighter than the page with a hard bottom edge; it needs `background:
  transparent` (np-mode's own hero nulls it for the same reason). `.modal-
  ambient` is deliberately LEFT ON: once the art is transparent the blurred
  wash does show through the tail, but at `.26`/`.17` opacity it is
  imperceptible — measured against real covers, not a flat placeholder.
- `lib/safearea.test.js` resolves its six rules by EXACT STANDALONE SELECTOR,
  walking braces (v1.0.85). It used to anchor on `(?:^|[},])` — and `[},]`
  includes the COMMA, so a comma list earlier in the file (`.modal-share,
  .modal-close { … }`) was matched instead and the test read that rule's body
  and never looked at the pin. Every assertion here is "must NOT carry an
  inset", so finding the wrong rule PASSES: the failure mode was a silently
  VACUOUS test, not a red one. (The Roon build's equivalent asserts the
  opposite way, which is why the same hole fails loudly there.) The walk also
  reaches rules inside `@media`, which the flat regex could not — the album
  hero is inside one. Corollary, and CLAUDE.md already required it: never fold
  `.modal-close` / `.modal-share` / `.modal-edit` / `.modal-fav` /
  `.modal-body` into a comma list; the test now hard-fails with "rule not
  found" if you do.
- ANY visual judgement made against the fake LMS needs REAL COVERS (v1.0.85).
  The fixture used to serve a 1x1 placeholder, which renders as a flat colour —
  and a flat colour cannot show what a gradient mask, a 12px blur or an
  `object-fit` crop actually do. The whole "does the ambient wash show through
  the hero's fade" question was unanswerable against it. The scratch harness
  generates detailed PNGs instead (a small zlib-based encoder; no dependency).
  Note also that the server holds an in-memory image LRU keyed on `key@size`,
  so changing what the fixture serves means RESTARTING the app server, not just
  the fake — otherwise some sizes come back from the old cache and others do
  not, which looks like a rendering bug in the app.
- NOW PLAYING LEADS WITH THE ARTWORK (v1.0.84). Full-bleed, `object-fit: cover`,
  no radius, no shadow, masked to transparent at the bottom so the title and
  transport sit in the tail of the image. THE BLEED ARITHMETIC HAS TO STAY
  EXACT: `width: calc(100% + 36px); margin: 0 -18px` are literally
  `.modal-body`'s 18px horizontal padding, and `.modal-body` declares
  `overflow-y: auto` — a box with one axis scrollable and the other `visible`
  computes the visible one to `auto`, so a bleed ONE PIXEL wider than the
  padding it cancels does not spill, it gives the whole screen a horizontal
  scrollport. The fade is a MASK, not an overlaid gradient: masking to
  transparent lets whatever `--bg` is for the current palette come through, so
  one rule works in all four. TEXT NEVER OVERLAPS THE ARTWORK — two palettes
  have a near-white ground and near-black text, so a title over an unknown
  sleeve is invisible on the first cover tried. Landscape ≥720px puts the framed
  card back (contain, radius, shadow, `mask-image: none`); keep
  `.modal.np-mode.tab-album .modal-body { overflow: hidden; flex: 1 1 auto;
  min-height: 0 }` and `.modal-art { flex: 1 1 0; min-height: 0 }` or the art
  collapses to zero height. The ALBUM view was deliberately NOT given the same
  hero: that would need `.modal-body`'s `padding-top: 0`, and `lib/safearea.js`
  pins that rule's shorthand.
- The UI is FLAT everywhere (Home v1.0.39, album modal + Queue v1.0.42). No
  section or panel carries a background fill, radius, padding or watermark
  motif — structure comes from hairline separators and whitespace only, so the
  artwork carries the page. This matches the Roon extension exactly; don't
  reintroduce a tint to "group" anything. `--panel-hairline` survives only for
  genuinely RAISED surfaces (bottom sheets); flat content uses `--border`.
- Theming is TWO axes on `<html>`: `data-theme` (dark|light) x `data-palette`
  (classic|copper|hifi) = 5 themes. MALLARD (`hifi`, dark) IS THE DEFAULT
  (owner: the web app looks as the Mallard app does): its tokens are in
  style.css (checked by `lib/glass.test.js` like the rest), its component rules
  in `public/hifi.css`, ported from Mandarin's page — the LOOK ONLY (fonts,
  brass discs and glyphs, serif titles, the level-meter progress), NEVER its
  layout: Mandarin's block also restructures the album view and puts
  `env(safe-area-inset-top)` on the modal family, which the iOS rule forbids.
  `THEME_KEY` moved to v3 so every install landed on Mallard once. The others
  (Dark, Light, Copper dark, Brass light) match the MusicD Remote Roon extension. Component CSS must read TOKENS only, never a
  palette literal — a new palette should be a token block and nothing else.
  `--on-accent` is ink ON an accent fill; `--accent-text` is accent used AS text
  (they differ on light palettes, which need white on the fill). Theme list lives
  in `public/app.js` `THEMES` and is exposed as `window.__themes` so the Settings
  picker can't drift from the CSS. Persisted under `rra-theme-v2` (the v1
  `rra-theme` key auto-migrates); `applyTheme()` reads `--bg` back out and syncs
  the `theme-color` meta.
- Random Album Radio (`lib/radio.js`, `data/radio-zones.json`) queues WHOLE
  ALBUMS when a player's queue runs down — that is the point of it, and why it
  isn't just shuffle. `radioDecision()` is pure so it can be tested without a
  server: it tops up while the LAST track plays (appending after the queue
  drains would gap), starts something when stopped-and-empty, and never touches
  a paused player. It STANDS DOWN when LMS's own Don't Stop The Music is on for
  that player — two queue-fillers would interleave an album with DSTM's tracks.
  It rides the existing 2.5s poll rather than owning a timer, and `radioBusy`
  holds a per-player lock ~4s past the append so the next tick sees the new
  queue length, not the pre-append one.
- Transport MODES are painted FROM the poll, never from a local guess:
  `playerStatus` reports `playlist shuffle` / `playlist repeat` (LMS spells
  those keys with SPACES), `/api/zone-state` passes them through, and each
  control sends a CONCRETE mode. Another client — or LMS's own web UI — can
  change them, and a client-side toggle would then send the wrong value.
  Repeat cycles off -> queue(2) -> track(1); the badge marks the track case.
- `public/app.js` is a series of sibling IIFEs (separate scopes, NOT one closure)
  — there is ONE shared HTML-escaper `esc()` at script top-level for all of them.
  Any LMS/network string put into `innerHTML` MUST go through `esc()` (album/
  artist/track names carry markup, esp. online-library titles the owner didn't
  author). Prefer `textContent`/DOM building where possible.
- The SAME NAME means different things in different `app.js` IIFEs (v1.0.57).
  In the main IIFE `selectedZoneId` is a string variable; in the mini-transport
  IIFE it is a FUNCTION that reads `#zone-select`. The v1.0.54 shuffle / repeat /
  radio handlers landed in the transport IIFE and used it bare: the truthy guard
  passed (a function is truthy) and `JSON.stringify` then DROPPED the key
  entirely, so `/api/radio` answered 400 and the mode commands went to whatever
  player the server defaulted to. Always CALL it there. The e2e missed it because
  the fake LMS ignored player identity — a transport test must assert WHICH
  player the command named, not just that the command was sent.
- The Library control row is FLAT and Focus-first (`.lib-ctl`, v1.0.57), matching
  the Roon extension: Focus carries a COUNT BADGE (`.lib-ctl-badge`), Sort
  carries the direction arrow inside its own label, and there is no separate
  direction button — re-tapping the selected sort row reverses it. The old
  `.lib-pill` / `.lib-dir-btn` pair is gone; anything selecting controls
  positionally must remember Focus is index 0 and Sort index 1.
- A STREAMING track has no cover in LMS's database, and asking for one gets you
  a PLACEHOLDER AT HTTP 200, not a 404 (v1.0.60). `Slim::Schema::RemoteTrack`
  sets `id => -int($self)` and `coverid => id`, so tag `c` answers a NEGATIVE
  number; `Slim::Web::Graphics` sees the leading "-" and serves
  `html/images/radio_<size>.png` — its grey radio tower — with a 200. So the
  image loads, `onerror` never fires, and a Qobuz playlist's mosaic fills with
  towers. `coverKey()` therefore treats a negative id as NO cover (local ids are
  8-hex, `artwork_track_id` is a positive track id — nothing legitimate is
  negative) and falls through to `artwork_url`. Tag `K` does NOT return the
  origin URL either: it returns `proxiedImage($url)` = a RELATIVE
  `/imageproxy/<enc>/image.jpg`, which re-wrapped in another imageproxy call
  404s — so `coverKey()` unwraps it, and returns null for anything that isn't
  absolute afterwards rather than minting a key that resolves to a placeholder.
  ANY fixture for this must use the real shapes; the old one used a raw absolute
  `artwork_url`, which no live server sends, and every one of these defects
  passed because of it.
- `playlistArt()` stops on `want` COVERS, never on `want` ALBUMS (v1.0.60).
  Stopping at four albums meant a playlist whose first four albums carried no
  usable cover returned ONE cover and a mosaic of placeholders. It dedupes on
  album+artist (album alone collapsed two different records sharing a title) and
  SKIPS a row with no album name — keying those on the cover made an album-less
  playlist show four different placeholders, because a remote row's pseudo-id is
  unique per track.
- `playlistArtCache` must be dropped for any playlist that is WRITTEN to
  (`forgetPlaylistArt()`, called from create/delete/rename/add/share-save), and
  an EMPTY probe is never cached at all (v1.0.60). The comment used to claim it
  was keyed on the track count as well; it was not, and a probe that ran while a
  playlist was still empty — exactly the state between "created" and "tracks
  appended", which the add-to-playlist sheet's own listing can observe — pinned
  "0 tracks" and a blank mosaic on the tile for the full 10-minute TTL while
  opening that same playlist showed its tracks. Not caching an empty result is
  the half that does NOT depend on our knowing about the write: LMS's web UI,
  the Material skin and the Qobuz plugin all fill playlists without telling us.
  A generation counter stops a probe already in flight writing its stale answer
  back over an invalidation.
- Playlist / Live-Playlist mosaic tiles get their four covers from the INDEX, not
  from LMS artwork ids: `lms.playlistArt()` returns `albums:[{album,artist,cover}]`
  and `findRecordByName(title, artist)` resolves each to a record whose image key
  the tile can use. A stored playlist's tracks can name albums LMS gives no
  usable cover id for, which is why the mosaics were blank.
- Playlist SHARES are an INTEROP CONTRACT with the sibling Roon build
  (`lib/share.js`, v1.0.58) — both apps read and write `MDRP1:<base64url(gzip(
  JSON, level 9))>`, a JSPF/ListenBrainz document. Every coercion is matched to
  that implementation and changing the semantics stops shares round-tripping:
  the marker is found ANYWHERE after all whitespace is stripped and matched
  case-INSENSITIVELY (iOS autocorrect lowercases it on paste) while the payload
  is left untouched (base64url is case-significant); trailing prose is separated
  by SHAVING up to 40 characters and retrying, because gzip's CRC is the only
  thing that can tell the sender's words from the payload; empty values are
  OMITTED, never `""` (in JSPF an empty string is a positive claim); and
  `playlist.track` is assigned AFTER pruning because an absent list means
  malformed where an empty one means a playlist with no tracks. Widening the
  format means MDRP2, never redefining MDRP1. A share describes MUSIC — no LMS
  id, offset, image key or file URL may enter one, which `shareTrackEntry()`
  enforces by building a fresh literal from a fixed field list. Import is
  ALBUM-granular through `findRecordByName()` (which refuses a coin toss); the
  track is matched by title only at SAVE time, because a stored LMS playlist is
  addressed by track URL and nothing else can supply one. Owner decision: import
  builds the playlist from whatever matched and ignores the rest — the misses
  are listed, never silently dropped. Copy uses `execCommand("copy")` FIRST and
  `navigator.clipboard` as the fallback: the app is served over plain http, so
  the secure-context API usually does not exist at all.
- Album QUALITY (`quality`/`hires`) rides in on the added-time sweep, not a
  second pass — the format tags (o/r/T/I) arrive on the very same `titles` rows
  as tag D, so `albumAddedTimes()` returns `{added, format}` and both land in
  `data/added-times.json` under one signature. A cache written before formats
  existed still supplies the added times and simply re-sweeps for the rest.
  Owner decision: the album's format is its FIRST track's (lowest tracknum).
  LOSSY MUST NOT PRINT A DEPTH: an MP3 reports 16/44.1 because that is what it
  decodes to, so `albumQualityLabel()` returns the container name for anything
  outside `LOSSLESS_TYPES`. The badge value is ALWAYS in the payload and shown
  or hidden by one class on `<body>` (`show-quality`, Settings → Appearance,
  default off) — rendering it conditionally would leave every tile already on
  screen showing its old state until something rebuilt it, so the toggle would
  look broken until you navigated away and back.
- Live Playlists carry `limit` and `order` BESIDE the view, never inside it
  (v1.0.58): two playlists can share a rule set and differ in both, and folding
  them into the query would make `libraryView()`'s memo — keyed on the query
  alone — hand them one cache entry and one limit. `livePlaylistAlbums()` is the
  single ordering function so the screen that LISTS a playlist and the button
  that PLAYS it can't disagree; it returns UNSLICED because the caller's slice is
  what makes "100 of 1,179" honest, and a random playlist of 100 must be 100
  drawn from the whole match rather than the first 100 by title then jumbled.
  The shuffle is SEEDED off `view.seed` (paging would otherwise repeat and skip).
  There is deliberately no "unlimited": 0 or garbage falls back to the default
  (100), not to unbounded. `total` is what it delivers, `matched` what the rule
  found — reporting only the second made every capped playlist read as a failure.
- Track multi-select uses the SAME Options dropdown as albums (v1.0.58); the old
  `#track-action-bar` is gone. Its trigger lives in `#track-select-row` above the
  track list, NOT in the top bar, because the album view paints over the top bar
  and a row up there would be invisible from the one screen that needs it. The
  menu is rendered into `<body>` off the button's rect and `albumOptionsOwner`
  records which button opened it, so `exitTrackSelectMode()` can tear down a menu
  that would otherwise outlive its row. Note for tests: `addLongPress` on a track
  row ALSO selects the row it was held on, so a long-press leaves one already
  picked.
- Stored-playlist WRITES depend on the server having a Playlists FOLDER, and a
  server without one fails in the most confusing way possible (v1.0.59).
  `playlistsNewCommand` bails with `setStatusBadConfig()` when `getPlaylistDir()`
  is empty, and `Slim/Web/JSONRPC.pm` answers ANY status error by CLOSING THE
  SOCKET rather than returning an error payload — so it reaches us as a bare
  "socket hang up". Same failure shape as a missing plugin verb. `playlistCreate`
  therefore probes `pref playlistdir ?` ONLY AFTER a create has already failed
  with a socket error, never before: a preflight that blocked on the probe would
  turn any server whose pref answer we mis-parsed into one that cannot make
  playlists at all — trading a confusing message for a broken feature. The
  answer is cached and dropped on every `refreshConnection()` so fixing the
  setting doesn't need an app restart.
- NEVER send `title:` with `playlists edit cmd:add` (v1.0.59). Verified against
  LMS's own `playlistsEditCommand`: the `add` branch does
  `$playlistTrack->title($title)` + titlesort + titlesearch + `->update`, i.e. it
  RENAMES THE LIBRARY'S OWN TRACK ROW, not the playlist entry. That is a metadata
  write back into LMS, which this app never does. `url:` alone is sufficient and
  is what the Material skin sends. The command also DE-DUPLICATES on url (a track
  already in the playlist is silently not appended, and still reports success),
  and each add rewrites the whole list and wipes LMS's caches — so adds must stay
  sequential.
- `/api/playlists/add` resolves track indices through `tracksForRecord()`, NOT
  `albumTracks(rec.id)` (v1.0.59). Track identity is (offset, array index) and
  the client's indices come from `/api/album`, which walks every `partIds` entry;
  `albumTracks` returns only the PRIMARY part, so on a MERGED multi-disc album a
  disc-2 pick either added the wrong track or fell off the end — and if every
  pick was on a later disc the request 409'd with "Nothing to add", which read to
  the user as the playlist silently not being created.
- A failed playlist add must still TEAR DOWN multi-select (v1.0.59). The
  `window.__afterPlaylistAdd` teardown used to sit after the `throw` in `send()`,
  so any non-2xx left the user stranded in select mode with the selection still
  lit and no obvious way back — reported as "the UI is stuck", which is really
  "the server call failed". It now runs in a `finally` and the handle is nulled
  so a stale teardown can't fire against a later selection. Same defect had
  applied to the album path.
- `openLibSheet()` restores the body scroll-lock it FOUND, never `""`
  (v1.0.59): a sheet can be opened over the album modal, which sets
  `overflow:hidden` itself, and blanking it unlocked the page behind a still-open
  modal.
- THE SIDE MENU'S ORDER IS THE OWNER'S (30 Nov, bug-list item 39; replaces v1.0.61/62's Roon list), the same in both
  apps: Qobuz, TIDAL, Smart Picks, Bookmarks, Tags (owner, 2 Dec: each a sheet over any screen), Listening History, Pitchfork, Playlists, Dynamic Playlists; then the rows shown
  ONLY WHEN NEEDED — Labels while its feature is on, Merged albums once an album is merged (`/api/settings/features`
  `merged`, asked as the web menu opens; Mallard's MenuKept, made stale by a merge) — and Apps (Mallard: Apps, Radio);
  Settings. RESCAN (owner, items 160/162): Settings → LMS server's has Lyrion's own four choices; the side menu's Rescan library,
  under the line just above Settings, is the everyday scan, then Mallard's library (the plugin rebuilds on `rescan done`), both
  followed (web menu-rescan.js = Mallard MenuRescanRun, core MenuRescan's words). Import now went; "Clear library and rescan
  everything" is `wipecache` (`rescan full` is only the everyday scan; lib/onlinelib.js rescanCommand = Services.pm). Home, Random albums and
  Favourites left it (Home's rows and the bottom bar reach them: Home's Favourites row title opens Favourites); Import a
  playlist is the Playlists screen's TOP RIGHT (`#pl-import`; Mallard's PlaylistsScreen). Listening History is its
  plugin's page (stand-in, as Pitchfork's), its row shown only while LMS has the plugin. Local Music is ON HOLD.
- DELETING a stored playlist is the one action in this app that destroys
  something irrecoverably (v1.0.61). LMS's `playlistsDeleteCommand` →
  `_wipePlaylist` → `removePlaylistFromDisk` does a bare `unlink` of the .m3u —
  no trash, no backup, and a rescan restores nothing. It does NOT touch music
  files or library track rows (the read-only rule holds). So: the confirm names
  the playlist AND its track count and says plainly that it cannot be undone.
  Delete is OFFERED ONLY for a playlist the owner made — `isOwnPlaylist()`
  requires no `extid`, `remote` falsy, and a url that is a playlist FILE
  (`file:` or a bare path ending .m3u/.pls/.xspf); any other scheme, or no url
  at all, hides the button. It FAILS CLOSED because a missing button is an
  annoyance and the alternative is someone's playlist collection. Two reasons it
  must never be offered on an imported playlist: `removePlaylistFromDisk` falls
  back to unlinking `<playlistdir>/<title>.m3u` when the recorded path doesn't
  exist (which is every remote playlist), so it can take a same-titled LOCAL
  file with it; and deleting one is either useless (the plugin re-imports it on
  the next online-library scan, which begins by wiping and re-fetching all of
  them) or misleading (it makes no Qobuz API call, so the playlist is still in
  the account). The provenance comes from `tags:uEx` on the `playlists` query —
  `extid` and `remote` are what actually answer the question; a title prefix is
  cosmetic. A failed delete is INDETERMINATE, never a clean failure: a stale id
  makes LMS close the socket, and the id goes stale precisely because the
  playlist is already gone — so the client returns to the list and re-reads
  rather than asserting either outcome.
- UI PARITY WITH THE ROON BUILD is checked against the FULL files, not a cached
  copy (v1.0.62). The copies in the scratchpad had been truncated (app.js 365KB
  against a real 474KB) and three "gaps" derived from them were wrong in both
  directions: the album action row really IS 2 pills + an overflow menu, the
  Home unheard tile really IS in the Roon build, and the side menu really has
  NO "Filter" or "Play something unheard" row. Re-download before auditing:
  `raw.githubusercontent.com/meltface-80/MusicD-Remote/<branch>/public/<file>`.
- HOME'S HEAD IS MALLARD'S (owner report, reversing v1.0.62's "first tile of the Not-played row"): the greeting (date in
  brass capitals, "Good evening" in the serif; `home-head.js`), then ONE strip — Random Album (the old unheard tile,
  Mallard's disc and words; `window.__playUnheard`) and the Album of the Day — in `#home-today`, a one-row carousel on
  every screen, then Not played in 6 months with ALBUMS ONLY. `renderHomeUnplayed` fills both. In the Mallard theme
  every Home row is one row (a tablet's two-row grid put the next tile under the first). Any test that clicks "the
  first .album" must exclude `.home-unheard-tile`.
- The Focus sheet's `openSections` is THREE-VALUED (`{}` with undefined =
  untouched), never a Set (v1.0.62). A boolean Set recomputed `activeCount > 0`
  on every repaint, so tapping the header of a section that had filters in it
  re-opened it instantly — it read as stuck. Once the user writes a value it is
  authoritative. Held across repaints, dropped on each opening.
- Focus chips DO NOT re-run the wall (v1.0.62). `applyLibView()` is called once,
  from "Show albums" — a tap-per-query fired a request for every intermediate
  state the user never asked to see. The e2e counts `/api/library/albums`
  requests, because the difference is invisible in the DOM.
- The theme picker is STAGED: pick, then Apply (v1.0.62). The row that is
  actually applied says "· in use" in its own label; the tick follows the
  PENDING choice. `pendingThemeId` is cleared on every Settings open so the
  sheet never reopens mid-decision. The swatch carries `data-theme`/
  `data-palette` and reads `--bg`/`--accent` off ITSELF, so a preview cannot
  drift from the stylesheet — the old version resolved them through a hidden
  probe element.
- Format / Sample rate / Bit depth facets ride in on the added-time sweep
  (v1.0.62): `stampAlbumFormats()` keeps `fmtType`/`fmtRate`/`fmtBits` beside
  the derived `quality` badge, so they cost no extra LMS traffic. CHANNELS too (item 84): the sweep asks LMS tag H
  (`channels`), the plugin reads `tracks.channels`, records carry `fmtChans`, the facet is `chan` (Mono / Stereo /
  5.1, `channelsLabel` in nowquality.js and Albums.pm), and the Shelf's fx slot 3 files more than two as Multichannel;
  the added-times cache marks `withChannels`, so an older one re-sweeps. Every FACET_IDS list (lib/liveplaylists.js,
  LivePlaylists.pm, app.js LIB_FACET_IDS, Mallard LibraryView) must be kept in step or a saved playlist silently drops
  the new rules.
- RELEASE DATES (item 85; `lib/releasedates.js` = `ReleaseDates.pm`): asked of MusicBrainz by the album's RELEASE id
  (LMS tag M), one album at a time through the ONE gate (never all queued: the gate is shared with screens); the release
  group's first-release-date, else the release's own date; kept by release id for good ("" = none; a failure is not kept,
  five in a row end a pass) in data/cache/release-dates.json (server) or the plugin-only store doc `release-dates` (the
  plugin looks only while no server mirrors). Records carry `released`; the "released" sort orders by `sortKey` (the date,
  else the year, else held out); albumDetail `released`, extras `release_date`. QOBUZ IS THE SECOND SOURCE (owner, 2 Dec):
  an album MusicBrainz gives no date is asked of the helper's `mallard search` (its `released` = release_date_original),
  one a second after the MusicBrainz pass — its Qobuz import by id, else same title AND artist, the earliest day
  (`qobuzDateOf`, held by lib/plugin-parity-apps.test.js); kept by favourites key under `qobuz`; an answer without
  `released` (an older helper) is never kept.
- SMART PICKS (v1.0.63) is six albums a day by artists NOT in the library:
  five "adjacent" from the neighbourhood it lives in, one "stretch" from a
  genre it barely touches. `lib/smartpickalgo.js` holds the CHOOSING as pure
  functions (like `radioDecision()`), `lib/discovery.js` the three keyless
  public reads (ListenBrainz similar-artists + world chart, MusicBrainz tag
  roster), `lib/smartpicks.js` the JSON store, `lib/smartcache.js` the TTL
  cache; index.js is the I/O around them. THE IDEA THAT MAKES IT WORK:
  similarity quality INVERTS with seed popularity — seed from the library's
  biggest names and you get Nirvana/Coldplay, seed from its obscure end and you
  get real finds. "Famous" is decided by the world listen chart, and if that
  chart can't be fetched THE WHOLE BUILD ABORTS rather than inverting.
  SEEDS AND TUNE ARE ROUEN'S (owner, 2026-11-30): `lib/smartseeds.js` (scoring:
  albums sat through, recent ones up to twice; a famous artist at a QUARTER, no
  longer never; slots shared by genre and dealt across decades), `lib/smarttune.js`
  (Listening window, Adventure, Genres/Decades Never-Less-As-More, More from /
  Never start from), `lib/smartlisten.js` (our per-track log → album plays: 4+
  different tracks of one library album, each within an hour; a title two
  albums share goes to the one crediting the row's artist, else to neither).
  Rouen's own tests run on the port (`smartseeds/smarttune.test.js`) — keep them.
  A rebuild asked for mid-build is DONE when it ends, never dropped (`smartAgain`),
  and a rebuild a Tune change asks for favourites nothing and NEVER re-ranks today's artists (owner, 1 Dec: those already shown today stay out). Both apps draw Tune
  (web `smart-picks-tune.js`, Mallard `SmartTuneSheet.kt` + core `SmartTune.kt`), and Why these picks: the
  build keeps `whyOf` in smartCache (`why`, a month) for GET /api/smart-picks/why; web `smart-picks-why.js`,
  Mallard `WhySheet` + core `SmartWhy.kt` make the SAME words (SmartWhyTest holds them).
- "Already owned" means the WHOLE collection, not `index.records` (v1.0.66,
  owner decision). `smartLibraryArtists()` folds in the streaming service's own
  favourites and this app's favourites, because an album favourited in Qobuz
  but never scanned exists in NEITHER the LMS index nor anywhere else the
  exclusion set could see it — and it came back as a "discovery". The Qobuz row
  artist carries a trailing year, so it must go through `qobuzRowArtist()`
  first or nothing matches. The service read is best-effort and must never fail
  a build: losing it costs precision, letting it throw costs the whole day.
- The STRETCH pick is TWO HOPS OUT IN THE TASTE GRAPH, not a genre (owner
  decision, v1.0.68). It was chosen by "a genre the library barely touches",
  and on the owner's real library that could never work: album genre comes from
  the file's GENRE tag via `albumGenre()`, that library carries essentially
  none, and `smartStretchGenres` therefore had nothing to select however the
  threshold was tuned (v1.0.66 tried two fixes; both were real defects and
  neither was the cause). Hop 1 is everything similar to a seed — where the
  five adjacent picks come from; hop 2 is what those near-neighbours are
  similar to. A candidate qualifies only if NOTHING near the library reaches it
  directly: not a seed, not a hop-1 artist, not anything owned (`nearCanons`,
  built from `cands` UNFILTERED — an already-owned hop-1 artist is still
  directly reachable, so what it reaches is not two steps out). It reuses
  `smartSimilarRows`, so hop 2 shares the same per-mbid 30-day cache as hop 1.
  `rankStretchCandidates` sorts MOST referrers first — the OPPOSITE of
  `rankSmartCandidates`, deliberately: everything here is already two hops out,
  so the question is "is this a real cluster" not "how far". There is NO
  minimum referrer count, because every hard filter added to this path has
  turned into a new way for the stretch to vanish. `smartPickReason` still
  emits the old genre wording when a stored pick carries `genre` — a reason is
  written once, at build time, and last week's card must not re-describe itself
  under the new rule. The genre helpers (`smartStretchGenres`,
  `genreTagCandidates`, `smartGenreWeights`, `smartTagArtists`) are GONE;
  `discovery.artistsByTag` survives unused, to stay in step with the Roon build.
- The stretch pick EXPLAINS ITSELF, in the app and in a diagnostic (v1.0.67).
  Naming the stage in the log was not enough: reading it means finding a log
  file, and five cards with no explanation still reads as broken. The build's
  reason is carried on the attempt record → `/api/smart-picks` `stretch_note` →
  a quiet `.pick-note` footnote under the cards. `GET /api/smart-picks/debug`
  walks the SAME pipeline and returns every decision (seeds, hop-1 size before
  and after exclusions, which near-neighbours were stepped beyond, the hop-2
  field, and per candidate its referrer count and WHICH exclusion caught it) — it writes nothing, so it is safe to open any
  time. `?resolve=1` adds the Qobuz lookups, bounded to 5 per genre because
  each is a menu walk. It holds TODAY'S OWN PICKS out of the `seen` set:
  marking a pick shown is the last thing a build does, so running the
  diagnostic straight afterwards — exactly when anyone runs it — would
  otherwise find every candidate "shown recently" and report an empty graph.
  Unlike `/api/qobuz/debug` it is NOT gated on debug logging: that one echoes
  raw plugin payloads and player ids, this one reports artist names from the
  owner's own library.
- A Smart Pick is PLAYED DIRECTLY, never added first (v1.0.65). Verified in the
  plugin source: `qobuz playlist play item_id:…` → `QobuzGetTracks` →
  XMLBrowser's playlist branch → `playlist loadtracks`, and nothing on that path
  consults the user's favourites or writes to the library (a remote track is an
  in-memory `Slim::Schema::RemoteTrack`). The Roon build MUST add before it can
  play, because Roon's API only plays what is in the library — that is THEIR
  constraint, and carrying it over here was a porting mistake. Add survives as a
  KEEP action (favourite it; a later scan imports it). A pick not in the library OPENS its own album page
  (`lib/smartpickalbum.js`, `/api/smart-picks/album`: found again by `smartResolveRow`, answered as the Qobuz browser's
  album row; web `smart-pick-album.js`, Mallard `openPickAlbum` → QobuzOpen), where ⊕ adds it.
- Two Smart Picks constraints are forced by LMS and differ from the Roon build.
  (a) A pick CANNOT carry a stored handle: the LMS Qobuz plugin exposes no album
  ids, only menu nodes that expire with the session — so a pick stores artist +
  album TITLE and BOTH `/api/smart-picks/play` and `…/add` re-resolve by search
  at the moment they are tapped, through the one `smartResolveRow()` so the two
  buttons on a card cannot mean different albums. `smartResolveAlbum` returns
  the live `favItemId` but STRIPS it before caching. (b) Every `qobuz` dispatch
  is needs-client=1, so a build needs a CONNECTED PLAYER; with none it is
  skipped WITHOUT marking the day attempted, so it retries rather than writing
  the day off.
- `.pick-block` is the DISMISS button only (it blocks the artist). Secondary
  pills share its skin as `.pick-secondary` — reusing `.pick-block` for Queue
  and Add made "the dismiss button" un-selectable, which an e2e caught.
- SMART PICKS FROM EVERY SOURCE (`lib/smartsources.js`, owner, bug-list items 31/34): a pick is found on Qobuz first
  (its own path, which keeps the favourite node), then on TIDAL, Deezer or Spotify through the app's OWN search
  (`lib/appsearch.js`); the pick stores `service`, `url` (tidal://album:<id>) and `image_key` (smartpicks.js `clean`
  keeps them; an older pick is Qobuz's). Play/Queue/Add/the album page find it again ON THAT SERVICE (`find`): Qobuz's
  plugin actions, else the engine's tokens (`/api/apps/act`), Add as `tidal_action add`; its album page answers
  `{ app: row }` for a non-Qobuz pick. The build needs ANY service (`services()`), not Qobuz. Auto-add is THREE-VALUED,
  `smartPicksAddTo` off|library|later (an older `smartPicksAutoAdd: true` reads as library); Listen Later
  (`/api/smart-picks/later`, every card while its plugin is in LMS) saves an owned pick as the library's album, else
  `listenlater add source:<service> svc:<service> [albumid:<id>]` — names alone are a "search" ref the plugin finds again.
- Auto-add defaults OFF here, ON in the Roon build (v1.0.63). There it makes
  Roon import overnight; on LMS favouriting is favourite-only (no rescan,
  owner decision v1.0.22), so it would write five albums a day into the owner's
  Qobuz account unasked and they still wouldn't play until a scan.
- The Qobuz menu row's ARTIST carries a trailing year — the label is
  "Album\nArtist (Year)" and `qobuzTitleArtist` keeps the whole second line. Any
  identity check against it must strip that first (`qobuzRowArtist`, and
  `qobuzFavKey` does its own): without it `artistKey("Labradford (1997)")` never
  matches and every resolve silently returns nothing.
- ONE MusicBrainz rate gate for the whole app (`lib/musicbrainz.js`, v1.0.63).
  albumart, albuminfo and labels each held their own `mbLast` timestamp, so
  three lookups could fire in the same second — and WITHIN one module the
  timestamp compare let N concurrent callers all read the same `last` and go
  together (measured: 4 callers, all at 1103ms). The shared gate serialises on
  a promise CHAIN instead. Smart Picks is the heaviest consumer (~24 seed
  lookups a build), which is what forced the fix.
- `enterFullWall(title)` is the shared entry ritual for every screen that takes
  over `#album-grid` (Not played, Library, Smart Picks) — it clears the other
  views, drops the genre filter, sets the top-bar chrome and TAKES THE GRID
  EMPTY. That last part matters: each wall paints asynchronously, so inheriting
  the previous one's content leaves it on screen until the fetch lands.
  `showLibraryWall` must set `libraryWallActive` AFTER calling it, because
  `enterFullWall` calls `exitLibraryWall()`.
- The app is an INSTALLABLE PWA wearing MALLARD'S MARK (owner decision, replacing the plain MusicD duck of v1.0.64):
  the MusicD duck beside LYRION'S WAVEFORM, as Rouen pairs it with Roon's bars — but the REVERSE of Rouen's layout and
  in MANDARIN'S BRASS, because a first cut (Rouen's artwork as it is) read as Rouen's (owner: "too similar"). Rouen's
  duck mirrored to the right half and recoloured brass, at a brass line, with half of Lyrion's waveform on the left in
  Lyrion's pale green, on the dark ground (half a waveform for half a duck; the full ten bars turned to
  hatching at launcher size). ONE master, `tools/brand/mallard-mark.png`, and ONE generator, `tools/make-icons.py`,
  write every icon: the PWA set in `public/icons` (`any` and `maskable` are SEPARATE artwork — Android guarantees only
  a maskable icon's centre, so that pair is the mark at 80%; iOS reads none of the manifest's icons, so
  `apple-touch-icon` + the apple-mobile-web-app metas are what make an iPhone install it), Mallard's launcher mipmaps
  (the adaptive foreground is the mark at 72/108 on `icon_background`, the same dark ground; every full icon draws
  the mark at 88% so a launcher's mask never cuts the headphone cup), the side menu's
  badge, and the share card's corner tile (`duck-tile.png` / `duck_tile.png`, a brass-rimmed rounded square). Never hand-resize: run the generator so every size frames the mark identically.
  THE OPENING ANIMATION (item 97, Mallard `Splash.kt`, switch Store.splash in Settings → Appearance) is cut from the same
  mark by `tools/make-icons.py --splash` (splash_wave, splash_duck: the full duck is the mark's half and its mirror —
  engraving from column 229, the brass line at 225-226, solid inside its outline; splash_lyrion from the owner's Lyrion
  logo, tools/brand/lyrion-logo.png); change the mark, run both.
- Endpoints that fetch a USER-SUPPLIED URL server-side (album-edit `art_url`,
  label-logo `url`) must pass it through `assertPublicUrl()` (`lib/urlguard.js`)
  first — it rejects loopback/private/link-local/ULA targets (SSRF guard). It
  validates the request TARGET; an HTTP redirect to a private address is a known
  residual gap. Don't add new server-side fetches of caller URLs without it.
- Qobuz-catalogue search (albums NOT in the library) is driven through the LMS
  Qobuz plugin over JSON-RPC by MENU-ACTION REPLAY, the same mechanism Material
  uses — not by parsing Qobuz ids. `lib/lms.js` walks `qobuz items` (root →
  Search node, cached; descends into an Albums category if search returns
  sub-menus) and captures each album row's `play`/`add` menu actions
  (`menuAction()` merges response-level `base.actions` with per-item `params`);
  `qobuzRunAction()` replays them as `qobuz playlist play|add …`. Every `qobuz`
  dispatch is needs-client=1, so a real player id is required (search uses
  `state.players[0].id`). Actions are held SERVER-SIDE in `qobuzActionStore`
  keyed by an opaque token (30-min TTL) the client echoes to `/api/qobuz/play` —
  the client never submits a raw LMS command. NOT yet generalised to Tidal/Deezer
  (v1.0.65 audit): the MECHANISM is service-neutral — `menuAction` handles both
  Qobuz's response-level `base.actions` and Tidal's per-item `itemActions` — but
  every browse/search/favourite function hardcodes the `qobuz` verb and none
  takes a tag. Known blockers if the tag were simply swapped: Tidal's root has
  NO favourites node and its album menu no favourite child (both favourite
  functions need a SECOND IMPLEMENTATION, not a parameter); its root "MY MIX" is
  `type:playlist`, which `qobuzBrowse` would render as an album; explicit albums
  get " [E]" welded onto the title, breaking `qobuzFavKey` matching; its search
  categories are localised AND carry no icon, so `isAlbumCategory` fails on a
  non-English server; and `_qobuzSearchNode` is a single un-keyed module slot,
  so a naive tag parameter would let one service reuse the other's cached search
  node. Tidal DOES expose durable album ids (`tidal://album:<id>`), so the
  expiring-token design is a Qobuz limitation, not a general one. Result covers reuse the `url-…` image_key →
  `/api/image` → LMS imageproxy path. NOTE: the exact plugin menu shapes are
  unverified against a live server — keep it defensive and logged.
- Qobuz FAVOURITES (the heart) also use menu-action replay — the plugin has no
  favourite CLI verb, so `qobuzAlbumFavoriteToggle()` descends into an album's
  menu (its captured `go` action), finds the Add/Remove-favourite child and
  invokes it only when the state must change. Favouriting is FAVOURITE-ONLY (no
  library rescan, owner decision). Library albums expose `qobuz_id`
  (`search.qobuzIdFromExtid` off the `qobuz:album:<id>` extid); the client fills
  a heart on any tile whose id is in `/api/qobuz/favorites` (server-cached 60s
  via `qobuzFavoriteAlbums`, which walks the root Favorites node). Search-result
  hearts POST `/api/qobuz/favorite` (token → stored `go`); library-tile hearts
  POST `/api/qobuz/favorite-id` (qobuz_id → the favourites cache's `go`). Same
  live-server caveat — defensive + logged.
- Qobuz menu-row fields (confirmed against a live plugin, v1.0.22): the display
  label is `text` (NOT name/title), and a row's browse id lives in its
  `actions.go.params.item_id` (NOT a top-level `id`) — use `qLabel()` and
  `qobuzItemId()` in lib/lms.js, never `it.id`/`it.name`. Navigation stays on
  `menu:1` via `qobuzNav()`. `GET /api/qobuz/debug?q=…` dumps the raw plugin
  menu responses for when shapes differ again. Search is TWO-STEP: the Search
  node returns a "New search" input whose go action template carries
  `search:"__TAGGEDINPUT__"` + `item_id:0.0` — substitute the term and run it;
  results come back as CATEGORY groups (albums are "Releases", not "Albums" —
  `isAlbumCategory()` matches Releases/Albums/icon). Album rows are labelled
  "Album\nArtist (Year)" (`qobuzTitleArtist()` un-swaps them) and their cover is
  a RELATIVE `/imageproxy/<enc-url>/image.jpg` in `icon` (`qobuzImageKey()`
  unwraps the embedded URL). Strip per-row `isContextMenu` from replayed actions.
- The native Qobuz BROWSER (`qobuzBrowse()` → `/api/qobuz/browse`, side-menu
  "Browse Qobuz") walks the same menu tree, classifying rows as navigable NODEs
  (`addAction:"go"`/`type:link`) or playable ALBUMs; the frontend overlay
  (`initQobuzBrowse`) renders nodes as category rows and albums as tiles that open the shared album page (the
  library's own when a row carries `album_offset`, `lib/qobuzlibrary.js`; else qobuz-mode with About). Mallard's Qobuz
  screen opens the same: AppAlbumPage fed from /api/qobuz/album, one token per kind (`QobuzTokens`). Replaced the
  old Material-frame deep-link (Material has no app deep-link param).
