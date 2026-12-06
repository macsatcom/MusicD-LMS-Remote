# Bug and feature list

The open work, numbered. Each item is a branch and a pull request into `dev` of its own (CLAUDE.md §4). An item is
marked **Fixed** only when the owner says so; until then a merged item reads **On dev (testing)**.

The owner rule behind most of this list: **the web app and Mallard mirror each other** — every feature exists in both.

## Open

1. **Adopt Mandarin's development rules.** CLAUDE.md, quality gates, `dev` test builds (server `:dev` image, Mallard
   `mallard-test` APK), manual releases, CHANGELOG. — *In progress.*
2. **Mallard: share card.** The web app makes a share card for an album / now playing; Mallard has none. (Owner report,
   Mallard 0.2.0.) Both apps to be visually the same: both now draw Mandarin's card, from twin layouts
   (`public/sharecard-layout.js` / `ShareCard.kt`) held to one set of test cases. — *On dev (testing).*
3. **The web app (PWA) becomes Mallard.** Same name, look and features as the Android app (owner decision): Mandarin's
   hifi palette, Manrope + Young Serif, then shell, Home/Library, Album/Now playing, Artist/Apps, in phases. The web app
   still has the old UI (owner report). The iOS safe-area rules in CLAUDE.md hold throughout.
   Phase 1, the look (Mallard theme, the default): *On dev (testing).* Name and layout next.
4. **Rename everything to Mallard** (owner decision): server, docs, Pages, Docker image. Needs a careful transition —
   publish both image names for a while, keep the data volume, keep the MDRP1 share format, the repo rename is the
   owner's action and the Pages URL does not redirect.
5. **Mallard parity — playlists.** Stored playlists, Dynamic (Live) Playlists and Import: *on dev (testing)*. Still to come: Add to playlist from multi-select, saving/editing a Dynamic Playlist from the Library's Focus.
6. **Mallard parity — Qobuz.** Qobuz in search, the Qobuz album page, tile marks.
7. **Mallard parity — library management.** Merged albums (list, unmerge, rename), album edit and artwork rescue,
   Remove from Favourites in multi-select.
8. **Mallard parity — Labels.** The Labels browser and its settings; labels in search.
9. **Mallard parity — small items.** Smart Picks queue, single-zone mute, radio icon, player rename, sample-rate badge,
   the LMS settings link, share import/export, the random filter sheet, themes.
10. **Web app parity.** Apps/Radio browser, Play next, power and grouping from Now playing, artist Play all,
    More by / Appears on, Random Album dialog, previous/next album, size settings.
11. **Plugins phases 3–5.** Context menus, plugin settings, Material-only extras gated on detecting Material.
12. **Mallard: remove the Mandarin code that is no longer reached.**
13. **Shelf** (owner request): Mandarin's full-screen record-shop browser of the whole library (spines in 3D, choices
    by genre/artist/decade/format/favourites, its own player bar), in the web app and Mallard, behind a Settings switch
    that defaults off. Port from the Roon build's Node version (`lib/shelf.js`, `public/shelf*`) and Mandarin's Kotlin.
    Its fixed 4 s poll must become the adaptive 2 s/6 s one; its new page needs the iOS safe-area checks.
    Web app and server: *On dev (testing).* Mallard's native Shelf (Mandarin's, ported): *On dev (testing).*
14. **Away from home** (owner request). Mandarin's away mode is its built-in Tailscale (a userspace `tsnet` engine in
    the server and the Android app) plus its OWN phone player — not Slimproto. Phases: (0) document remote control over
    an ordinary Tailscale install; (1) Mallard as an LMS Slimproto player on the LAN (Mandarin Bridge's `Slim.kt`,
    adapted to real LMS — new ground, never run against LMS); (2) Tailscale built into the server image, relaying
    LMS's 3483/9000; (3) Tailscale built into Mallard. Phase 0 (the how-to): *On dev (testing).* Phase 2 (Tailscale built
    into the server image, Mandarin's musicdnet engine + lib/tailscale.js, Settings → Away from home in both apps): *on
    dev (testing)*; the LMS 3483/9000 relays wait for phase 1.
15. **Mallard's own logo** (owner request): as Rouen's is the MusicD duck blended with Roon's mark, Mallard's is the duck
    blended with Lyrion's waveform. Launcher icon, the PWA's icons, the share card's corner tile, the Pages site.
    The owner chose the flipped brass duck with the green waveform. — *On dev (testing).*
16. **Mallard updates itself** (owner request, as Mandarin): `mallard.json` beside every APK, Home's banner with
    Mandarin's update symbol, a Mallard row in Settings → System, a by-hand Mallard release channel. — *On dev (testing).*
17. **Play Protect blocked Mallard as harmful** (owner report, 0.2.0-t32). Cause: published APKs were signed with the
    public debug key, and t32 added REQUEST_INSTALL_PACKAGES for the self-updater. Fix: Mandarin's rule — publish only
    with the owner's private key (secrets), fail otherwise. Still blocked (t41, signed): the in-app installer itself
    (REQUEST_INSTALL_PACKAGES + downloading and launching an APK) is the trigger for a new app with no install history.
    Fix 2: Update hands the APK to the browser; Mallard installs nothing itself. — *On dev (testing).*
18. **Mallard's "Server settings" opened the web app's Home** (owner report), not the LMS settings pages. Now opens
    the page /api/lms/settings-info names, through this server's LMS proxy. — *On dev (testing).*
19. **Plugins, more** (owner request). The web app's Apps & radio browser (every plugin's menus, as Mallard's): *On dev
    (testing).* Adding plugins: Settings → LMS server → Plugins in the web app lists what LMS has installed and what
    its repositories offer, and installs, updates, removes, switches on/off and restarts LMS — through LMS's own
    plugin page (it has no command for this), so LMS checks every download itself; Mallard has the same Plugins
    pane (Settings → LMS server → Plugins): *on dev (testing)*. Widens item 11.
20. **Heard before it shows** (owner report, 29 Nov, Mallard log at 18:16): an album started from Random Album played
    about 5 s before the player showed it. The screen's poll had just heard "stopped" and waited its 6 s; only three of
    Mallard's buttons asked again after a tap, and none of the web app's did. Now every play, skip or queue change asks
    again at once, in both apps (one list of those requests: `public/play-watch.js`, core `PlaybackChange.kt`): *on
    dev (testing).*
21. **Plugin settings pages, one at a time** (owner request, 29 Nov). LMS's settings pages through the server's proxy
    (Mallard's plugin Settings, the web app's Server settings frame) with Material as the server's skin. TIDAL: its
    dropdowns were grey bars (Material swaps every select for custom-select's widget, whose dark fix is in a stylesheet
    the proxy doesn't pass) and Save Settings landed on the settings (LMS sizes the settings box once, at load): now
    Mallard's fields, Save pinned to the foot, the accounts table inside the screen (`public/lms-embed.css`,
    `lib/lmsembed.test.js`): *on dev (testing).* Then SimonArnold002's five plugins' pages (ListenBrainz Fresh
    Releases, Listen Later, Pitchfork Reviews, Listening History, Album Booklet): Save at the foot on a short page too:
    *on dev (testing).* Qobuz next, another day.
22. **SimonArnold002's plugins, natively** (owner request, 29 Nov: Pitchfork Reviews, ListenBrainz Fresh Releases,
    Listening History, Listen Later, Album Booklet; Album Booklet dropped, owner 30 Nov). First, a compliance hole the research found: with Pitchfork
    Reviews installed, the generic Apps engine passed its review blurbs (each row's second line, the detail page's text)
    to both apps. Withheld now for that plugin (`REVIEW_TEXT_TAGS`, `lib/apps.js`): *on dev (testing).* The native
    screens follow, one plugin at a time. Listen Later first: Add to Listen Later / Wish List on every album page, both apps
    (`lib/listenlater.js`, `public/listen-later.js`, core `ListenLater.kt`), and a plugin's Settings row in Mallard's Apps
    opening in the app: *on dev (testing).* Then (owner, testing it): a saved album opens Mallard's own album page,
    and ⋯ More gives the plugin's Move / Remove (any plugin's context menu works now); Mallard's Random
    Album card has Add to Listen Later; the web Shelf's album page has Listen Later and Wish List: *on dev (testing).* Its lists are folders
    in Apps (owner: "Listen Later (2) should be a folder with the albums within it"): *on dev (testing).* Home has
    Listen Later and Wish List rows, both apps, in Settings → Home Screen: *on dev (testing).* Its folders are album grids of
    the Library's tiles, and its icons Mallard's, in brass (owner, with screenshots): *on dev (testing).* Listening History next (owner's choice, 30 Nov): albums played open the album page, its lists newest first, By release
    the album grid, its sort row working (`lib/listeninghistory.js`, `lib/mpphooks.js`, `lib/apps.js` RUN_THEN): *on dev (testing).*
    It shows in Mallard's Apps and works (owner, 30 Nov; missing on first look, most likely the app list kept from
    before the install). #211's "it files itself under Radio" was wrong (OPMLBased puts every is_app in the apps
    menu) and is taken out. Pitchfork Reviews next:
    its lists the album grid, each review its album, artist and score, never its text; a reviewed album the library has
    opens the album page; its controls lines above the grid (`lib/pitchforkreviews.js`, `lib/appalbums.js` markLines):
    *on dev (testing).* ListenBrainz Fresh Releases next (owner, 30 Nov): its release lists the album grid, a
    release the library has (by its MusicBrainz release id, else its names) opens the album page, its top tiles named
    (`lib/listenbrainzfresh.js`): *on dev (testing).* Its Material home shelf ("For You", `LBFForYou`) could feed a
    Home row (owner, 30 Nov: wanted; item 27). Its top
    page is its headings as folders, the plugin's logo on each (owner, 30 Nov: "it'll tidy the page up"): *on dev
    (testing).* The side menu's Pitchfork opens the Pitchfork Reviews plugin
    while Lyrion has it, else the app's own screen (owner, 30 Nov; web `apps-browser.js`, Mallard `MenuStandIns`):
    *on dev (testing).*
23. **Tablets and the album page as Mallard's** (owner, 29 Nov: "tablet webpages and android tablet app … exactly as
    the phone Mallard app"; "the Shelf's three column view … for all tablet album views"; "fold phones … once opened
    they should have the 3 column view"; and the phone web page "exactly as the Mallard android app in every way,
    including no landscape view"). First, the album page: the web's is Mallard's on a phone and an upright tablet, and
    every tablet held sideways or fold opened shows the Shelf's three columns, both apps, by one rule
    (`public/album-page.css|js`, core `AlbumWords.wide`, `lib/albumpage.test.js`): *on dev (testing).* Then Now playing's
    cover Mallard's framed square on every screen (no two columns sideways), Home's rows one row, the Shelf's album view
    one column on a phone and an upright tablet, and the Shelf asking a sideways phone to turn back
    (`lib/tablet.test.js`): *on dev (testing).* Still to match on a phone: the mini player (Mallard's full-width bar).
24. **Plugins as the app's own screens** (owner, with screenshots of Qobuz, TIDAL, ListenBrainz and Pitchfork in Apps,
    29 Nov: "follow the same grid layout per screen size", "make the albums open to the Mallard album view", "use Mallard
    colour themes for the icons", "same for these icons"): album menus are the Library's grid, albums and playlists open
    as the album page, plugin icons in brass, both apps (`lib/appalbums.js`, `public/glyph.js`, `public/app-album.js`,
    core `Glyph.kt`, `AppAlbumPage.kt`): *on dev (testing).*

25. **Smart Picks** (owner, 30 Nov: "They are being formed and no carousel appears … Also implement the weighting
    Tune options"). First, Home's row: a day's first Home visit starts its build and was answered "building" with no
    picks; the web page then counted the day as loaded and never asked again until the next day. Now it asks again
    every 30 s while a build runs, and Mallard's Home the same (`public/home-picks.js`, `HomeRows.kt`,
    `lib/smartpickshome.test.js`): *on dev (testing).* Then Rouen's Tune (Listening window, Adventure, Genres, Decades,
    More from / Never start from), both apps, on Rouen's seeds (`lib/smartseeds.js`, `smarttune.js`, `smartlisten.js`,
    `public/smart-picks-tune.js`, `SmartTuneSheet.kt`); a Rebuild asked mid-build no longer lost (Mandarin has no Tune;
    Rouen's is the one meant): *on dev (testing).* Then Rouen's Why these picks, both apps (`public/smart-picks-why.js`,
    core `SmartWhy.kt`, `WhySheet`).
26. **Later** (owner, 29 Nov; "do all 3", 30 Nov): a plugin album's page has no review or About section, because the plugin gives none:
    it now has Tracks | About, the review looked up by title and artist through `/api/album/extras` (web `app-album.js`
    aboutArtist + app.js's `app-album` class, Mallard `AppAlbumPage` + core `AppRow.aboutArtist`): *on dev (testing).*
    Mallard's own Qobuz screen (side menu → Qobuz) still opens its older album page, to be made the album page: it is
    the album page now (AppAlbumPage fed from /api/qobuz/album, core `QobuzItem.asAlbumRow`/`QobuzTokens`), and an album
    the library has opens the library's own (`lib/qobuzlibrary.js`: `/api/qobuz/browse` rows carry `album_offset`; the
    web's Qobuz browser follows it too): *on dev (testing).*
27. **ListenBrainz "For You" on Home** (owner, 30 Nov: "Add the ListenBrainz For You row to Home"): a Home row of
    the plugin's own For You releases (its Material home shelf, `LBFForYou`), in both apps' Settings → Home Screen,
    shown only while Lyrion has the plugin. Not from `LBFForYou` (Material's, so only where Material is): the plugin's own
    For You list, walked through the MPP's engine (`lib/lbforyou.js`, web `home-lbforyou.js`, Mallard `LbForYou.kt`), so a
    release the library lacks opens the plugin's page for it: *on dev (testing).*
28. **Smart Picks: where each album is from** (owner, 30 Nov, list item 1): every pick shows its source — the service's
    logo (Qobuz, TIDAL…) or the library's book — at the tile's top right as the Library grid's tiles do, on the Home
    carousel, the grid and the Smart Picks screen; the screen (smaller art) also says "from Qobuz" / "from your library".
    Done (web `source-badge.js`, Mallard `TileSource` + core `Sources`; the server's `pickSource`): *on dev (testing).*
29. **Add a streaming album to its service's library from Mallard** (list item 2): a pick played rather than added, and
    then opened, has no way to add it; adding any streaming album goes to that service through Lyrion. The adding is
    item 30's. A pick not in the library now opens its own album page (Home's tile, the Smart Picks card's cover and
    words): found again in Qobuz (`/api/smart-picks/album`, lib/smartpickalbum.js) and shown as the Qobuz album page,
    with ⊕ "Add to Qobuz library": *on dev (testing).* Now playing's album, streamed from Qobuz and not in the
    library, opens its catalogue page the same way (the status carries the track's url, tag u): *on dev (testing).*
30. **The album page's streaming library controls** (list item 3): for any streaming album, ⋯ has "Add to X library" /
    "Remove from X library"; not in the service's library, a ⊕ in a circle where the heart is (the same as Add); added,
    the hollow heart, Remove staying in ⋯. Done (`lib/streaminglib.js`, GET/POST /api/streaming/library: TIDAL through
    its tidal_info/tidal_action by id, Qobuz through its favourites and the album menu's own Add/Remove row; web
    `streaming-lib.js`, Mallard core `ServiceLibrary` + AlbumHeartButton's ⊕): *on dev (testing).* A Qobuz album from
    Apps (no durable url) and other services get no control yet.
31. **Smart Picks from every source** (list item 4): confirm it isn't Qobuz alone — every streaming plugin LMS has, and
    local albums. Confirmed: Qobuz alone today. Owner, 30 Nov: picks stay DISCOVERY (artists not owned) — "from your
    library" only once a pick has been added; resolved on Qobuz first, then TIDAL (and any other service). Done: a pick is
    found on Qobuz first, then on TIDAL, Deezer or Spotify through each app's own search (`lib/smartsources.js`, the one
    search's engine); its service and album url are kept with it, and Play, Queue, Add (into that service's library) and
    its album page go back to it: *on dev (testing).* The library exclusion still reads Qobuz's favourites only.
32. **The artist page lists every album by the artist** (list item 5): not only the streaming favourites — as Mandarin
    and Rouen; those not in a service's library marked by its logo, with item 30's Add. Done, both apps: after the
    library's, "More on Qobuz and TIDAL" — each service's albums of theirs the library hasn't, one edition each (the plain
    one), newest first, an album two services have under the first; found through each app's own search, its artist row
    and the artist's page (`lib/discography.js`, `/api/artist-discography`); each tile wears its service's mark and a ＋
    into that service's library; a tap opens its album page: *on dev (testing).*
33. **Versions** (list item 6): one album's versions grouped by artist and title, whatever the edition words
    (remastered, deluxe, special edition…) and the year; each shows its source; not in the library a ＋, added a −
    (Mandarin's). The owner may refine the matching later. Done, both apps: the album page's Versions tab (under More in
    three columns): the library's albums by the same artist with the same title once the edition words (lib/album-version.js),
    a bracketed year and the service's marks are off, then each service's editions the library hasn't
    (`/api/album/versions`); each row its edition (or "1998 release") and source ("Your files", "Qobuz"…), ＋ for a
    service's, − for one added from a service, nothing for your own files: *on dev (testing).*
34. **Smart Picks' adding** (list item 7): the auto-add switch becomes Off / Add to library / Add to Listen Later (Listen
    Later only while its plugin is installed); a pick already in the library still offers Listen Later; with Add to
    library set, a pick still offers Listen Later. Listen Later and Wish List show only where the plugin is installed.
    Done: Settings → Smart Picks → Add the genre picks: Off / Add to library / Add to Listen Later (the last only while the
    plugin is in LMS; an older yes reads as library), and every card has ＋ Listen Later while the plugin is there, an
    owned pick too (`/api/smart-picks/later`; a streaming pick by its service and id, `listenlater add source:<service>`):
    *on dev (testing).*
35. **Share card: the review on or off** (list item 8): a switch for the Music & Artist Information review on the card
    (its reviews are sometimes wrong); the source to be worked on later. Settings → Artwork & metadata → Review on the
    share card, on by default: one switch on the server (lib/sharecardprefs.js), carried on /api/album/extras as `card`,
    which both apps' cards obey: *on dev (testing).*
36. **Android Auto** (list item 9): as Mandarin's and Rouen's; minimal for safety — Smart Picks, Random albums and
    Downloads. Done (Mallard): the car lists Random albums (the server's set of the day) and Smart
    Picks; a tap makes This phone the room (at home; away it already is) and the server plays the album there, so it
    sounds in the car from the phone, its controls Mallard's media session (`CarService`, core `CarShelf`). Mallard keeps
    no downloads: the third list comes with Music on Device (item 47): *on dev (testing).*
37. **The Shelf in the bottom bar** (list item 10): when on, it doesn't always appear in the bottom bar beside Library;
    find why; always there when on, and out of the side menu. Why: Mallard's bottom bar started from a kept setting
    nothing ever filled (SettingsKept is never attached), so it showed the Shelf only once the side menu or Settings
    had asked; the web's started hidden on every page load until the server answered. Both keep the last answer now
    (Mallard Store.navShelf, web localStorage) and ask again on coming back on screen: *on dev (testing).*
38. **Away from home: streaming albums cached ahead?** (list item 11): two stutters on streamed albums; confirm whether the
    server pulls the whole album while it starts playing — confirm only, for now.
    Confirmed (30 Nov): it doesn't. Only the library's own files are fetched ahead (by their LMS id); a streamed track
    plays from the bytes LMS streams to the phone's player, and LMS hands a player one track ahead at most. LMS has no
    command that gives out a service track's address, so nothing can fetch further ahead without side effects. Offered:
    keep the current and next streamed track whole in Mallard's cache (awaiting the owner). Owner, 30 Nov: yes, one
    whole track, playback still starting near instantly; no hidden player. Done: Mallard's player now holds up to 30
    minutes (still at most 48 MB) ahead instead of 5, so the playing track is fetched whole as fast as the network
    allows, a streamed one too, then the next one LMS hands over; it starts playing at 1.5 s held, as before:
    *on dev (testing).*
39. **Home carousels and the side menu** (list item 12): Home rows (in Settings → Home Screen) for Listen Later, Wish List
    (their folders) and New Releases (which changes each Friday by the plugin's settings — confirm what it does through
    the MPP). Listening History on the side menu too. The side menu in this order: Local Music, Qobuz, TIDAL, Smart Picks,
    Listening History, Pitchfork, Playlists, Dynamic Playlists; then Rescan library (Lyrion's rescan, then Mallard's) and
    Settings. Import a playlist moves to the Playlists screen's top right; Random albums, Home and Favourites leave it.
    Owner, 30 Nov: Local Music is ON HOLD (local music is still to be added to Lyrion). Labels and Merged albums stay,
    each shown only when needed: Labels while the feature is on, Merged albums only once an album has been merged.
    Done, both apps: the menu in that order (Apps kept after them, as it is the only way to the other plugins), Listening
    History its plugin's page while LMS has it, Merged albums only once one is (`/api/settings/features` `merged`),
    Import a playlist at the Playlists screen's top right; Home, Random albums and Favourites out (Home's rows reach
    them). New Releases is a Home row: the ListenBrainz Fresh Releases plugin's All Releases for THIS WEEK (Monday to
    Sunday, the whole current week shown so Friday's releases stay all weekend; how many weeks is the plugin's own
    "Weeks to show" setting), found by its This Week picture (`lib/lbforyou.js`, `/api/home/lbnew`). Rescan library was
    already Lyrion's scan, then Mallard's index (the server rebuilds when LMS's last scan moves). Listen Later and Wish
    List rows were already there (item 43): *on dev (testing).*
40. **Random albums stay put** (list item 13): the carousel and its wall show the same albums, the same on every return,
    new only on a refresh or at midnight. Done: the server keeps one set a day (`lib/randomalbums.js`, through
    lib/homepicks.js), `refresh=1` from the wall's Refresh only: *on dev (testing).*
41. **Backup and restore** (list item 14): everything Mallard keeps (settings, its database) backed up by hand or on a
    schedule (time and weekday), ten kept (the oldest dropped), in the data folder outside the container; restore from any
    of them; no passphrase; a backup to the phone too. Done: Settings → System → Backup in both apps (`lib/backup.js`):
    one file of the server's own state (its settings with the Lyrion connection and keys, favourites, album edits and
    merges, Dynamic Playlists, label choices, radio rooms, play history, Smart Picks, rescued covers — never caches, logs
    or the Tailscale identity) in data/backups; by hand or on a schedule (on, hour, weekdays); ten kept, the oldest
    dropped (three "before a restore" apart); each saved to the phone or brought back from a file; restore keeps a
    before-restore copy, then the server restarts: *on dev (testing).*
42. **Away from home: earbuds out** (list item 15): *removed (owner, 30 Nov: "it seems to be ok now").*
43. **Listen Later and Wish List carousels open their grids** (list item 16): as from Apps. Each row's title opens its
    list's folder as Apps shows it, the album grid (`/api/listenlater/albums` answers its `page`, lib/listenlater.js
    folderPage): *on dev (testing).*
44. **A Favourites carousel** (list item 17): opens to an album grid. A Favourites row on Home in both apps (Settings →
    Home Screen; the server's rows had left it out, so Mallard's never showed), its title opening Favourites, an album
    grid: *on dev (testing).*
45. **Playback to the phone, reviewed** (list item 18): look for quirks against Mandarin's and Rouen's away-from-home
    playback; the owner pulls logs when this comes up. The owner's log (30 Nov, 36 hours away and at home) showed:
    (a) twice a track stopped part-way with "corrupted stream" (once after a 10 s stall at 6 s) though the phone had it
    whole — the relay counted LMS's bytes, and the Opus's, as they ARRIVED, not as they reached the disk, so a reader
    following the spool found the disk behind, came up short, and skipped the rest of that stretch: a hole in the stream.
    Now counted once on disk (as lib/phonefiles.js already did); `lib/relayplayer.test.js` lags the disk and reads along.
    (b) Android Auto's lists came empty while the phone, away, was fetching the next track (the server answered in 3 ms;
    the phone gave up at 8 s): car lists now wait 20 s and, failing, show what the car last had. Checked and as they
    should be: the queue ahead held no files (Qobuz library albums) and cached by id once Mallard helper was in Lyrion;
    LMS dropped the phone player's connection three times and it was back in 3 s: *on dev (testing).*
46. **The side menu is read once** (list item 19): it re-reads its rows each time it opens; cache them. Why: Mallard
    built the menu afresh on each opening and asked four things in turn (the server's name, its switches, the services,
    the apps), rows popping in as each answered. Now `MenuKept` (MenuDrawer.kt) keeps them for the app's life, read in the
    background on coming on screen, after a setting is saved, or when five minutes old; the web's Pitchfork lookup is kept
    per room (`apps-browser.js`): *on dev (testing).*
47. **Music on Device** (owner, 30 Nov, list item 20): local playback of the music stored on the phone — a "Music on
    Device" Home carousel opening its own album grid screen — exactly as Mandarin does it (Mallard; the web page cannot
    reach a phone's own storage). Done (Mallard), as Mandarin's: Settings → Audio Devices → Music on device chooses a folder with Android's own
    picker (no permission asked; `LocalMusic`, Mandarin's engine: tags and covers read, kept, the folder watched); Home's
    "Music on device" row and its wall (Focus and Sort); its album page (`PhoneAlbumScreen`: Play Now, Shuffle, Queue,
    a track from itself); played on the phone's own player (PhoneStreamService's local mode, through the USB DAC too),
    the mini player and the lock screen's controls on it (`LocalNow`), Lyrion's relay and its player for this phone
    standing aside until Lyrion plays to the phone again; and Android Auto's third list, On this phone: *on dev
    (testing).*
48. **TIDAL albums in Apps refused** (found 30 Nov, mapping item 30): TIDAL's album rows play through its own
    `tidal_browse` and open ⋯ through `tidal_info`, and the Apps engine let through only an app's own tag (`tidal`), so
    every Play, Queue and ⋯ on a TIDAL album answered "That action isn't available" (403). An advertised app's own
    `<tag>_…` commands are allowed now (`lib/apps.js` allowedCommand): *on dev (testing).*
49. **Qobuz and TIDAL in the side menu, and their blank icons** (owner, 30 Nov, with screenshots): TIDAL wasn't in the
    side menu; the side menu's Qobuz ("Browse Qobuz") was plain text rows, unlike Apps → Qobuz / TIDAL; and several
    rows' icons were solid brass squares (Qobuz Search, My Playlists, Qobuz Playlists; TIDAL Featured, Playlists). Why
    the squares: LMS's own menu tiles sit 8px inside a clear margin, so the brass painter (glyph.js / Glyph.kt), looking
    for a tile only on the picture's outer edge, took a light tile with a thin mark for "a light shape on nothing" and
    painted it all. It looks a few pixels in now (a near-whole ring only, so round icons stay as they were). The side
    menu's Qobuz and TIDAL open their plugins' pages, as Apps does (Pitchfork's way); a Qobuz album there gets the ⊕ /
    "Add to Qobuz library" by its names (`lib/appalbums.js` withService), which Apps' Qobuz albums lacked: *on dev
    (testing).*
50. **Smaller genre boxes** (owner, 30 Nov, screenshot of Home's Browse by genre): the boxes are too big. Two to a
    row still, 56 tall (was 88) with the name at 15 (was 18) and a smaller disc, in Mallard and the web app's Mallard
    look: *on dev (testing).*
51. **No YouTube on the wall display** (owner, 30 Nov): remove the YouTube API key (Settings → Wall display on the web,
    Artwork & metadata in Mallard) and the wall display's YouTube video slides. Done: the key's rows are gone from both apps, its
    routes and the stored key from the server, and the display plays no YouTube; its keyless video clips (Dailymotion,
    iTunes previews) stay: *on dev (testing).*
52. **Qobuz and TIDAL vanished from the side menu after a Lyrion restart** (owner, 30 Nov: "Now they show — huge
    delay"): a service probe made while Lyrion restarted, or while its Qobuz menu was timing out, read as "not
    installed" and was kept five minutes (and the apps kept it longer). `lib/services.js` (moved out of index.js) keeps
    what was last known of a service whose probe FAILED and tries again within a minute; a definite answer (no plugin,
    signed out) still changes it at once: *on dev (testing).*
53. **This phone: when Lyrion sends no audio** (owner, 30 Nov, after a silent afternoon: "do the self-recovery for away
    playback"): after two quick server restarts Lyrion took the relay's stream connections and sent nothing, track after
    track, until it was restarted; the phone sat buffering and the server's Now playing said bit-perfect. From LMS's
    source: its stream answer always starts with headers, so silence means it hasn't read the request (busy, or out of
    file descriptors) and asking again can't help while that lasts. The relay now calls a stream that brings nothing in
    6 s stalled, lets it go without telling LMS (STMn would skip, STMd would say delivered — it used to send STMd for an
    empty stream), and `lib/relayrecover.js` checks LMS on a NEW connection: answering, the track is asked for afresh
    (`playlist index N`, twice at most); not, the phone is told "Lyrion isn't accepting connections — restart Lyrion".
    Now playing says Opus from the moment the phone asks for it: *on dev (testing).*
54. **A Qobuz album in the library reads as not in Qobuz** (owner, 30 Nov, TOOL – 10,000 Days): it is in the Qobuz
    favourites and in the library, yet its page shows ⊕ "Add to Qobuz library", adding fails ("Qobuz didn't find that
    album"), and from Search it showed added, then not. Why: the plugin marks titles " (Hi-Res)" (its labelHiResAlbums),
    " [E]", " [AI]", "* ", and the library knows the album without them, so the favourites key and the search behind
    Add never matched; and only the first 500 favourite albums were read. Both now: the plugin's marks set aside
    (`lib/qobuzlibrary.js` bareTitle), every page of favourites read (to 5,000): *on dev (testing).*
55. **One search for everything** (owner, 30 Nov): the bottom bar's Search searches the library and every app (Qobuz,
    TIDAL, …); a plugin's own search (Qobuz's, TIDAL's) uses that search, or exactly its look — not a bare dialog. Found
    on the way: Mallard's search never showed Qobuz or TIDAL at all (it asked three times and kept Pitchfork's part only).
    Now the server finds and runs each app's OWN search (`lib/appsearch.js`, `lib/search-routes.js`: its search row on
    its top page, or one level down under Search; the albums of its answer's album folder peeked), each a section of
    the search drawn with the Apps screen's rows and tiles (web `app-search.js`, Mallard core `AppSearch.kt`), and a
    plugin's Search row opens this search with its app first: *on dev (testing).*
56. **Screens refresh when nothing changed** (owner, 30 Nov, after all other work): lots of the UI reloads and redraws on
    returning to a screen that doesn't need it; look at the apps' caching (web and Mallard).
    Done for the screens that showed it most. A screen coming back is drawn at once from what it last showed and read
    again quietly behind, drawn again only when what it shows changed (`public/screen-keep.js`; Mallard `AlbumKept`,
    core `AppMenuKeep`). Web: Home's Listen Later, Wish List, Favourites and ListenBrainz rows (the plugin's lists
    read once in ten minutes); Home's Library row read again only when the Library's sort moved (a look at the Library
    always made it stale); Apps & radio's Back (no more "Reading…", and its place kept); Playlists, Dynamic Playlists
    and Favourites (no more "Loading…" on each open, the list's place kept). Mallard: the album page (no "Loading…" on
    returning; its About read once in ten minutes); a plugin's pages (Back no longer re-reads and loses its place);
    Home's rows left as they are when the answer is the same; Smart Picks and Playlists drawn at once: *on dev
    (testing).*
57. **Qobuz, TIDAL and the other plugins in the side menu within seconds of an update** (owner, 30 Nov, after all other
    work): after an update they take too long to show.
    Found: the web page asked which services Lyrion has ONCE per page load, and an answer made while the server or
    Lyrion was still starting ("none": no player yet, a plugin not answering) hid the rows until a reload; the server
    probed only when a client asked, kept a list of NO apps for five minutes, never dropped its apps list when Lyrion
    came back or a plugin was installed, and made the menu wait on every plugin's probe; Mallard showed nothing after a
    start until the answer came and kept a failed answer for five minutes. Now the server probes a reconnected Lyrion
    itself, at once and every 10 s while its plugins settle (an empty menu then isn't "signed out"), answers from what
    it keeps without waiting, says `known: false` before it knows, and forgets its apps after a reconnect, a plugin
    change or a restart; both apps keep the rows last known (drawn at once), ask again as the menu opens, and leave
    the rows alone (asking every 3 s) while the server doesn't know: *on dev (testing).*
58. **A streaming album in its service's library sometimes reads as not in it** (owner, 30 Nov, with screenshots and a
    log, after all other work): an album in the Qobuz favourites (Yard Act – You're Gonna Need A Little Music) shows its
    heart, then at times ⊕ (not in the library), so it is added again; across the board, not only albums favourited in
    Mallard. Lead: a /api/streaming/library check that took 15 s (the favourites walk through Lyrion) answered "not in"
    instead of "don't know"; a slow, failed or partial read must never flip the state.
    Found: the favourites walk answered `[]` ("none") when it failed or stopped part-way, and that empty list REPLACED
    the minute's cache, so every album in the account read as ⊕ until the next good read. Now `qobuzFavoriteAlbums`
    answers null when it couldn't read them all, the cache (`lib/qobuzfavcache.js`) keeps what it last knew, answers
    at once from it while one walk refreshes it, and until a first whole read says "don't know" (the heart is left as
    it is): *on dev (testing).*
59. **A Mallard helper plugin for Lyrion** (owner, 30 Nov, after all other work, "although it may mean doing things
    twice"): a small Perl LMS plugin of our own beside the server, giving what Lyrion's JSON-RPC can't — a streaming
    track's real address and album ids (cache ahead for Qobuz and TIDAL, item 38), the true favourites state from the
    Qobuz and TIDAL plugins' own code (item 58), and instant events for track changes, scans and plugins (item 57, less
    polling). The heavy work stays in the server; other plugins are called, never changed.
    First part done: `lms-plugin/MallardHelper` (Perl; `mallard version`, `mallard favorites service:qobuz|tidal`, the
    plugins' own favourite albums WITH their ids, read-only, an error and never "none" when a service can't say). The
    server is its repository (`lib/lmshelper.js`: the zip packed from the folder, the same bytes every time for LMS's
    sha1 check, and repo.xml at the address the app reached the server at); both apps' Plugins → Repositories add it in
    one tap, then it installs from Available as any plugin. With it in LMS, the Qobuz favourites and a TIDAL album's
    library state come from it (a library album matched by its extid's id), the menu walks the fallback: *on dev
    (testing).*
    Second part, CACHE AHEAD for Qobuz and TIDAL (owner's choice "Phone caches them": kept on the phone as the library's
    files are, the stream itself at home, its Opus away): helper 1.1.0's `<player> mallard stream url:…` answers a
    track's stream as its own plugin would play it on that player; the server (`lib/phonestreams.js`) names each
    `qobuz-<n>`/`tidal-<n>` in the phone's queue ahead and as it starts, fetches it (the address kept 5 min, asked again
    once when refused) and makes its Opus as a file's; only a track seen in a phone's queue is ever fetched, and the
    service's address never leaves the server. Mallard takes those ids as it takes a file's.
    Third part, EVENTS (no plugin needed): the server keeps a session on Lyrion's own push channel, Cometd
    (`lib/lmscometd.js`, `lib/lmspush.js`, checked against Slim/Web/Cometd.pm). A player's status is pushed when it
    changes and every 30 s, applied as the poll applies it (random album radio tops up at once), and the 2.5 s poll
    leaves that player alone while its pushes come; a finished scan, a library change or a player come or gone runs the
    poll's check at once; a plugin installed or switched (`prefset plugin.state`) asks its services and apps again at
    once. The poll stays the authority (connected or not) and takes a player back the moment its pushes stop.
    A FIXED PUBLIC ADDRESS (owner): https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml — the project's
    website (docs/helper, `npm run helper:pack`; a test fails when the plugin changes and it isn't re-packed). Live once
    dev is merged to main.
60. **The phone starts playing by itself when the network changes** (owner, 30 Nov: "when it drops to mobile data … the
    app starts playback … and it's not connected to Bluetooth. Playback shouldn't happen when moving from WiFi to mobile
    data onto VPN or back onto WiFi"). Found: when the phone's way to the server changes, its player in Lyrion says
    goodbye and hello again. A goodbye while Lyrion thought it was playing made Lyrion remember "it was playing", and the
    next hello resumed it (its power-on resume). Now the server pauses the phone's player in Lyrion before letting it go
    (waiting at most 2 s), sets it never to resume on its own (`powerOnResume PauseOff-NoneOn`), and the no-audio
    recovery starts nothing for a player no longer playing. On the phone: a pause it makes itself (headphones out,
    another app's sound) is told to Lyrion, Stop pauses Lyrion's player too, and only a fresh play from Lyrion starts
    sound (a track that fails, or one added to a stopped player, no longer does): *on dev (testing).*
61. **The server's update notes show raw** (owner, 30 Nov, a screenshot of Mallard's Settings → System offering
    v1.0.89): "### What's new", "**" and back-ticks printed as they are, sentences broken where CHANGELOG.md wraps them,
    and the notes cut mid-word at 600 characters ("**Add or remove*"). The server passed GitHub's release text straight
    through. Now `lib/releasenotes.js` makes it plain text — headings without #'s, items as "• ", a wrapped line joined
    back, bold, code and link marks gone — kept whole up to 2000 characters, else whole lines and "…"; Mallard shows up
    to 2000 too: *on dev (testing).*
62. **Is Mallard helper working? The app should say the version Lyrion really runs** (owner, 30 Nov: "How do I know
    the helper app works. Is it just a silent plugin"). Plugins → Repositories said "Mallard helper 1.1.0 is installed."
    with the number of the SERVER'S copy, so an older helper in Lyrion (1.0.0, which can't keep Qobuz or TIDAL tracks
    ahead) read as current. Now the server asks the helper itself (`mallard version`, a minute at a time) and both apps
    say "Mallard helper 1.1.0 is installed and working.", or "Lyrion has Mallard helper 1.0.0; 1.1.0 is available —
    update it under Installed, then restart Lyrion.": *on dev (testing).*
63. **Versions shows none; it should list Qobuz's and TIDAL's editions too** (owner, 30 Nov: "It shows versions on album
    pages but shows none available. This should show albums from Qobuz or Tidal not in the library as well for
    remasters, special editions etc. Look at Mandarin for what versions does"). Found: the services' editions came only
    from walking the artist's page on each service (its first four folders, judged as album lists), which on real Qobuz
    and TIDAL pages found nothing, with no fallback. Now each service is searched for "artist title" (its own search, all
    services at once, 15 s each, kept 15 minutes), its albums folder read to 100, and an edition kept when its title is
    the same record (edition words off) and the artist is credited (one of "A & B" is enough). MANDARIN'S RULES: the same
    title from another year with NO edition words is another record (Peter Gabriel's four), not a version; Mandarin's
    rows say where each is from, its year and its quality ("Your files · 1998 · 24/96"). Mandarin itself lists only
    copies in the library; the services' editions you don't have are this item's addition, with ＋: *on dev (testing).*
64. **One tile per album, its other copies under Versions** (owner, 30 Nov, choosing Mandarin's way): the same album in
    your files and imported from Qobuz or TIDAL, or in another edition, was a tile each. Now `lib/albumversions.js`
    groups them as Mandarin's Library.Versions.cs does — the same act and title with the edition words off, joined when
    the same year, either has an edition word, or different sources a year apart; a compilation never; an edition of a
    title several albums share (Peter Gabriel's four) can't say which and stays its own — and every list (Library, Home,
    random, search, artist pages, labels, the Shelf, the wall display) shows the MAIN version: your choice, else the best
    copy (lossless, rate, depth), then your own files, the newest. Tiles say "3 versions"; the album page's Versions lists
    the copies with Main; ⋯ on another copy says Make this the main version (kept in data/album-versions.json across
    rescans, and in backups). Every copy still opens and plays: *on dev (testing).*
66. **The Shelf's Favourites shows none in Mallard** (owner, 30 Nov, two screenshots: Favourites has a screenful, the
    Shelf's Favourites tab "No favourites yet"). The server marks a favourite `fv: 1` (lib/shelf.js); Mallard read it
    with `optBoolean`, which reads a NUMBER as false, so no album was ever a favourite there (the web page reads it as a
    truthy number and was right). Now Mallard reads 1 as a favourite (`ShelfLibrary`, ShelfTest): *on dev (testing).*
65. **Helper Step 1: Qobuz and TIDAL by album id** (owner, 30 Nov, from the helper plan): Mallard helper 1.2.0
    (`lms-plugin/MallardHelper/ById.pm`, read against plugin-Qobuz 3.7 and lms-plugin-tidal 1.10) answers `mallard
    search|album|library` and `<player> mallard play` with the services' own code by album id — no menus, no expiring
    tokens, no matching by name. The server asks it first where an album's id is known: a streaming album's library
    state and ⊕/− (`/api/streaming/library`), and Smart Picks' Play, Queue and Add (found by the service's own search for
    "artist title"); the menus stay the fallback for an older helper or a service that can't say. A play that can't read
    the album touches NOTHING in the queue (Lyrion's own `playlist play <album url>` clears it first). Also fixed: with
    TIDAL's sign-in lost, the favourites read as "none" (its plugin keeps that empty list a month): *on dev (testing).*
67. **Versions shows none, ever** (owner, 30 Nov, screenshots of two Qobuz imports — Foo Fighters' Your Favorite Toy,
    Olivia Rodrigo's 2026 album — "Versions regardless of in my library (streaming services or local) must show"). Found:
    a service's album was left out whenever the library had a copy with that title and year FROM ANY SOURCE, and
    whenever the MPP had marked it the library's (it marks by name) — so the album on TIDAL was hidden behind the Qobuz
    import, Qobuz's behind your files, and a new album with no other edition showed nothing. Now every copy is a
    version except the one the library imported from that very service; a service's copy opens as that service's page.
    `?debug=1` on /api/album/versions says what each service found and why anything was left out: *on dev (testing).*
68. **A Lyrion plugin can't be updated from Mallard** (owner, 30 Nov; with "a few gaps between Mallard and Lyrion in
    terms of settings"). Found, checked against Lyrion's own code (Plugins.pm, ExtensionsManager.pm, PluginDownloader.pm):
    (a) the helper's row said "update it under Installed" whenever the SERVER had a newer helper — but Lyrion installs from
    its repositories, and the website (the fixed address) follows main, so a :dev server was ahead and Installed had no
    Update to tap; (b) once an update has downloaded Lyrion lists the plugin NOWHERE until it restarts, so it vanished
    and a retry said "No update"; (c) Mallard gave up after a minute, while Lyrion reads every repository and waits for
    the download before it answers; (d) `restartserver` doesn't wait for a download. Now: the row says what LYRION offers,
    with Update on it, or "Add this server's repository" when the one Lyrion uses is behind; a downloaded change shows as
    waiting for the restart and a second Update is done; Restart goes through Lyrion's own page (it waits for downloads);
    Mallard waits two minutes. Repositories carries the Restart button too: *on dev (testing).*
69. **The Shelf's zone selector doesn't open over the album view on an iPad** (owner, 30 Nov: "tap on an album to show
    the three column view and then tap the zone selector … turns it brass and that's it"). Found: the zone menu and the
    volume sheet lived inside the shelf column, which is a size container — and Safari makes that a stacking context of
    its own, so their z-index (25) counted only inside it and the album view (22) covered them. Now both are the
    screen's, placed against the column as before (shelf.html, shelf-bar.css). Headless Chromium doesn't make the column
    a stacking context, so the e2e gives it Safari's (`contain: layout`) and sees the old page fail: **Fixed** (owner, 30 Nov: "iPad shelf fixed").
70. **Mallard without Docker** (owner, 30 Nov: "move to a native experience and in the end stop the need for a docker
    container"). The plan (nine steps, each its own pull request; the server stays as the fallback until the last): the
    server's work moves into the Mallard plugin inside Lyrion (library, edits/merges/versions, favourites, Dynamic
    Playlists, Smart Picks, MPP, Home, settings, backups; the web app, wall display and Shelf served by Lyrion), a
    companion program the plugin ships and runs (Tailscale, Opus), and Mallard itself (This phone a real Lyrion player;
    live control and Lyrion's push straight to Lyrion). OWNER'S DECISIONS: the plugin runs on EVERY OS Lyrion runs on,
    no exceptions; away from home lives in the plugin — no container, no external software, only Lyrion, the plugin and
    Mallard; record labels stay (from the Music & Artist Information plugin); the wall display and web Shelf stay.
    **Step 1 — the library from Lyrion's database**: helper 1.3.0 `mallard albums` (Library.pm: LMS's own `albums`
    rows, each with its added time, first track's format and genre, and plays, three queries a page of 1,000) replaces
    the server's sweep of every track (lib/helperfacts.js; the sweep stays as the fallback): *on dev (testing).*
    **Step 2 — your data kept in Lyrion**: helper 1.4.0 `mallard store` (Store.pm: each state file a document with a
    revision in the plugin's own SQLite in Lyrion's PREFS folder; a write over a newer revision refused). The server
    mirrors its twelve state files into it (lib/pluginstore.js, every 15 s): settings without the Lyrion login, address
    or API keys; a new or emptied container takes them back and restarts once; changed in both, Lyrion's wins and this
    copy is kept aside in data/plugin-sync/ — nothing silently lost. Rescued covers and label logos move with Step 5:
    *on dev (testing).*
    **Step 3 — the library core in the plugin**, part 1: the server's pure album rules ported to the plugin's Perl —
    Search.pm (folding, artist identity and splitting, the scorer), Albums.pm (editions, Qobuz marks, release kinds,
    quality badges and Now playing's line, an owner's edit over a row), Layers.pm (merges with their rescan repair,
    versions and the main copy) — and lib/plugin-parity.test.js, which runs the JavaScript and the Perl over one table
    and fails on any difference. Tested against a REAL Lyrion 9.2 run from source in the sandbox: *on dev (testing).*
    Part 2a: the Library wall's view and facets moved out of index.js into lib/libraryview.js (index.js 273 lines
    shorter), unchanged — the server's answers to 22 wall and facet queries against a real Lyrion are byte-identical
    before and after — so the plugin's port of it can be held to it: *on dev (testing).*
    Part 2b (helper 1.4.3): the plugin builds the library's OWN index from Lyrion's database — Lyrion's album rows, each
    album's facts (Step 1), then your edits, merges and chosen versions from the plugin's store (Step 2) — rebuilt when
    a scan ends or any of those changes, in slices so Lyrion stays responsive; and answers the app's first questions
    itself at /mallard/api/ (status, search, the Library wall and its Focus counts). Rows.pm and Views.pm are ports of
    the server's album rows and lib/libraryview.js, held to them by the parity test; on a real Lyrion with an edit, a
    merge, a chosen version and plays, the plugin's answers to 31 search, wall and facet questions are the server's,
    exactly. Not yet in the plugin: rescued covers (Step 5) and record labels (from MAI, later). FOUND ON THE WAY: the
    store (1.4.0) refused every document with a letter outside ASCII — an album by Björk — because it read Lyrion's
    already-decoded text as UTF-8 bytes; so your merges or favourites with such a name were never kept in Lyrion. Fixed
    (the test stand-in had hidden it by decoding characters; it now behaves as Lyrion's does): *on dev (testing).*
    Part 2c (helper 1.4.4): an album's page and playing it, from the plugin — /mallard/api/album and play, play-multi,
    play-track, play-tracks (Album.pm: ports of the track rows, the page — moved out of index.js into
    lib/libraryview.js albumDetail for it — and tracksForRecord/playRecord, a merge's discs in order). On a real Lyrion
    with a connected player: every album page equal to the server's, and each of 16 play requests (good and bad) answered
    alike and leaving the player's queue the same. And: while a Mallard server mirrors the store (it asked for the list
    within a minute), the plugin keeps NONE of its own writes — to the server one is "changed in Lyrion", so it would
    take Lyrion's copy and restart; a merge's rescan repair is used at once and kept by the server, which makes it too:
    *on dev (testing).*
    Part 2d (helper 1.4.5): the library's browse answers from the plugin — an artist's albums (with Lyrion's own
    contributors), library stats, genres, decades, Home's "Not played in 6 months", and the Random walls with today's set
    (lib/browse.js, moved out of index.js, and its port Browse.pm, held together by the parity test). All alike on a real
    Lyrion, today's random set included. FOUND ON THE WAY, a second Step 2 bug: Lyrion reads a command's value only to
    the first line break, and the server writes favourites, Home picks, Dynamic Playlists, radio, Smart Picks, edits and
    merges with line breaks — so the store refused every one ("not JSON") and only the untouched files reached Lyrion.
    The server now sends each as compact JSON and compares documents by content: *on dev (testing).*
    Part 2e (helper 1.4.6): Home's "Recently played" and Album of the Day from the plugin (finding an album by name, the
    play log's recent albums and the day's hash moved into lib/browse.js; homepicks' "pick once per period" ported, kept
    in the store's home-picks or held while a server mirrors): alike on a real Lyrion, the day's album included:
    *on dev (testing).*
    Part 2f (helper 1.4.7): the Shelf's "More by", the merges screen and search status from the plugin (albumMore and
    mergesList moved into lib/browse.js, ported in Browse.pm): alike on a real Lyrion: *on dev (testing).*
    Part 3a (helper 1.4.8, the first of the remaining API): the Favourites screen and the hearts' keys from the plugin —
    Favourites.pm, keyFor's FOURTH copy (lib/favourites.js listOut, moved out of index.js, ported beside it), held to the
    server's table of awkward names by the parity test: alike on a real Lyrion: *on dev (testing).*
    Part 3b (helper 1.4.9): stored playlists from the plugin — the list with each tile's four covers (filled from the
    library), a playlist's tracks, playing one and playing from a track (lib/playlistsview.js, moved out of lib/lms.js
    and index.js, ported in Playlists.pm). On a real Lyrion with a mixed playlist and an empty one: alike, and playing
    leaves the same queue at the same place: *on dev (testing).*
    Part 3c (helper 1.4.10): the library's own changes from the plugin — an album's edit (name, artist, year; a merged
    album's name on its merge), removing edits, merging albums, growing and undoing a merge, choosing an album's main
    version (lib/albumedits.js setEdit, lib/albummerges.js mergeRows/renameRow/resolveItems made pure, ported in
    Writes.pm). WHILE A SERVER MIRRORS THE STORE THE PLUGIN REFUSES EVERY ONE (409): the server keeps them while it runs.
    On a real Lyrion, the same 16 changes made on the server and then on the plugin from the same start give the same
    answers, the same stored documents and the same Library wall after each. Saving a COVER from Lyrion waits for the
    artwork step (501 until then): *on dev (testing).*
    Part 3d (helper 1.4.11): the players from the plugin — the zone list, a zone's state with Now playing's quality line,
    the queue, Now playing's album, and every transport request (play/pause/next/previous/stop, seek, volume and mute,
    play from here, remove from the queue, move to another room, pause all, mute all), each mode a concrete value
    (lib/zonesview.js, moved out of index.js; Zones.pm ports it with lms.js's status reading). On a real Lyrion with a
    connected player, 35 reads and requests (good and bad) answered alike, and the player's state after each the same.
    "This phone" waits for the phone's own step: *on dev (testing).*
    Part 3e (helper 1.4.12): the heart and playlist changes from the plugin — favourite one album (toggle) or several,
    un-favourite several, each mirrored into Lyrion's OWN Favorites as the server does (read first: its command line
    doesn't de-duplicate; deleted by url); add tracks or albums to a new or existing playlist, delete a playlist
    (lib/favourites.js addRow/removeRow/toggleRows/lmsUrlFor made pure, ported in Favourites.pm). On a real Lyrion the
    same 14 changes on the server and on the plugin give the same answers, the same favourites, the same Lyrion
    Favorites and the same playlists. FOUND ON THE WAY (server): an album sent with offset null — a catalogue album —
    was filed in Lyrion's Favorites under the library's FIRST album (Number(null) is 0); fixed, and the parity test
    holds it: *on dev (testing).*
    Part 3f (helper 1.4.13): the Player pane and the rescan from the plugin — a player's settings in one answer, its
    name, power, shuffle/repeat, Don't Stop The Music, sync, any pref; rescan (only Lyrion's own modes are sent) and
    reindex (lib/zonesview.js syncGroupsOf/dstmOf/prefOf/playerSettingsOut, moved out of lib/lms.js and index.js, ported
    in Zones.pm). 21 reads and changes alike on a real Lyrion, the player's state after each the same. FOUND ON THE WAY
    (server): a pref posted with no value wrote the words "undefined" or "null" into the player's settings; now 400
    (both apps always send one): *on dev (testing).*
    Part 3g (helper 1.4.14): the app's settings and Dynamic Playlists from the plugin — Home rows (repaired, a new row
    appended switched on), the feature switches, the Shelf and share-card switches (the store's "settings", without the
    login and keys); Dynamic Playlists listed, opened, played whole, made, saved over, deleted (lib/liveplaylists.js made
    pure: makeRules/ordered/summaryOf; Settings.pm and LivePlaylists.pm port them and lib/features.js's rules). Alike on a
    real Lyrion: the reads, and the same 19 changes on the server and on the plugin from one start: *on dev (testing).*
    Part 3h (helper 1.4.15): Random Album Radio and the play-something buttons from the plugin — radio on/off per player
    (the store's radio-zones) with the plugin's OWN radio engine (whole albums as the queue runs down; it runs only while
    no server mirrors the store, so two radios never both add), play something unheard, and the Shortcuts' play-random /
    play-unheard by player name (Radio.pm ports lib/radio.js radioDecision). FOUND ON THE WAY (server): radio was meant to
    stand down while Lyrion's own Don't Stop The Music is on, but read a pref that doesn't exist (`dontstopthemusic`,
    always null on Lyrion 9.2) — so both filled the same queue. It now reads plugin.dontstopthemusic:provider ("0" off).
    And the Shortcut's "unheard" drew from every copy of an album, not one per album. On a real Lyrion both radios start
    an album, both stand down for Don't Stop The Music, and the 11 radio/play steps answer alike: *on dev (testing).*
    Part 3i (helper 1.4.16): the Shelf's library from the plugin — the whole library in one answer, in the artist order,
    each album's Formats tile and the tiles in order, genres commonest first, favourites marked, off (403) unless the Shelf
    is switched on; a page that sends back its signature is told `same` (Shelf.pm ports lib/shelf.js, factsOf and
    public/shelf-format.js; lib/shelf-routes.js shelfAnswer made pure for it). Labels come with the Labels work. FOUND ON
    THE WAY (plugin): a feature switched OFF read as ON in Perl (the JSON false is a reference, and a reference is true);
    Settings::enabled answers 1/0. Alike on a real Lyrion, off and on and by signature: *on dev (testing).*
    Part 3j (helper 1.4.17): playlist shares from the plugin — a share made (from a stored playlist, or a list of tracks),
    read against the library (what it holds of it, album by album, and what it doesn't), and saved as a stored playlist
    (Share.pm ports lib/share.js, the MDRP1 format shared with the Roon build, and the new lib/shareimport.js, split out of
    index.js). A blob either side makes reads in the other. The plugin writes gzip by hand over raw zlib, as Lyrion's own
    code does: Lyrion bundles an old gzip constants module that a newer gzip module refuses to load beside, and that
    stopped the whole plugin loading. FOUND ON THE WAY (server): an album credited to several artists ("Jay-Z & Kanye
    West") was never found by the one a share names — the check compared each credit's record, not its name, so it never
    matched; and a share of a stored playlist sent each track's place in the playlist as its track number. Alike on a real
    Lyrion: 20 make/read/save checks, the stored playlists and the 60 write steps: *on dev (testing).*
    Part 3k (helper 1.4.18): the streaming services and the online library from the plugin — which services Lyrion has
    and which are signed in (each asked as the server asks: `can`, then its own top menu with a player, ten seconds to
    answer; kept five minutes; a probe that fails keeps what was known and is asked again within a minute; for two
    minutes after Lyrion starts an empty menu is a plugin still starting), and the streaming albums in the library with
    why there may be none, in the words both apps show (Services.pm ports lib/services.js decide/rootStatus and
    lib/onlinelib.js answer/sayFor, made pure for it). The plugin's index now says when it was built. Alike on a real
    Lyrion: the services (its own Sounds & Effects app signed in, Qobuz/TIDAL/Deezer/Spotify absent) and the online
    library under each of its switches: *on dev (testing).*
    Part 4a (helper 1.4.19): every plugin's menus from the plugin (the MPP engine) — the apps and radio Lyrion offers,
    any menu as the apps draw it, a row's action run, a plugin's search (Apps.pm ports lib/apps.js's merge rule, rows and
    menus; AppAlbums.pm lib/appalbums.js; ApiApps.pm keeps the tokens, thirty minutes, and runs only what Lyrion
    advertised). Shared helpers: JS.pm (JavaScript's rules where Perl's differ) and Ask.pm (a command asked as the server
    asks one, answered once, eight seconds). The per-plugin hooks (Listen Later, Listening History, Pitchfork Reviews,
    ListenBrainz Fresh Releases) come next. Alike on a real Lyrion: its Sounds & Effects app walked, played, added and
    each row's More, and the refusals (23 checks): *on dev (testing).*
    Part 4b (helper 1.4.20): the plugin on every Lyrion (an audit of what each platform's Perl carries: Windows,
    macOS, Docker, .deb, RPM, piCorePlayer, the no-CPAN tarball). Lyrion 9.0 or newer (install.xml minVersion; 8.x's
    32-bit Windows build packs too few modules); every module compiles on Perl 5.10, Lyrion's floor (no /a, no s///r:
    lms-plugin/test/minversion.pl in CI); Unicode::Normalize and Unicode::Collate loaded guarded in ONE place (Fold.pm:
    a minimal Perl without them still runs the plugin and says so in Lyrion's log; lms-plugin/test/fold.t), Lyrion's own
    Digest::SHA1, no `use sort`, one number check (JS.pm isNum). FOUND ON THE WAY: the parity test now prints the
    plugin's answers with JSON::XS, as Lyrion does — and found Perl's shared zero (`scalar @empty`, `scalar grep`) printed
    as the TEXT "0" in every empty count the plugin sends (total, matched, indexed…), and an album's bit depth and rate
    printed as text: all numbers now. And `\s` with /a was ASCII-only where JavaScript's is Unicode's (a no-break space
    before an edition): it matches now. Alike on a real Lyrion: every comparison and the 60 write steps: *on dev (testing).*
    Part 4c (helper 1.4.21): the MPP's per-plugin hooks in the plugin's engine — Listen Later's sections as folders (known
    by place) and its saved albums found in the library; Listening History's entry lists kept lists and its releases the
    album grid; Pitchfork Reviews' rows cut to "Album" over "Artist · score" (the review text never leaves); ListenBrainz
    Fresh Releases' releases as the album grid, its headers as folders, its tiles named by picture, an album found by its
    MusicBrainz release id (MppLater.pm, MppReviews.pm, MppHooks.pm port the hook halves of lib/listenlater.js,
    lib/listeninghistory.js, lib/pitchforkreviews.js, lib/listenbrainzfresh.js, lib/mpphooks.js). None of the four is
    installed in the sandbox's Lyrion: the parity table holds them (every deliberate break caught), the engine's real-
    Lyrion run is unchanged: *on dev (testing).*
    Part 4d (helper 1.4.22): Listen Later's own routes from the plugin — whether it is installed (Lyrion's `can`, kept a
    minute; no answer is not "no"), Home's Listen Later / Wish List / Played rows (the list's albums the library holds,
    what it doesn't, the plugin's own page), and an album page's "Add to Listen Later / Wish List" by the plugin's own
    `listenlater add` (ApiListenLater.pm; MppLater.pm ports addWords and serviceWords, Smart Picks' streaming adds).
    Alike on a real Lyrion without the plugin: its answers, and every refusal (13 checks): *on dev (testing).*
    Part 4e (helper 1.4.23): the one search from the plugin — the apps that can be searched, and each app's OWN search
    found through the engine (a search row on its top page, else one level down under a row named or pictured Search),
    kept twenty minutes, twelve seconds each, an answer that is folders peeked for its album folder by its rows
    (AppSearch.pm ports lib/appsearch.js and lib/search-routes.js). Pitchfork Reviews is never searched. Alike on a real
    Lyrion (its one app has no search of its own: "none"; every refusal; 10 checks): *on dev (testing).*
    Part 4f (helper 1.4.24): Home's ListenBrainz rows from the plugin — For You (its tile by the name its picture gives
    it) and this week's New Releases (by its picture; All Releases standing in), walked through the engine, kept two
    minutes (ApiLbForYou.pm ports lib/lbforyou.js). TESTED AGAINST A STAND-IN: a sandbox-only Lyrion plugin serving menus
    shaped like ListenBrainz Fresh Releases' (the real one untouched, never copied) — server and plugin walked alike, and
    it FOUND: the plugin's engine looked albums up only if its index happened to be built already, so after a Lyrion
    restart a release the library holds opened the plugin's page instead of the library's. The engine now waits for the
    index, as everything else does. Alike on a real Lyrion: the rows, its folders, releases and pages (11 checks): *on
    dev (testing).*
    Part 4g (helper 1.4.26): Qobuz from the plugin — the favourites' keys, the native browser, an album's page, play and
    queue, a favourite turned on or off by token or by title (ApiQobuz.pm; QobuzMenu.pm ports the new lib/qobuzmenu.js,
    the menu reading moved out of lib/lms.js, 156 lines lighter, and index.js's qobuzFavKey). The favourites: the helper's
    own list first (with ids), else the menus, never "none" from a walk that stopped part-way. TESTED AGAINST A STAND-IN
    Qobuz (sandbox only): its search box, favourites with an Albums folder, album pages whose "Add to / Remove from
    favorites" really toggles — the server and the plugin answer alike, 23 checks. NOTED, NOT FIXED (needs the real
    plugin's shape): the native browser's Search entry reads as "Qobuz needs re-authentication" when its page holds
    only the search box. The external search (with Pitchfork's) comes with the Pitchfork port: *on dev (testing).*
    Part 4h (helper 1.4.27): a streaming album in its service's library — the ⊕/✓ on an album page, read and changed
    (ApiStreamingLib.pm; StreamingLib.pm ports which album a page names and the Qobuz search's match). By its id first
    (the helper's own `mallard library`), else TIDAL's collection or its info row, else Qobuz's favourites and its album
    menu's own Add/Remove row, found by token, by favourite or by a search; a change is believed a minute. FOUND on the
    way: the server kept "no search here" for good when a Qobuz search ran while Qobuz was still starting, so every later
    search (and every add by name) found nothing until a restart — now only a found entry is kept, on both sides.
    Alike on a real Lyrion against the stand-in Qobuz (TIDAL absent: both say it didn't answer), 14 checks, and the
    plugin's changes reach the account: *on dev (testing).*
    Part 4i (helper 1.4.28): an artist's albums on the services and an album's versions (ApiDiscography.pm; Discography.pm
    ports what the artist page adds, its heading, the credits, the editions and Mandarin's "another record" rule — the
    server's lib/discography.js had them inside its routes, now plain functions both copies are checked by). FOUND: the
    plugin's one search (1.4.23) never ran a search at all — a Perl precedence slip made every search box read as "doesn't
    take a search". Fixed, and the parity test now checks it (it fails on the old line). Alike on a real Lyrion against the
    stand-in Qobuz: the artist pages and versions (15 checks) and the one search (10): *on dev (testing).*
    Part 5a (helper 1.4.29): covers and a Pitchfork review card's album, from the plugin. A cover is a REDIRECT to Lyrion's
    own sized cover (or its imageproxy for a remote picture): Lyrion already resizes and keeps them, so no bytes pass
    through the plugin (ApiImages.pm). The review card's library match is ApiReviews.pm; COMPLIANCE holds — `review` is
    always null. The server's pure halves moved into lib/coverpath.js and lib/reviewmatch.js (lib/lms.js and index.js
    shorter). A rescued cover ("art-…") comes with the artwork step. Alike on a real Lyrion, the same bytes at every size,
    19 checks (the sandbox's albums have no covers of their own: an unknown id's placeholder and a remote picture stand in):
    *on dev (testing).*
    RECORD LABELS (owner, 1 Dec): the Music & Artist Information plugin gives NO album label (its source read: no command,
    menu or lookup returns one — only a local album.nfo's text row). The owner's choice: labels from Lyrion first (Qobuz's
    own label for a Qobuz album, as lib/lmslabels.js reads it), then free lookups with no account or key — MusicBrainz by
    the album's MusicBrainz id, then Apple's iTunes search. Discogs, TheAudioDB, the qobuz.com scrape and label logos
    are not ported.
    Part 5b (helper 1.4.30): an artist's page — photos and the biography from Music & Artist Information, band members
    from MusicBrainz (ApiArtistInfo.pm; ArtistInfo.pm ports lib/albuminfo.js's text and photo reading, now plain
    functions there; MusicBrainz.pm is the plugin's one rate gate, a second apart, on a timer; Web.pm is its JSON GET over
    Lyrion's own non-blocking HTTP). The server's band-member lookup now uses the same MusicBrainz address setting as its
    other lookups. Alike on a real Lyrion against sandbox stand-ins for Music & Artist Information and MusicBrainz
    (8 checks), kept answers not asked again, and the plugin's MusicBrainz requests 1.1 s apart: *on dev (testing).*
    Part 5c (helper 1.4.31): an album page's About (ApiExtras.pm) — the library's year, the review from Music & Artist
    Information (by album id, then names; fifteen seconds), Pitchfork's score, Best New Music flag and link (Pitchfork.pm),
    the share card's switch. COMPLIANCE: the Pitchfork lookup's check of WHOSE review a page is now lives in ONE function,
    judgeReview, on both sides, and the review's text never leaves it — lib/pitchfork.js no longer returns it at all (it
    used to return it and rely on the route to drop it). Gate.pm is the plugin's rate gate (MusicBrainz's and Pitchfork's
    each); Web.pm reads a page's text too. FOUND AND FIXED (both sides): an accented artist's review address lost the
    letter (Björk → "bj-rk"), so those albums never found their Pitchfork score; accents now come off as Pitchfork's own
    addresses do (bjork-homogenic). The record label is null here until the labels step. Alike on a real Lyrion against
    stand-ins for Music & Artist Information and Pitchfork's pages (11 checks, the card's switch both ways, a review of
    another artist refused on both, and no review text in any answer): *on dev (testing).*
    Part 5d (helper 1.4.32): finding an album's cover — the editor's grid (ApiCovers.pm): Music & Artist Information's
    covers, Cover Art Archive by the files' MusicBrainz id, a MusicBrainz release-group search, iTunes; and the grid's
    picture preview. Covers.pm ports lib/albumart.js's matching rules (now plain functions there). UrlGuard.pm is the
    plugin's SSRF guard (lib/urlguard.js's private-address rules; names resolved by Lyrion's own non-blocking resolver,
    one IPv4 address where the server checks every address; Lyrion itself the one exemption, as the server's). Saving
    a cover comes next. Alike on a real Lyrion against stand-ins for Music & Artist Information, MusicBrainz and iTunes
    (20 checks: every source, a tribute band's release group and iTunes' "(Deluxe)" refused, the same picture bytes from
    Lyrion itself, and private, cloud-metadata, unresolvable and non-picture addresses refused on both):
    *on dev (testing).*
    Part 5e (helper 1.4.33): saving an album's cover (ArtStore.pm) — chosen by hand in the editor (past the URL guard,
    downloaded and kept, its key in the edit) or found for an album with none by the background sweep (the sources in
    order, the first that downloads; a miss retried after a week). Kept in <prefs>/plugin/mallard-artwork/ (prefs: a
    cache clear keeps them), content-addressed ("art-" + sha1), served by the plugin's /image; the index lays them over
    Lyrion's rows as the server's buildIndex does. The sweep runs alongside a server too: the same album and address
    make the same key, so both find the same covers without sharing files. NEEDED BEFORE THE CONTAINER IS RETIRED: the
    covers the server already saved (data/artwork) must be copied into Lyrion — they are not mirrored. Alike on a real
    Lyrion in two phases from the same start (15 checks: the sweep's covers and their bytes, a hand-chosen cover and its
    bytes, a replacement, refused, non-picture and missing addresses, Remove edits): *on dev (testing).*
    Part 5f (helper 1.4.34): record labels, read side (Labels.pm ports lib/labels.js's rules and its index; ApiLabels.pm
    the label of the week, the Labels screen, a label's albums and the Labels setting; and the label each album is for
    the search, the album page's About, the Shelf and the Library's label facet). The labels come from the store: the
    server's labels cache is now MIRRORED (lib/pluginstore.js DOCS "labels-cache"), so the plugin shows the same labels
    while a server runs and the labels found survive the move to Lyrion; the override and merges were already. As on
    the server, the label lists exist only while Labels is on; an album's own label is read either way. isoWeekKey moved
    from index.js into lib/homepicks.js (one copy to hold the plugin's to). FOUND AND FIXED (both sides): a label is
    opened by the name it is LISTED under (both apps' tiles and search rows send it), and a merged label listed under its
    new name — or asked for by a merged source's name — opened an EMPTY page; it now finds its albums. Finding labels
    (Lyrion's Qobuz label, MusicBrainz, iTunes) comes next. Alike on a real Lyrion over seeded labels with an override,
    a merge and a management credit (21 checks): *merged (#302).*
    Part 5g (helper 1.4.35): the plugin FINDS labels itself (owner, 1 Dec: "Lyrion + free lookups" — no accounts, no
    keys; Discogs, TheAudioDB, the qobuz.com scrape, the file-tag pass and label logos are not ported). LabelScan.pm, for
    each album with no label: Lyrion's own album info for a Qobuz album (the Qobuz plugin's "Music Label: …", asked again
    once 2.5 s later), then MusicBrainz (the album's release by its id, else a release search, through the one gate),
    then iTunes (refused → left out for the rest of the scan). Saved as found in labels-cache, the server's own shape;
    an album every source missed rests 30 days. It runs only while Labels is on and NO server mirrors the store (then
    the server owns labels-cache), stops while Lyrion scans, at most every 12 hours unless asked. Routes:
    labels-scan-status, labels-scan-log, labels/rescan, labels/rescan-force, POST settings/labels. What each source's
    answer says is lib/labelsources.js, now shared by lib/labels.js and lib/lmslabels.js, and LabelSources.pm, held
    together by the parity test. On a real Lyrion with no server, stand-ins for MusicBrainz and iTunes (20 checks): three
    labels found, a booking credit refused, the log, Rescan, a forced rescan, refused while a server mirrors. Lyrion's
    Qobuz step is held by the parity table only (the sandbox library has no Qobuz album): *merged (#303).*
    Part 5h (helper 1.4.36): merging label tiles in the plugin — POST labels/merge { items: [target, ...sources] } and
    DELETE labels/merge/<sourceKey>, writing labels-merges in the server's shape; refused while Labels is off, and while a
    server mirrors the store (it keeps the merges then). The merge rule is lib/labelmerges.js (out of lib/labels.js) and
    Labels.pm mergeDoc/unmergeDoc; the parity test runs the server's own mergeLabels/unmerge over its file against the
    plugin over the store, step by step. FOUND AND FIXED (server): a merge whose target or a source was null answered 500;
    now "Invalid target", and a null source is passed over. Label logos stay out (owner: they came from Discogs, with a
    key). On a real Lyrion, the plugin alone (16 checks): merged under a new name, a source's name opens the merged label,
    unmerge, the log, both refusals: *merged (#304).*
    Part 5i (helper 1.4.37): a new playlist and renaming one (POST playlists/create { name } → { id, created }, created
    false when the name was taken and Lyrion made nothing; POST playlists/rename { playlist_id, name }) — playlists are now
    whole in the plugin. Alike on a real Lyrion, server and plugin each under their own names (11 steps: made, the name
    taken, three empty names, renamed, three refusals, the playlists after, an unknown playlist): *merged (#305).*
    Part 5j (helper 1.4.38): Pitchfork's review listings (GET pitchfork/reviews?type=latest|best, kept six hours, never
    an empty one; Latest from the RSS feed when its listing fails) and the outside search (GET search/external: six
    Pitchfork reviews and six Qobuz albums, ten seconds each, Qobuz only while usable, its albums tokens for qobuz/play).
    The server's listing code moved out of lib/pitchfork.js into lib/pitchforklist.js, its reading split from its
    fetching; the plugin's copy is PitchforkList.pm (+ ApiPitchfork.pm), through Pitchfork.pm's one-a-second gate. The
    order is now newest first and then by ADDRESS, compared as text on both sides (a page's cards come in no fixed order
    in Perl). Score, Best New Music flag, cover and link only: no review text. Parity test over pages shaped like
    Pitchfork's (eight breaks caught); alike on a real Lyrion against a Pitchfork stand-in and the Qobuz stand-in, 12
    questions, and again with the Latest listing refused (the feed). Also the small ones: GET ping, music-mount and
    shortcut/zones (alike on a real Lyrion): *merged (#306).*
    Part 5k (helper 1.4.39), SMART PICKS step 1 of 5 (a research map split it: the choosing and the store; seeds and
    Tune; the ListenBrainz/MusicBrainz reads; the sources; the build and its routes): SmartAlgo.pm = lib/smartpickalgo.js
    (candidates folded with every seed kept, ranked by distance with Tune's Adventure, dealt by first seed, exclusions,
    the stretch field, the reasons; JavaScript's Maps' arrival order kept by an order list) and SmartStore.pm =
    lib/smartpicks.js over the store's smart-picks document, each change a pure function of the document and the time.
    Not wired to a route yet. New lib/plugin-parity-smart.test.js (out of plugin-parity-apps, which neared its cap): the
    algorithm at every Adventure, and the server's real file store and the plugin's run through one list of 33
    operations with the clock pinned; twelve breaks caught: *merged (#307).*
    Part 5l (helper 1.4.40), SMART PICKS step 2 of 5, seeds and Tune: SmartTune.pm = lib/smarttune.js (what a saved Tune
    may hold and the same words when it may not, an artist moved, what the seeds take of it, how it reads), SmartSeeds.pm
    = lib/smartseeds.js (every artist scored, the slots by genre, the seeds round-robin across decades, Why's record) and
    SmartListen.pm = lib/smartlisten.js (the play log read as album plays and lone tracks, the seeds under a Tune, the
    Tune sheet's genres and decades). Every JavaScript Map is a hash with its key order beside it, because the order
    floating-point sums are added in is part of the answer. Server change: Tune checks and describes genres and decades in
    NAME order (the first wrong key named, and Why's lines, no longer hang on how the object was written). THREE PERL
    TRAPS met, now in CLAUDE.md: a sort block's answer is read as an INTEGER (a float difference of -0.3 is "equal": use
    <=>); a number used as text ('' . $n) prints quoted afterwards (convert a copy); grep over an array SLICE creates the
    missing elements. Parity over a 23-album library and its plays at three half-lives, ten Tunes at three caps, Why and
    the Tune sheet; 24 Tune cases with their error words, eight artist moves; 19 breaks caught (three after the table
    was strengthened: a Tune parse refuses, a decade deal that matters, a three-track sitting): *merged (#308).*
    Part 5m (helper 1.4.41), SMART PICKS step 3 of 5, the web's answers and the cache: SmartFetch.pm reads ListenBrainz's
    similar artists and sitewide chart and picks the MusicBrainz artist that IS a name (the server's reading pulled out
    as pure functions: lib/discovery.js similarRowsOf, topRowsOf and artistHit, which lib/albuminfo.js now uses; both modules gained
    @ts-check and left the baseline); SmartCache.pm = lib/smartcache.js's rules (lifetimes by namespace, a cached miss,
    the 400 similar-artist entries — the same-millisecond ties now dropped by KEY on both sides, not by object order —,
    pruning). The fetching itself goes with the build (step 5), where it is driven end to end against stand-ins. Parity:
    the readers over shaped answers, the server's real file cache and the plugin's through 26 operations past the cap;
    eleven breaks caught (two after strengthening: a hex score, a lifetime boundary): *merged (#309).*
    Part 5n (helper 1.4.42), SMART PICKS step 4 of 5, the sources and the cards' actions: SmartSources.pm =
    lib/smartsources.js (the services a pick is looked for on; a pick found again on its own service; by id through the
    helper's own `mallard search|play|library` first; into its library — Qobuz's album menu, TIDAL's tidal_action add —;
    onto Listen Later by the library's album or the service's names) and ApiSmartPicks.pm with POST smart-picks/play, add
    and later. The rules that say which row is the pick were closures in the server's module: now pure, exported (`match`,
    rowNames, pickOf) and held to the Perl by the parity test (seven breaks caught). Alike on a real Lyrion against the
    Qobuz and Listen Later stand-ins, 17 questions — play and queue with the player's queue after, add with Qobuz's
    favourites after, Listen Later and Wish List, refusals (a break that queues as play caught once the queue started
    non-empty). The day's picks, Tune and Why routes and the build are step 5: *merged (#310).*
    Part 5o (helper 1.4.43), SMART PICKS step 5a, THE BUILD: SmartBuild.pm = index.js buildSmartPicks and its helpers —
    seeds under the Tune, their MusicBrainz ids (the one gate), ListenBrainz's similar artists (cached per seed, only when
    answered) and world chart (no chart, no build), five adjacent picks and the stretch two steps out, found on a service
    (cached a week, misses too), auto-add, Why kept; ONE gate (kick: on, not building, the day not tried unless forced,
    and NO SERVER MIRRORING THE STORE — then the server builds and the plugin writes nothing it keeps), a rebuild asked
    mid-build done after, the ten-minute clock once the hour is reached (its first look ten minutes after start, as the
    server's). The cache is a file in <prefs>/plugin/. Routes: GET smart-picks (kicks a build), POST smart-picks/rebuild,
    smart-picks/block, GET/POST settings/smart-picks. SmartSources.pm gains resolve, autoAdd, added. Alike on a real
    Lyrion, the server building first and then the plugin from the same start (its picks emptied), against stand-ins for
    ListenBrainz, MusicBrainz and Qobuz: the same two adjacent picks and the same stretch pick, their reasons and order,
    "Not for me", the settings answers (a break to Adventure caught). Not yet run end to end: the refusal while a server
    mirrors. Tune, Why, the album page and the diagnostic are 5b: *merged (#311).*
    Part 5p (helper 1.4.44), SMART PICKS step 5b: GET smart-picks/why, GET/POST smart-picks/tune, POST
    smart-picks/tune/artist (saved, then today's picks rebuilt adding nothing) and GET smart-picks/album (Qobuz's as its
    browser's row with a token, another service's as the engine's row). Alike on a real Lyrion in the same two-phase run
    as 5a (24 steps: Why, the Tune sheet, a Tune and an artist moved with the rebuilds after, their refusals, the album
    page found, in the library, missing, on TIDAL, refused). Its deliberate-break check was not run (the sandbox refused
    the edit); the same comparison caught 5a's break. Not ported: the diagnostic (GET smart-picks/debug).
    OPEN, FOR THE OWNER: after a Tune change today's picks are rebuilt without every artist already shown today (the seen
    set holds the day's own picks), so a Tune change brings only new artists, never re-ranks today's — on a small library
    it can leave none. Server and plugin alike; unchanged until the owner decides: *merged (#312).*
    Part 5q (helper 1.4.45): THE PLAY LOG kept by the plugin (Plays.pm): every 2.5 s each player's status is read and a
    track counts ONCE per listen at 30 s and half its length or 4 minutes, added to the store's "plays" (13 months, 5000
    rows) — only while no server mirrors the store (the server records them then). The server's rule moved out of
    index.js into lib/scrobble.js and its log trimming into lib/plays.js appendPlay, held to the Perl by the parity test
    (seven breaks caught, one after its age case was put on the limit). FOUND AND FIXED (server): a null row in the play
    log made every later play fail to record; it is now dropped. On a real Lyrion with no server: a 45 s test track
    (added to the sandbox's test library) played by a stand-in player that reports its time made exactly one row, with
    its album, track, artist and length; none while a server mirrored the store: *merged (#313).*
    Part 5r (helper 1.4.46): BACKUP AND RESTORE in the plugin (Backup.pm = lib/backup.js, ApiBackups.pm with the
    server's routes). Where they live without a container: <prefs>/plugin/mallard-backups/, Lyrion's own preferences
    folder, beside the store and the covers (prefs, never the cache). In the SERVER'S OWN FORMAT, so a backup moves
    either way: the store's documents by the server's file names, the covers' index as cache/albumart.json, the covers as
    folders.artwork. Ten kept, three "before"; the schedule as the server's (the last scheduled day in the plugin's own
    "backup-state" document, never the mirrored settings). A restore writes a "before" backup, then the documents — the
    settings WITHOUT the server's secrets (address, password, keys never go into the store) — then the covers, and needs
    no restart (the index rebuilds from the new revisions); refused while a server mirrors the store. Parity: the schedule,
    when one is due, the order listed, which pruning drops (the server's own module on one folder, the plugin's rule on a
    copy: the same files left); eight breaks caught. On a real Lyrion: a server's backup uploaded to the plugin and restored
    with no server (settings without its secrets, favourites, plays, the label override, the cover served), refusals, the
    plugin's own backup taken back by a server, restore refused while mirrored (22 checks): *merged (#314).*
    Part 5s (helper 1.4.47): THE WALL DISPLAY's data in the plugin (ApiDisplay.pm): GET/POST settings/display (off by
    default, 5-60 s a slide) and GET display/content (artist photos, the review and biographies from Music & Artist
    Information, a muted clip, more by the artist and on the label; kept six hours). The clip's rules moved out of
    index.js into lib/displayvideo.js (Dailymotion's public API, then iTunes previews; MDR_DM_BASE / MDR_ITUNES_BASE for a
    test), held to the plugin's DisplayVideo.pm by the parity test (seven breaks caught, two after strengthening: a length
    where 2.5 times the track decides, a video missing a word of the track). Alike on a real Lyrion with a Dailymotion
    stand-in (7 questions: settings off and on, refused while off, nothing playing, three albums). The wall's PAGE is
    still the server's: serving the web app, the wall and the Shelf from the plugin is Step 6: *merged (#315).*
    Part 5t (helper 1.4.48): THE DIAGNOSTIC LOG in the plugin (ApiDiagnostics.pm, Scrub.pm = lib/scrub.js): GET/POST
    diagnostics (the switch, off by default), POST diagnostics/app and /page (Mallard's lines and the web page's errors,
    only while on, 512 KB and 600 lines a minute), GET diagnostics/log (a file: a header, the plugin's own log, Lyrion's
    server.log and scanner.log read from its log folder, every line without keys, logins, emails, internet and Tailscale
    addresses or the user's folder). While on the plugin keeps its own log (<prefs>/plugin/mallard-diagnostics.log, 8 MB
    and one older): the apps' lines, each API request with its time, a snapshot every five minutes. Lyrion's own log
    levels are never changed (they are the owner's, and Lyrion saves them). Parity over 24 lines; seven breaks caught, two
    after strengthening (an already-hidden value, a word letter outside ASCII). On a real Lyrion: 25 checks: *merged (#316).*
    Part 5u (helper 1.4.49): LYRION ITSELF, as the server spoke of it (ApiLyrion.pm): lms/connection (this Lyrion, its
    serverstatus; POST refused: there is no address to set), lms/discover (this Lyrion), lms/outages (none: nothing between
    them to go down), lms/settings-info (Material's page when it is on), lms/pref/<name> (POST only the prefs the apps'
    Settings offer), settings/label-folder-depth (the store's settings). The Discogs token and the FanArt key are never
    kept in Lyrion (keys stay out of the plugin, and nothing in Mallard uses them: no label logos): the plugin says "not
    set" and refuses one. On a real Lyrion, the server's answers and the plugin's alike (31 checks: connection, settings
    page, outages, eight prefs read, writes each way, refusals, the depth through the mirror and refused while
    mirrored), then the depth set by the plugin alone: *merged (#317).*
    Part 5v (helper 1.4.50): WHY THE STRETCH PICK DID OR DID NOT HAPPEN, in the plugin (SmartDebug.pm =
    lib/smartpicks-debug.js): GET smart-picks/debug walks the build's own pipeline (seeds, hop 1, hop 2, each exclusion
    named; ?resolve=1 also the services' lookups for the first five), writes nothing and holds today's own picks out of
    "shown recently". On a real Lyrion with the MusicBrainz/ListenBrainz/Qobuz stand-ins, the server's answer and the
    plugin's alike before a build and after one and a block (four questions; breaking the hold-out was caught):
    *merged (#318).*
    Part 5w (helper 1.4.51): LYRION'S PLUGINS from inside it (LmsPlugins.pm, ApiLmsPlugins.pm): lms/plugins (list,
    install, update, remove, enable, disable), accept-risk, repos, lms/restart and lms/helper, done with Lyrion's own
    functions (ExtensionsManager, PluginDownloader, PluginManager, the page's prepareDetails and icon filter) instead of
    its page, which the plugin can't post to (a form key it can't read, Lyrion's password). Each row is drawn as the page
    draws it and read as the server reads it (decode: parity, five breaks caught, one after adding a case). THE PAGE'S
    SIDE EFFECTS ARE NOT COPIED: drawn, Lyrion's page installs every update while auto-update is on and schedules the
    REMOVAL of every installed plugin missing from its install list — found when the server's read of it scheduled
    Mallard and the sandbox's stand-ins for removal (undone before Lyrion restarted). The plugin acts only on the plugin a
    request names, and never removes itself. lms/helper names the website's repository (the plugin has no zip of its own
    to serve). On a real Lyrion with a stand-in repository and test plugin (sandbox-only): 39 checks, the server's lists
    and the plugin's alike through install, restart, update, restart, remove, restart, a built-in switched off, every
    refusal, the warning not accepted and accepted: *merged (#319).*
    Part 5x (helper 1.4.52): the last of Step 5's routes. MALLARD'S OWN UPDATE (ApiUpdate.pm): update/status|check|apply
    in the updater's shape, the update being LYRION'S — the version a repository in its list offers for MallardHelper,
    downloaded by Lyrion and applied when it restarts (no image pulled, nothing fetched by the plugin); check reads the
    repositories again. THE QOBUZ PLUGIN'S RAW MENUS (QobuzDebug.pm = /api/qobuz/debug), only while diagnostics are on.
    FOUND ON THE WAY: a hash slice handed to a function, a for, a map or even sprintf CREATES the missing keys in Perl —
    QobuzMenu's readers were adding empty line1/name/title to the rows they read; now map { $h->{$_} }. Copying the
    server's saved covers into Lyrion needs no route of its own: a server backup restored in the plugin carries them
    (Part 5r). On a real Lyrion: the update's offer from a stand-in repository (Mallard 9.9.9, never applied: the
    sandbox's Mallard is a link into the repository) and its refusals (21 checks); the Qobuz dump alike the server's,
    raw and read, for two searches, 404 while off (25 questions): *merged (#320).*
    STEP 6, part a (helper 1.4.53): THE WEB APP, THE WALL AND THE SHELF SERVED BY LYRION (WebApp.pm). The plugin carries
    public/ as web/ (a link in the repository, the files in the zip: 251 KB → 989 KB) and serves it on Lyrion's port at the
    page's OWN root paths — /api/… (the same API as /mallard/api/…), /style.css, /icons/…, /fonts/…, /display, /shelf —
    none of which Lyrion has, claimed only for names web/ holds; so the page is ONE copy for the server and the plugin, and
    Mallard can point at Lyrion as at the server. Only home moves: Lyrion's "/" is its own UI, so the app is /mallard/,
    and each page the plugin serves carries <meta name="mallard-home"> for its links home (shelf-ways, shelf-off, diag;
    the server serves none: "/"). /api/status gains the server's fields (paired, core_id, core_name, zone_count,
    channel) — the page waits for `paired`; the update status says via:"lyrion", so the old Docker-migration banner
    stays away. Each file: its type, an ETag (304), no-cache, gzip. On a real Lyrion (35 checks + a browser): the app
    draws Home and opens an album, the Shelf and the wall load, no request fails, no page error; Lyrion's own home,
    JSON-RPC and settings untouched. Next (part b): Lyrion's settings pages framed with the server's look fixes (its
    proxy injected them): *merged (#321).*
    STEP 6, part b (helper 1.4.54): LYRION'S SETTINGS PAGES FIT THE APP'S FRAMES ON THE PLUGIN'S ORIGIN TOO. The server's
    proxy injected the fixes into each page it passed on; served by the plugin, a frame shows Lyrion's own page on the
    app's origin, so the app adds them itself on every frame load (public/lms-embed-fix.js: the viewport, the fix-up
    CSS, and lms-embed.css except on Material's pages), every page clicked to inside the frame too; a page the proxy
    already fixed is left alone. The fix-up CSS is ONE file now (public/lms-embed-fix.css), which the server's proxy
    inlines and the app links. In Chromium against a real Lyrion: on the plugin's origin a settings page and a page
    navigated to inside the frame are fixed once, dark, never wider than the frame; a page not Lyrion's is untouched; on
    the server's origin its proxied page still fixed once (breaking the script was caught). Seen on the way (the server's
    proxy, not changed): after /settings/server/basic.html the frame leaves the server's origin: *merged (#322).*
    Step 6 checked whole: every screen driven in a browser against the server and against the plugin (each side-menu
    row, each Settings pane, an album and Play Now, search, the Shelf, the wall): no API request failed and no page
    error on either side, the same menu on both.
    STEP 7, part a: MALLARD FINDS MALLARD IN LYRION. Mallard already took the plugin's /api/status (its check is that
    `paired` is there) and calls only paths the plugin answers, but for the phone player and Tailscale (Steps 78-79) and
    label logos (out). The Wi-Fi search asked only the typed port: it asks Lyrion's 9000 as well as the server's 3390
    when either is typed (the typed one first), and says which each answer is ("Mallard in Lyrion" — /api/status app
    "mallard" — or "Mallard server"); Settings' foot says "Mallard in Lyrion v…" when the update comes through Lyrion.
    Core tests (LyrionConnectTest; all three seen failing on a break). Next: Lyrion's password (Mallard has no sign-in),
    and Lyrion's settings pages fitted in Mallard's own viewer: *merged (#323).*
    STEP 7, part b: LYRION'S PASSWORD. With a password (Lyrion → Settings → Security) Lyrion answers every page 401
    (Basic, realm "Lyrion Music Server"), the plugin's included — seen on the sandbox's Lyrion: 401 without, 401 with a
    wrong one, 200 with the right one. Mallard had no sign-in. Core ServerLogin: the Authorization header, sent by
    HttpTransport to MALLARD'S OWN ADDRESS ONLY (never a service's cover on the web); ServerException.needsLogin (401).
    The app keeps the username and password (Store, the app's own prefs), sets them at start, and sends them on the
    other ways out too (the Away check, the phone's event stream, the player's audio); the settings viewer answers
    Lyrion's own sign-in prompt once. The connect screen shows Lyrion's username/password boxes when Lyrion answers 401
    (or a login is kept) and says so plainly. Core tests (ServerLoginTest, against a stand-in that asks: refused without,
    refused wrong, taken right; the other-host guard; both seen failing on a break): *merged (#323, with part a).*
    STEP 7, part c: LYRION'S SETTINGS PAGES FIT MALLARD'S VIEWER. The web app's frames are fitted by lms-embed-fix.js;
    Mallard's viewer (LmsPage) now runs the same steps as each page finishes (core LmsEmbed.FIX_JS: the viewport, the
    fix-up CSS, the app's look except on Material's; a page the server's proxy fixed is left alone). LmsEmbedTest holds
    its rules to public/lms-embed-fix.js (seen failing on a break), and Mallard's exact script, run in Chromium on the
    sandbox Lyrion's own settings page, fixes it once, dark, never wider than the screen, and leaves a non-Lyrion page
    alone: *in a pull request.*
    STEP 78 — THIS PHONE AWAY FROM HOME, FROM THE PLUGIN (owner, 1 Dec, "this is priority"): "the plugin pulls the files
    from Qobuz or TIDAL or my local files and transcodes accordingly to the settings in the Mallard app. If I have set
    five tracks caching, the plugin always stays five tracks ahead of the track currently playing and sends the cache to
    the app on the phone. This must happen. Caching tracks would also be the same if sent bit-perfectly." So: the plugin
    keeps the phone's cache-ahead count (Mallard's setting) of tracks READY past the playing one — each in the form the
    phone asked for (Opus as set, or the file itself, bit-perfect) — from Lyrion's own play order, for library files and
    Qobuz/TIDAL alike, and the phone fetches each into its cache before it is needed. Owner, 1 Dec: "the plugin will have
    to bring Opus support as LMS does not" — the plugin carries its own Opus encoder for each platform Lyrion runs on.
    Asked whether to rely on an encoder already installed instead, owner: "I want it in the plugin, that's the whole
    idea." So: opusenc built by .github/workflows/opusenc.yml (never by hand) from Xiph's release tarballs, pinned in
    tools/opusenc/SHA256SUMS, for every Lyrion platform; the copies the plugin carries are taken from that run's artifact.
    Lyrion's own decoder + sox (rate -v 48000, float) + opusenc 256k measured the same as the server's ffmpeg Opus
    (21.6 dB against a clean 48 kHz copy, sample-exact length) on a 30 s 24/96 test signal.
    Part a, the encoder: opusenc.yml builds opusenc (with libogg, opus, opusfile, libopusenc) for Linux x86_64/aarch64/
    armhf/arm/i386 (static, musl), Windows x64 and macOS (both CPUs), and smoke-tests each.
    Part b, staying ahead (helper 1.4.55; `PhoneFiles.pm`, `ApiPhone.pm`, `Opus.pm`): /mallard/api/phone/ahead keeps the
    asked count of tracks past the playing one ready — Opus (Lyrion's own decoders and sox, then opusenc) or the file
    itself — re-kept on every playlist move (next, skip, add, reorder), and /mallard/api/phone/file serves one (Range).
    Mallard asks for Opus when Opus is set. Real Lyrion e2e: flac/alac/aac/mp3/wav/aiff/ogg made Opus 48 kHz, two
    channels, the right length; the count kept after a skip and after an add.
    Part c, the phone as Lyrion's player from the plugin (the server's relay, ported): Slimproto.pm first (lib/slimproto.js's
    frames, held to it by lib/plugin-parity-relay.test.js; it found the server's MAC check let "zz" through as 00).
    Then the player itself (helper 1.4.56; `Relay.pm`, `Phones.pm`, routes in ApiPhone.pm): the server's relay, run in Lyrion's
    own loop — hello, bye (paused first, item 60), the event channel (SSE), reports, tracks (the file, or Opus), the zone list
    at home (the asking phone's own player last, by its name), the recovery when Lyrion sends no audio. Which track each
    stream is now comes from Lyrion's own streaming song (the server's guess from `status` named nothing after a skip).
    Real Lyrion e2e, 36 checks: Lyrion knows it (SqueezePlay, fixed at 100%, never resumed on a hello), the file byte for
    byte and by Range, Opus 48 kHz, Lyrion's time following the phone, pause/unpause, skip, seek, the zones, bye.
    The encoder in the plugin (helper 1.4.57): the seven opusenc binaries of opusenc.yml's run on dev (fa149a2), each held to
    that run's manifest by lib/opusenc.test.js, packed executable. Real Lyrion e2e with no other opusenc on the machine: the
    plugin's own made every track's Opus (13/13).
    STEP 79 — AWAY FROM HOME FROM THE PLUGIN. The Tailscale engine is about 9 MB per platform zipped (about 70 MB for all);
    asked whether the plugin should carry all of them or fetch its own when Away from home is switched on, owner (1 Dec):
    "Download on switch-on". So: .github/workflows/musicdnet-lyrion.yml builds the engine for every platform and keeps
    each build on the rolling PRE-release `musicdnet-engine` under its commit (musicdnet-<sha7>-<arch>.gz, never replaced),
    and the plugin pins one build and each file's sha256. Part a, the engine: `-control-file` (Lyrion can't read its
    output), `-lease` (nor hold its stdin: it goes when the plugin stops calling), and a GATE in its own /serve (gate.go:
    only the owner's own nodes, only the app's paths, a per-start mark the plugin checks) — behind it is all of Lyrion.
    Part b, the plugin (helper 1.4.58): switched on, it downloads its platform's engine (pinned in engine.txt, both checksums),
    runs it with -control-file/-lease, joins, and serves port 3390 through the gate to a listener of its own that checks
    the mark, the caller and the path again. /api/status names the address; a phone's hello over it is away and the zones
    are that phone's alone. Real-tailnet e2e against Lyrion (a private tailnet: Tailscale's own test control server): the
    app answers, Lyrion's pages, settings, JSON-RPC and file downloads are refused; with both walls down they all leaked.
    STEP 80 — THE MOVE, AND THE RELEASE (owner, 1 Dec): "when a user updates it has to be seamless". For the release,
    the owner writes the user's instructions: first add the plugin's repo.xml to Lyrion; then, in Mallard or the web page,
    the server's update button does NOT update the server — it MOVES their Tailscale and existing data into the plugin,
    then the server goes; and Mallard's update changes it over to Lyrion's port by itself. Asked how the container should
    go (it has no Docker access, so it can't delete itself), owner: "Retire, then show removal steps" — it stops all its
    work and answers only "moved to Lyrion" (Lyrion's address), and the apps show the one command or click that removes it.
    The plan: (1) the update button checks Lyrion runs the plugin (else the repo.xml instructions); (2) data and artwork
    go as ONE backup, made by the server, restored into the plugin (Backup.pm reads the server's format; secrets stay
    behind); (3) the server stops its engine and hands its node over (the same tailnet machine and address: Mallard's
    away path keeps working); (4) the server retires; (5) Mallard, told "moved", swaps its saved address for Lyrion's.
    Part a, the node hand-over (helper 1.4.59): POST /mallard/api/tailscale/identity takes the server's state files in,
    only into a plugin with no node of its own and only once the server has stopped. Real-tailnet e2e: Lyrion came up as
    the server's machine — its address and name, no new sign-in — and a phone at the server's address reached Lyrion;
    a second hand-over and a name walking out of the folder were refused. (Writing no files: a different machine, caught.)
    Part b, the server's half: GET/POST /api/move (lib/move-routes.js, mounted beside its Tailscale routes): a RELEASE build
    moves by itself once Lyrion runs the plugin (the update is the move), a :dev build only when asked (the owner's test
    server never moves under him). The move runs in launcher.js with the app STOPPED (lib/move.js): the plugin's version,
    the store's mirror window waited out, one backup made and restored by the plugin, the Tailscale node handed over,
    data/moved.json; then lib/retired.js for good — /api/status { retired, moved_to }, /api/moved (the removal command:
    `docker rm -f <container id>`), every other API 410, a page sending people on to Lyrion's /mallard/. Real-Lyrion e2e:
    asked, moved — the backup in Lyrion, the server's cover in the plugin's store — retired, still retired after a restart,
    polling nothing. It found a retired launcher deaf to a stop (the app's old SIGTERM handler): now it ends at once.
    Part c, the apps follow: Mallard (MoveFollow.kt), told "retired" by its look at the server, goes to the address the
    server named when a phone can use it and Mallard answers there (core Moved.target: never localhost, Docker's own names or
    a bare service name), else finds Mallard in Lyrion on the Wi-Fi; swaps its saved address, drops its kept pages, starts
    the screen again (Lyrion with a password: the connect screen, once); Home shows the old server's removal command once
    (Copy, Done). Settings → System → Move to Lyrion, in both apps: Add to Lyrion (the repository) until the plugin is there,
    then Move now (a test build) or "moves by itself shortly" (a release). The web page (moved.js) goes to Lyrion's /mallard/
    on a retired status or a retired 410 — never on a plugin menu's own 410. Tests: core MovedTest; web e2e (5): followed
    on load and on a 410 mid-use, not on an expired menu, the row's words and its repository.
    THE OWNER'S FIRST LOOK (1 Dec, `docker run --network host`, a named volume): `docker rm -f <hostname>` named the NAS —
    under host networking a container has the host's name. The removal now reads the container's id from Docker's own
    mounts (/etc/hostname comes from /var/lib/docker/containers/<id>/), and names the data volume (`docker volume rm`, once
    happy). The repository: "Add to Lyrion" took this server's own, which dies with the container — a release build adds
    the website's now (a :dev build its own, newer than the website's), and the retired server keeps serving /lms-helper/.
    PAUSE, THEN PLAY, AWAY (owner's log, 1 Dec): play didn't restart; "the progress time rocks back and forth". Lyrion
    resumes a paused track whose NEXT is already streamed by restarting it at the paused place (StreamingController
    _JumpOrResume: streaming IDLE once the next is streamed), and a Qobuz FLAC with no header processor comes from a byte
    offset — no "fLaC", maybe mid-frame. sox (the Opus) and the phone refuse it: every /phone/track 503. The relay now
    rebuilds the header from the first frame that another like it follows (both CRC-8 checked) and drops what came
    before (slimproto.js flacFixer / Slimproto.pm, held by lib/plugin-parity-relay.test.js; both relays). Helper 1.4.62.
    THE WEB PAGE OVER A VPN (owner, 1 Dec: /mallard/ blank, the Shelf "Can't reach Mallard", players fine): the plugin
    answered with HTTP::Daemon's send_response — ONE write on Lyrion's non-blocking socket; a full send buffer stopped it
    part-way (shown: 48 KB of 425 KB, EAGAIN) and the socket was closed on the rest. The LAN and the phone's tailnet
    (loopback into the plugin) drain fast enough never to show it; the sandbox showed it with a small tcp_wmem (old: 14 KB
    of app.js; new: all of it). Api.pm reply = Lyrion's addHTTPResponse (queued, sent as the socket takes it), used by
    WebApp.pm too; lib/lmshelper.test.js refuses send_response anywhere but Listener.pm's refusal. Helper 1.4.63.
    AUDIO DEVICES → THE PHONE: HTTP 403 AWAY (owner, 1 Dec): the engine's gate (musicdnet gate.go plainPath) refused any
    path whose raw form differed from the decoded one — and every app sends a player id's colons encoded (%3A), so every
    /api/lms/player/<id>/… was refused over the tailnet. It now refuses only %2F, %5C, %2E and %00, as Listener.pm (the
    plugin's own wall) does, and judges the decoded path as before; gate_test.go holds both (seen failing on the old).
    The plugin pins the new engine build (engine.txt: build 33c08fa, helper 1.4.64); the real-tailnet e2e (tsharness REAL=1)
    fetches it from the pre-release, checks it, and asks a player's settings by its encoded id through it.
    THE PLUGIN PLAYS IT ALL (owner, 1 Dec: "it gets access to the Qobuz, TIDAL and or local music and plays it through
    the plugin … LMS doesn't technically play it … sends the stream transcoded if set to transcode or bit perfect … direct
    to the phone and caches ahead"). The phone played a track by id only when it held it whole, else Lyrion's bytes, and a
    part-way start never had an id. Now: PhoneFiles::identify names every track Lyrion streams, with where it starts
    (seekdata timeOffset → start_ms) and whether the plugin holds it whole in the phone's form (ready), and makes the
    PLAYING one too; /phone/file sends a track not yet made AS IT IS MADE (PhoneFiles::stream: the Opus as opusenc writes
    it, a Qobuz/TIDAL original as it downloads; read piecewise, Lyrion's output queue never past 512 KB; no length, so a
    Range waits for the whole file); Mallard plays by id whenever there is one (core RelayCommand.byId), a part-way start
    only into a whole file (held or ready), from start_ms, its reports counted from there; Lyrion's bytes only without an
    id (radio), and still the fallback if a by-id track won't play. The relay still reads Lyrion's stream (STMd/DSCO,
    gapless, the stall recovery). The Docker server's adds carry no `ready`, so Mallard keeps its old rule with it.
    Tests: core PhonePlayerTest; the real-Lyrion e2e (phone-relay.js: a resume-by-restart and a seek name track 50 with
    start_ms; phone-ahead-run.sh: a track not made is 200 at once with no length, the same bytes as the file it made,
    then 206 for a Range; a missing one 502) — each seen failing on the old plugin.
    THE UPDATE BUTTON (owner, 1 Dec: "if it can be used to update the plugin then we repurpose it"): the plugin already
    answered /api/update/* with Lyrion's own update of it (ApiUpdate.pm: check, download, Lyrion restarts) — only the words
    said "server". Core UpdateWords (title, note, applying, Home's offer) and public/update-words.js say "Mallard in Lyrion"
    when /api/update/status says via "lyrion"; the server's own words unchanged (UpdateWordsTest, lib/updatewords.test.js;
    in a browser against the sandbox's Lyrion the row reads "Mallard in Lyrion"). Helper 1.4.66 (web/ is public/).
    SLUGGISH ON PORT 9000 (owner, 1 Dec: "very sluggish in performance and rendering of screens"; Mallard is already a
    native Compose app — the time was the plugin's). Lyrion is ONE thread: the plugin did per request what the server kept
    (its log: smart-picks 7–10 s, update/status up to 4 s, shelf 1 s, genres 330 ms, favourites/history 200–300 ms). Now:
    Store::view (documents decoded once, dropped on every write); update/status kept 30 min (Check reads now); the Library's
    views kept by query/plays/labels/hour for the index (Api.pm _kept); random/genre sorted by a key per album (Fold
    localeKey); per-index tables (Search::tableOf) for favourites, history, More by, extras, Smart Picks, the MPP's extid
    finds; the label facet off the record's own key; genres kept till the index changes; Smart Picks' cards at once (the
    "in your library" asked behind; SmartSources::GEN); covers in fixed sizes (ApiImages::bucket); a scan rebuilds at once in
    the background, and a library change from outside is answered from the old index while building. Synthetic 3,000
    albums: genre sort 655→51 ms a page, random 333→23, More by 32→3, history 12→3. The plugin's answers to the real-
    Lyrion comparison are byte-identical before and after; the parity suites pass. Helper 1.4.67.
    THE AUDIT (1 Dec, owner: "check the code to ensure it's doing what I want and need"; an agent's read of every rule and
    route): (1) label merges, Home picks and the labels found were mirrored but in NO backup — so not in the move's (a
    release server moves 15 s after start, the mirror's first tick may be later): now in backup.js STATE and Backup.pm,
    and lib/backup.test.js holds every pluginstore DOCS file to STATE and Backup.pm's lists to the server's; (2) no
    shutdownPlugin: on Lyrion's restart the engine ran on until its 30 s lease — now stopped at once, the phones let go
    (seen in Lyrion's log on SIGTERM); (3) Set logo offered against the plugin (no logos there): hidden in both apps when
    /api/status says Mallard in Lyrion (public/in-lyrion.js, LabelScreen). Lyrion's stream of each track: below
    (1.4.69). Left to test with the owner: TIDAL at its top quality and a move with
    hundreds of MB of covers need a real account / library to test. Helper 1.4.68.
    LYRION DOESN'T PLAY IT (owner, 1 Dec): even with every track played by id, the relay still read Lyrion's whole stream
    of it (a Qobuz/TIDAL track fetched twice). Relay::_fromPlugin: once the phone is told to play a track by its id (from
    the start, or part-way into a whole file), the relay lets Lyrion's stream go as soon as Lyrion answers and tells Lyrion
    it was delivered as a player that read it all would (STMl for a held start; DSCO/STMd held until the phone started a
    starting track — the trap —, at once for a queued one). The queue, time and transport stay Lyrion's. Lyrion's stream
    still plays what has no id (radio) and a part-way start into a track not yet whole. Real-Lyrion e2e 38/38 (/phone/track
    503 for a by-id track; the plugin's /phone/file the file byte for byte; Lyrion moves on and follows the phone). 1.4.69.
71. **The plugin as Lyrion shows it** (owner, 1 Dec, with a screenshot of Lyrion's plugin page showing "MallardHelper
    (v1.4.0)", "MusicD LMS Remote" and the long description): call it just "Mallard", by "MusicD Projects", "A modern UI
    experience", its link the website. Found: install.xml's <name> was "MallardHelper", and Lyrion shows a name with
    lower-case letters as written (Strings.pm getString) — it is now the token PLUGIN_MALLARDHELPER ("Mallard"). The
    repository listing says the same. Lyrion still knows it as the same plugin (its key is the module's name), so 1.4.1
    updates in place. FOLLOW-UP (owner's screenshots, 1.4.1 installed: "Mallard helper" and the old description still):
    Lyrion rebuilds its strings cache only when a strings file's DATE changes (Strings.pm: newest mtime, mtime sum), its
    unzip gives each file the zip's date, and every pack was dated 1980-01-01 so the zip's sha1 would hold — so the new
    words were never read. Each version's files are now dated FROM THE VERSION (still the same bytes for the same
    version); 1.4.2 carries it. Reproduced on a real Lyrion 9.2 (old words with 1980 dates: stale; 1.4.2: "Mallard",
    "A modern UI experience"): *on dev (testing).*
72. **Pitchfork review text in a review page's TITLE** (found 1 Dec by the plugin port's stand-in e2e, item 70): opening a
    Pitchfork Reviews review, Lyrion titles the new page with the WHOLE label of the row that opened it — "Artist -
    Album" over "Score 9.0/10 · date · genre - <the review's capsule>" — and the engine passed that title on whole: the
    rows were withheld, the title wasn't. Review text must never reach a client (UK-law rule). For a REVIEW_TEXT_TAGS
    plugin the engine now keeps a page title's first line only and never passes on its text window (`window.textarea`),
    on the server (lib/apps.js) and in the plugin (Apps.pm, helper 1.4.25). lib/pitchforkreviews.test.js's detail page now
    carries the title and text window Lyrion really sends (it failed on the old code), the parity table holds both sides
    alike, and a stand-in Pitchfork Reviews on a real Lyrion, walked through the server and the plugin three levels deep,
    finds no review text anywhere: *on dev (testing).*

The owner's list of 2 Dec (their numbers in brackets; 12 and 13 were done, 14 — the log rotation, a live file and ten
archives of 8 MB — was already in place on both the server and the plugin):

73. **[1] ListenBrainz Fresh Releases → Created for you → For You generates nothing; its Genre list is empty.** *Dropped by the owner (2 Dec): the plugin's own settings and the ListenBrainz account's data, not Mallard's.*
74. **[2] The Shelf's Genres look short under Rock, Metal…** Mallard kept ONE genre per album (its first track's first);
    fixed with 78: *on dev (testing).*
75. **[3] ListenBrainz Fresh Releases → Created for you → playlists**: a playlist's cover is a grid of its first four
    albums' covers, small in the list and large on its page (the album view). Done: the plugin draws each playlist with a
    branded picture that carries its name, so the MPP names it by that picture (Weekly Jams, Weekly Exploration, Daily
    Jams; its week and match count under it) and, after the list is read, reads each playlist's own page (24 rows, as a tap
    would; all at once, 2.5 s at most, kept 6 hours) for its first four albums' covers — the engine's new `more` step, in
    the server (lib/apps.js, lib/listenbrainzfresh.js coversMore) and the plugin (ApiApps.pm, MppReviews.pm lbfMore). Both
    apps draw the 2 × 2 in the list and as the page's sleeve; a playlist still being built keeps its picture; its page has
    no About (its second line isn't an artist): *on dev (testing).*
76. **[4] An artist's albums in a chosen order** (selectable, or by date). Newest first (the default), Oldest first or A–Z
    (`/api/artist-albums?sort=`; web artist-sort.js, Mallard ArtistSort + the Discography tab's list), kept on the
    device: *on dev (testing).*
77. **[5] The year under album tiles**, as an option — and further optional fields on album grids. Settings → Appearance → Under album tiles, in both apps:
    Artist (as before), Artist · Year, or Artist · Year · Quality — each only what is known, kept on the device and
    repainting the tiles on screen at once. Tiles carry their year (albumOut and search, server and plugin). Web
    `tile-line.js`, Mallard core `TileLine` (one table: lib/tileline.test.js, TileLineTest): *on dev (testing).*
78. **[6] Every genre of an album** (owner's question: one genre or several? Lyrion keeps several per track, split on
    ";" — Roon's Style, as Picard writes it; Mallard used one): the Shelf and the Library's Focus see them all, and the
    album page shows the main genre beside the total time. Each album now carries every genre of its tracks
    (`genres`, lib/albumgenres.js = AlbumGenres.pm; the plugin reads genre_track for all its tracks), its main genre
    first: *on dev (testing).*
79. **[7] Multi-disc albums show split** (a user's screenshots): Mallard shows an album as Lyrion groups it — Mandarin's
    handling of multi-disc albums to be compared. Lyrion shows them apart too: the ALBUM tag carries the disc. Owner, 2
    Dec: "auto merge with option to manually unmerge". A disc set (one artist, titles differing only by "(Disc N)",
    "[CD N]", " - Disc N", "(Disc N) (catalogue)", or "(N)" with its 1 and 2; each disc once) is now joined as a merge
    by itself (lib/discsets.js = DiscSets.pm), listed under Merged albums; Unmerge writes it to the merges document's
    `refused`: *on dev (testing).*
80. **[8] Versions: better disambiguation, and TIDAL's copies missing** (screenshots). A film's music now reads as an
    edition (Qobuz's "Rush (Music from the Motion Picture Soundtrack)" groups with the library's "Rush"): *on dev
    (testing).* Then (owner's answers and box-set screenshots, 2 Dec): a remix, a bracket that only repeats
    the title, an edition with no brackets ("Vol 4 Super Deluxe") and the same title from another year ("Tyr"/"TYR")
    group too, unless the title is the artist's own name or generic: *on dev (testing).* TIDAL's copies: its search answer is
    Everything, Playlists, Artists, Albums, Songs, and the one search read only the first three folders and took the
    Playlists (drawn as album pages) for albums — so TIDAL gave none. Now up to six folders are read and a playlist is never
    an album (lib/appsearch.js, AppSearch.pm; the one search's TIDAL tiles and Smart Picks' TIDAL finds too); and the
    library's own TIDAL import is told by the album's id when both say one, so TIDAL's other releases and its explicit or
    clean twin stay versions: *on dev (testing).*
81. **[9] Now playing: the artwork's size changes with the track name's length** — fixed to two lines of text.
82. **[10] Bookmarks**, Roon's logic and style (the Roon build's). The Roon build has none, so Roon's own app (owner, 2 Dec: "Library
    shortcuts"): a bookmark saves the Library's Focus + sort under a name; a bookmark button beside Focus and Sort opens
    "Bookmark this view" and the list — a tap reopens the Library as it was, Rename and Delete beside. Both apps; the
    server keeps them (lib/bookmarks.js, /api/bookmarks; the plugin's Bookmarks.pm, ApiBookmarks.pm, store "bookmarks").
83. **[11] Tags**, Roon's logic and style (owner, 2 Dec: "Yes, as described"). Mallard keeps its own tags on albums (Lyrion
    has none): an album's ⋯ → Tags… ticks them (and makes a new one); a selection's Options → Tags… adds or takes one off
    every album chosen; the side menu's Tags row (owner: under Smart Picks and Bookmarks, both always there) lists each with its count — a tap opens the
    Library on it, Rename (into another tag merges them) and Delete beside; the Library's Focus has a Tags group, so
    Dynamic Playlists and bookmarks use them. The server keeps them (lib/tags.js, /api/tags; the plugin's Tags.pm,
    ApiTags.pm, store "tags", plugin 1.5.24); Mallard's TagsSheet.kt + core Tags.kt draw the same: *on dev (testing).*
84. **[15] Channel count** in the Library's and the Shelf's Focus. Lyrion knows each track's channels (tag H, tracks.channels):
    the album's is its first track's, as its format is — swept by the server, read by the plugin — and the Library's
    Focus has a Channels group (Mono, Stereo, 5.1, 7.1…, both apps, Dynamic Playlists keep it); the Shelf's Formats
    tiles now say Multichannel (and a stereo DSD album "DSD64 2CH", Mandarin's words): *on dev (testing).*
85. **[16] Sort by release date, the exact date** (day/month/year), newest or oldest first. Lyrion keeps a year only, and
    Music & Artist Information has no release date (its album menu is the review and the cover); the date can come from
    MusicBrainz by the album's release id (Lyrion's tag M), through the one MusicBrainz gate. Done: each album's date is asked of MusicBrainz by
    its release id in the background (the server's lib/releasedates.js, the plugin's ReleaseDates.pm, one gate, one album
    at a time) — the album's FIRST release date (its release group's), else that release's own — and kept for good by
    release id; the Library sorts by Release date (both apps; an album with no date sorts by its year, with neither last)
    and the album page says the day (web facts line, Mallard's date line, the share card): Then (owner, 2 Dec): Qobuz is the SECOND source — an album MusicBrainz has no date for is
    asked of Qobuz through the helper's own search (plugin 1.5.25): its Qobuz copy by id, else the same title by the same
    artist, the earliest day: *on dev (testing).*
86. **[17] The web page on phones and tablets matches the app, screen by screen** (desktops later): e.g. the app's
    mini transport is a solid docked bar where the web page floats a pill; the app's Library Focus and Sort are pills
    at the top right where the web page has text on the left.
    Part 1 (2 Dec): the docked mini player with its kicker, the bottom row kept on the album page and Now playing,
    Now playing's spacing (`public/touch-layout.css`, `mt-kicker.js`). Part 2: Library pills + name filter, serif
    headings on walls and the artist page (`wall-head.js`), Home spacing, Search field size, side menu close. Next:
    Search as its own screen, the artist page's hero (portrait, Play/Shuffle, tabs), Rescan's Lyrion sub-line.
    Part 3: search as Mallard's screen (the count under the field, Home's greeting and strip away while results show,
    the mini player and row away while typing), Rescan library names the Lyrion (`menu-rescan.js`). Part 4: the artist
    page as ArtistScreen.kt (`artist-page.js`: round portrait, Play and Shuffle, Overview / Discography / About), and
    Shuffle itself fixed in both apps — play-multi refused kind "shuffle" (server and plugin); now Play Now with
    Lyrion's song shuffle on first.
87. **Settings → Artwork & metadata is obsolete** (owner, 2 Dec, two screenshots: the FanArt.tv key "Couldn't save: Not
    kept in Lyrion"): the Discogs and FanArt.tv keys went with the server (Mallard in Lyrion doesn't use them), so the
    page is gone from both apps; Review on the share card moved to Appearance, and Mallard's Appearance lost its
    Colours note (not relevant there): *on dev (testing).*
88. **Radio stays in the side menu after the radio plugin was removed; drop BETA** (owner, 2 Dec, screenshots): Radio
    (Mallard's row, the web page's tab) shows only while Lyrion's `radios` lists something; the BETA marks are gone
    from Apps, Radio and Settings → LMS server → Plugins in both apps: *on dev (testing).*
89. **Plugin settings pages don't look as they did with Docker** (owner, 2 Dec, Audioscrobbler's page): the server's proxy
    put the viewport and Mallard's styles INTO each page before the phone saw it; Mallard in Lyrion added them only once
    the page had loaded, so it was laid out desktop-wide first, and 1 Dec's #settingsRegion rules (to fit Fresh
    Releases' page) squeezed every form. Those rules are gone (lms-embed-fix.css is the Docker build's again); Mallard's
    WebView lays the page out at the phone's width from the start (useWideViewPort off) and adds the styles when the
    page first shows (onPageCommitVisible): *on dev (testing).*
90. **Settings pages aren't uniform** (owner, 2 Dec): gaps between buttons and switches differ, and buttons are as long as
    their words. Mallard's settings now draw every row at least 52 tall with its control centred (the extra gaps some
    pages added between rows are gone), every button one width (96) with short words ("Check", "Back up", "Rescan",
    "Sign in", "Clear", "Update" — the version stays in the line under it) and every list one width (170, its caret
    always shown; a long choice ends in "…"). A tap on a list still opens Android's own list: *on dev (testing).*
92. **An update doesn't open once downloaded** (owner, 2 Dec): since Update Now went through Android's download
    service (method b) nothing came up when it finished; the owner had to find the file in Files. The browser's download
    (before) showed its own Open in front of the app. Now, once the download checks out, Android's Downloads opens in
    front of Mallard (or when Mallard is next on screen) with the file at the top: one tap installs it. Android's
    Downloads/Files app does the install, never Mallard (no REQUEST_INSTALL_PACKAGES): *on dev (testing).*
91. **A Discs tab for a set of discs** (owner, 2 Dec, Crossroads: "like versions, multi disc albums need a disc tab to
    show each disc. Disc 1, Disc 2 etc."): Tracks keeps the whole list; a Discs tab (after Tracks, shown only when the
    tracks span two discs or more) has pills Disc 1, Disc 2… and the chosen disc's tracks as Tracks draws them, numbered
    from 1. A merged set's disc is its part's place (the server's and the plugin's albumDetail); a track whose disc isn't
    said is on the one before it. Web `album-discs.js`, Mallard core `AlbumDiscs` (one table, lib/albumdiscs.test.js and
    AlbumDiscsTest). Three columns (no tabs) still list every track: *on dev (testing).*
93. **Plugin settings pages still don't look as they did with Docker** (owner, 2 Dec, five screenshots: Audioscrobbler,
    Additional Browse Modes, ListenBrainz Fresh Releases, Listening History, Listen Later — text off the right edge, a
    dark band behind every setting, Save with the page showing past it, Lyrion's chooser at the top). Item 89 put back
    Docker's CSS, but the cause was elsewhere: the server's proxy never passed on Lyrion's own /slimserver.css,
    /skin.css and /mobile.css (404), and our look was made without them; straight from Lyrion they load, and with the
    Material skin skin.css brings mods.css (a block wider than the phone, dark bands, a scroll box, every font forced).
    Mallard's viewer now answers those three empty before the first layout (core LmsEmbed.blocked), the web app's frames
    take their links out (lms-embed-fix.js, the same rule), and a plugin's page loses Lyrion's "Server Settings" banner
    and chooser (Lyrion's own settings keep it). Seen on a real Lyrion 9.2 with Material in the sandbox: *on dev (testing).*

94. **Away, a track stopped and playback stalled ~15 s** (owner, 2 Dec, PRIORITY: "if the app is set to cache five tracks
    on mobile data, as soon as I start playing an album the plugin plays that album's first track to the phone instantly
    and caches the rest, Opus or bit-perfect as set — this must work"). Log: Lyrion 1.5.16 couldn't make track 3's Opus
    ("no Opus for qobuz-16104035", again on every ask); its send-as-made answer had already said 200 and ended with no
    audio, so the phone's cache-ahead kept that nothing as the WHOLE track ("kept 5"), played it ("no extractor"), and
    fell back to Lyrion's stream, which stalled. Fixed (plugin 1.5.20, Mallard): the answer never says 200 before there is
    audio, and is CUT SHORT if the making fails part-way (never ended as if whole); a download is kept only when whole
    (its stated length, a FLAC beginning as one); a failed making lets the download go and is fetched and made once more;
    every program's exit and errors are read (a decoder stopping half-way left half a track looking whole), and why goes
    to the diagnostic log; a streaming track's Opus is made AS IT DOWNLOADS (the first track at once, not after the whole
    24/192 file); the phone lets go of a kept copy that won't play and caches past a track that fails.
95. **Now playing said FLAC for a track the phone plays as Opus** (owner, 2 Dec, Metal Church away: "FLAC 16/44.1").
    The plugin's zone answer never passed what the phone plays (the server's quality-routes did): now "Opus 256 kbps ·
    24/48 · from FLAC 16/44.1" — what plays, and the file it is made from.
96. **The Mallard logo is missing from the README and the website** (owner, 2 Dec): put it back on both. The v1.0.90 rewrite
    dropped docs/mallard-banner.png (the README's head) and docs/mallard-mark.png (the site's hero logo, every page's
    header mark and its tab icon): both restored from history, the mark the same file as tools/brand/mallard-mark.png.
97. **A splash screen for Mallard** (owner, 2 Dec): when the app opens, an animated logo for 2.5 s — Lyrion's waveform
    scrolls in from the left while the brass duck head scrolls in from the right, and they merge into the Mallard mark —
    so the app can reconnect behind it after sleeping, being unused a while, or an app or plugin update. Settings →
    Appearance can switch it off. Splash.kt over MainActivity's frame (the app draws and connects beneath it), shown on opening and
    on coming back after 10 minutes or more away. Owner, 2 Dec, refined: Lyrion's OWN logo (the upload,
    tools/brand/lyrion-logo.png: waveform and word) scrolls in from the left, the full brass duck from the right; the word
    merges into the head, the duck's near half fades, leaving half the duck and part of the waveform — the mark. Pieces by
    `tools/make-icons.py --splash`: splash_lyrion, splash_duck (the mark's half and its mirror — the duck is a face from
    the front cut down its middle — made solid inside its outline so the word goes INTO the head), splash_wave; it ends on
    exactly the mark (rendered frame by frame: within 0.6/255).
98. **A plugin's album opened from Search showed the results through it** (owner, 2 Dec, three screenshots: Carl Orff,
    Qobuz and TIDAL sections): the album page was drawn OVER the search's grid with no ground of its own and no Back. It
    now takes the screen as in Apps (the results' place kept for Back), with the walls' Back corner.
99. **Search as you type, artists first, as Mandarin's** (owner, 2 Dec: "As soon as I type search should start showing
    options artist names at the top followed by albums below. Look at how Mandarin does this"): the library already
    answered 120 ms after a letter, but each service's section came only once its whole answer was read — its folders one
    at a time (TIDAL's Everything, Playlists, Artists, Albums, Songs) — so with nothing in the library it looked as if
    Enter were needed. Each service's folders are now read at once, and its ARTISTS (Qobuz's folder by its artists.png,
    TIDAL's by its rows: a photo, one line, no url) lead its section as Mandarin's round photos, then its albums.
    Owner, 2 Dec, away on mobile data with a log ("live, then nothing, then having to hit enter"): every search reached the
    plugin and was answered in under 0.4 s; the phone's tunnel was down for a minute at 13:49. But Mallard BLANKED its
    results when a request failed and never asked a service again, and the keyboard hid what was found until Enter put it
    away. Now a failed request keeps what is shown ("Can't reach the server — trying again"), a service is asked twice more,
    the services still searching are said under the field, and dragging the results puts the keyboard away.
100. **Listen Later and Wish List for an album not in the library** (owner, 2 Dec): a search's album, or a plugin's album
    page, offers "Add to Listen Later" / "Add to Wish List" in its ⋯ as a library album does — POST
    /api/listenlater/add-album (lib/listenlater.js albumWords = MppLater::albumWords): the library's copy when it has it,
    else the album on its service, by its id where the row has one (TIDAL), else by names.
101. **A search showed its results part way down** (owner, 2 Dec, "carl orf", "king": "search should just start at the top
    of the screen all the time"): Mallard kept the grid's place from the last search, each section landed where the grid
    was, and the count under the field made the bar taller than the 79 dp the grid left for it, so the first row sat under
    it. A new search now goes to the top and stays there as its sections land until it is dragged, and the grid starts
    under the bar's measured height.
102. **Qobuz's ⊕ on a found album: "Qobuz didn't find that album"; ⋯ More is the plugin's own album screen** (owner, 2 Dec,
    Carl Orff, Carmina Burana (Hi-Res)): a Qobuz search row has no id, so the album was looked for by its display names
    (the plugin's " (Hi-Res)" title, every performer as the artist) and wasn't found; after adding it through ⋯ More (the
    plugin's screen) the page still said ⊕. The album is now found by its Qobuz ID (Mallard helper's own Qobuz search,
    title without the plugin's marks, one of the artists), so ⊕ adds it and the state is right. ⋯ More (the plugin's
    album info, a second Add to favourites) is not offered on a Qobuz or TIDAL album: Mallard's ⊕ and artist link do it.
103. **The web page's search waited for Pitchfork before searching the services** (owner, 2 Dec): every app's own search
    started only once the Pitchfork lookup had answered (up to 12 s in the owner's log), 600 ms after the last letter.
    Now the services are asked at once, 300 ms after the last letter, and Pitchfork's section follows when it answers.
104. **A Qobuz or TIDAL album's track ⋯ opened the plugin's track menu** (owner, 2 Dec: "Mallard gives any streaming service
    the same look, feel, buttons and functions — a unified library, like Roon"): its More is not offered on a streaming
    album's tracks; Play now / Play next / Add to queue stay.
105. **A service's artist from Search opened the plugin's artist page**: it opens Mallard's artist page, as a library
    artist does (its albums from every service, item 32).
106. **Away on mobile data, a signal lost for a moment stopped the music** (owner, 2 Dec, log 15:25: "I am not convinced it is
    caching ahead … it could be detecting a poor signal … and cuts playback"). The cache was keeping tracks ahead; but when
    the phone's Tailscale missed the server once (13:49), Away.kt set "home": goodbye to Lyrion and the phone's player
    stopped (PhoneZone.goHome), five tracks cached, music back only at 13:54. Away, a tunnel that doesn't answer now keeps
    the phone away and playing and is looked at again every 10 s (core Route.afterTunnelLook); only a phone not yet away is
    left at home.
107. **Play on from the phone's cache while Lyrion can't be reached** (owner, 2 Dec: "if the phone has cached up to five tracks
    ahead then an offline mode … should allow those cached tracks to continue playing and normal playback to resume once
    connection is re-established"; "Do items 1 and 2"). The cache was kept ahead but only ever played when Lyrion named the
    track, one ahead. Now, while the event channel is down, the phone plays on by itself — Lyrion's queue order (the order
    the cache was asked in), only tracks held whole, never skipping one (core OfflineQueue); back in touch it says where it
    is (POST /mallard/api/phone/at: ApiPhone.pm, PhoneFiles::queueIndexOf) and Lyrion goes there — the phone's place wins;
    the track Lyrion then hands it at that place is taken up, not started again. Lyrion having let the player go during a
    long outage (15 min), the phone says hello again first. The queue ahead carries each track's names (Now playing offline).
108. **The play button said "playing" while the phone was silent** (owner, 2 Dec): the screens showed Lyrion's state for the
    phone's player, which stays "play" through a stall, another app's sound (63 times in the owner's log, the car's) and no
    connection. For this phone's room the mini player, Now playing, the lock screen and the widget now follow the phone's
    own player (core PhoneOwn, app PhoneNow); a tap acts on the phone first and tells Lyrion after (ThisPhone.transport), so
    it plays offline and takes the sound back from an app that kept it.
109. **Versions of one album still on separate tiles** (owner, 2 Dec, a user's screenshots): Magenta's "Tarot", "Tarot (AC3
    24/48)" and "Tarot (DTS 24/48)", "Reaching for the Moon (AC3 6CH 24/48)", The Human League's "Dare! (Instrumental
    Mix)". A format in brackets (codec, surround, channels, a rate as 24/48 or 96kHz) and an instrumental are now edition
    words (lib/album-version.js = Albums.pm), so they group as versions.
110. **Listen Later covers blank** (owner, 2 Dec, screenshot): every saved album but the library's showed the blank tile. Our
    `listenlater add` sent no `artwork:`, so the plugin gave the row its own icon (Browse.pm `artwork || icon`), which the apps
    leave out. Now the album's picture goes with it (lib/listenlater.js artworkOf = MppLater.pm: a picture's address, a Lyrion
    cover as music/<id>/cover, a proxied picture), from Search, plugin pages and Smart Picks, and its name without the
    service's marks (bareTitle). A row whose picture is a Lyrion cover path now carries its cover id, which a tile draws
    (rowImage). Albums saved before keep no picture until saved again.
111. **Logs don't download** (owner, 2 Dec; "I thought I instructed you to create sequential logs at a max of 8mb each, max of
    10 plus live"): the files were kept so, but Download joined the newest 24 MB of them with 12 MB of Lyrion's logs and
    cleaned every line on Lyrion's one thread before answering — 13 s on a fast PC with Lyrion frozen meanwhile, past
    Mallard's 90 s on a NAS. Now Download is the LIVE file (8 MB at most) with Lyrion's newest 1 MB / 256 KB; each older
    file is its own download (GET diagnostics/files, diagnostics/log?file=N; Settings → System → Older logs in both apps);
    lines are cleaned as they are written, and again on the way out a few thousand at a time on Lyrion's loop (4 s, Lyrion
    answering throughout, in the sandbox). lib/diagnostics.js = ApiDiagnostics.pm.
112. **Versions still on separate tiles** (owner, 2 Dec, screenshots): Modern Jazz Quartet's "懐かしい名曲" twice, Sigur Rós's
    "( )" twice, Avril Lavigne's "12\" Masters" twice, Black Sabbath's "13 (Japan SHM-CD UICN-1034)", Van Halen's "1984 [HDCD
    RM 2000]", Blur's "13 (Disc One)/(Disc Two)", Depeche Mode's "101 [Disc A]/[Disc B]", Lacuna Coil's "The 119 Show (The
    119 Show - Live in London)". A title that folds to nothing in a-z/0-9 was never grouped (now favourites' symFold); a
    compilation never was (now: its copies of the same year, a generic title excepted); pressings are edition words; discs
    by word or letter join (discsets); a bracket that starts with the whole title is a version (leads). JS = Perl.
113. **A Qobuz album's details listed as tracks** (owner, 2 Dec, screenshot): Qobuz's album menu ends with text rows —
    "Version: 2022 Remaster", "Genre: …", "Qobuz Release Type: …", "Duration: …", "Tracks count: …", "Album Volume
    Adjustment: …", "Released at: …" — and both apps listed them as numbered tracks. A text row "Label: value" with nothing
    to play is a fact: it goes under About (label and value), atop the About column in three columns; only what plays is
    numbered. Mallard core AppAlbumFacts = the web's app-album.js FACT.
114. **Three-column album view: the middle and right columns' ends hidden** (owner, 2 Dec, iPad): unless the left column was
    scrolled to its end, About's and the tracks' last rows showed only while the page was pulled up, springing back on
    release. The columns were sized for a 106px foot (album-page.css --av-foot), but in the touch layout the docked bar and
    the bottom row take 176 (touch-layout.css): their last 70px sat under them. The touch layout now gives the columns its
    own foot; lib/albumpage.test.js holds the two equal.
118. **Versions' + and − off centre** (owner, 2 Dec, iPad, three-column album view): the signs were typed characters ("＋",
    "−"), which each font places differently in the circle. Now drawn as two bars at its exact centre (artist-disc.css), the
    button naming itself as before (aria-label).
116. **Random albums on a tablet: a 3×3 grid, names overlapping** (owner, 2 Dec, iPad sideways in Safari): the wall took its
    phone layout (three fixed columns sized to fit) whenever the window's smaller side was under 768 — and Safari's bars
    leave an iPad held sideways about 740 high. A phone is now one by its screen too (its smaller side under 600), at the
    three places that decide it (app.js applyWallGridSizing, computeAlbumCount, the resize watch); lib/tablet.test.js holds it.
117. **Smart Picks: long cards on a tablet, Queue missing** (owner, 2 Dec): on a tablet or desktop the six cards were one a
    row with their buttons stacked down the side; a pick the library has got no Queue on the web (four buttons against
    six), and none in Mallard had one. Now every card has Queue — a library album queued by its offset (__albumAction,
    Mallard playAlbum), a streamed one from its service — and from 700 wide the web page lays the cards two by two, their
    buttons in a row under the words. The phone page and Mallard keep their layout (owner).
115. **Web pages slide sideways on an iPad, names running into the next tile** (owner, 2 Dec, screenshots): older iPad
    WebKit gives every <button> `align-items: flex-start`, so an album tile's words (a <button>, a flex column) were sized
    to their widest line: a long artist line made the block wider than the tile, into its neighbour and past the page's
    edge. Rouen met it in its v1.8.66; its two rules, as they are: `button { align-items: normal }` and `.album-meta`
    `max-width: 100%`. Reproduced in the sandbox with that WebKit rule added (the words 386 wide in a 159 tile; 159 after).
119. **Share card title badly broken** (owner, 2 Dec): "And She Was / And She Was (E.T. Version)" wrapped word by word as
    "And She Was / And", "She Was (E.T.", "Version)". A title that needs more than one line now breaks at its phrases —
    after each " / " (kept at the line's end) and before a closing bracket — when that fits in the title's four lines,
    else as before. Not in Rouen or Mandarin (their cards wrap by words). One layout in both apps: sharecard-layout.js
    phrases/wrapTitle = ShareCard.kt CardLayout; sharecard.test.js and ShareCardTest.kt hold the same cases.
120. **Now playing: artist and album a little bigger** (owner, 2 Dec: "slightly bigger but not to hinder long track
    names"): artist 18 → 20, album 14 → 16 in both apps (style.css .np-artist/.np-album, Mallard NowPlayingScreen); the
    title stays 27 with its two lines, the cover giving up the few pixels. (Rouen keeps 18/14: this is the owner's change.)
121. **Versions still slipping through; disc sets numbered after the title** (owner, 2 Dec, screenshots: MC5's "10 More"
    and "10 More (Live)"; Bon Jovi's "100,000,000 Bon Jovi Fans Can't Be Wrong 1"–"4"). THE OWNER'S RULE: "If the albums
    share the same artist name - album name, it must ignore anything in (), [], {} unless it says disc 1, disc 2 … CD1,
    CD 2 … Either in brackets of any type or not, then these are automatically merged as multi-disc albums. Even if
    numbers extend to 240. Some albums may have 1, 2, 3, 4 etc after the album name. These are only multi disc sets if
    the artist - album name match each other." So baseOf (lib/discography.js = Albums.pm) takes EVERY bracket, anywhere,
    as the edition, except a disc's ("Disc 2", "CD 12", "(2)": discsets isDiscMark) — this reverses "Live stays another
    record" for a bracketed Live; an unbracketed "Alive Live" is still its own. Disc markers (discsets.js = DiscSets.pm)
    take discs?/disks?/cd, 1 to 240, "of N", {} too. A bare trailing number is style "bare": a set only with its 1 and 2,
    one year (Now 1/Now 2 are years apart), never after Vol/Part/No/Chapter…, never when the base is the artist's name
    (Peter Gabriel 1–4), never on a base of digits alone ("1999 2").
    THEN, OWNER: "refer to Mandarin code to see how that's doing things" (Rouen reads Roon's library, so not Rouen).
    Mandarin (server/Mandarin.Server/Library.Versions.cs) groups versions by the MusicBrainz RELEASE GROUP first — one
    group, one album; never two of different groups — and only where none is known by act + title without its version
    words (same year, an edition word, or two sources a year apart). Lyrion keeps no release group, but the release-date
    finder (item 85) already asks each release with inc=release-groups: it now keeps the group id (`groups` in
    release-dates.json / the store's release-dates doc), stamps `mbGroup`, and the versions are regrouped when groups land
    (index.js changed(regroup), Index.pm regroup). albumversions.js / Layers.pm: a pair with both groups known joins iff
    they are equal; an edition never joins an album of another known group. Within one title only (Mandarin also joins
    across titles by group; not done: the main version's choice is kept per title). Disc markers take Mandarin's ":" and
    "," separators (Scanner.Discs.cs). Mandarin's disc sets are one folder's; Lyrion's rows give no folder, so not that.
122. **Mallard stops as it opens** (owner, 2 Dec, 0.7.0-t587, Android 16: IllegalStateException "Reading a state that
    was created after the snapshot was taken" at PhoneNow.getOwn < PhoneNow.over < RoomState.getView < HomeScreen).
    Since items 107-108 (#403) the lock screen's poll (NowPlayingService, its own thread) called PhoneNow.zone, and when
    that was PhoneNow's FIRST use its Compose state was made on that thread while Home was being drawn: state newer
    than the frame's snapshot, and the frame's read of it threw. Fixed both ways: MusicDApp.onCreate makes EVERY object
    holding Compose state first, on the main thread (ComposeState.create), and PhoneNow.zone reads plain @Volatile
    copies kept in step by the setters, so the poll never reads Compose state. lib/mallard-state.test.js scans the
    sources: a new state-holding object missing from the list, or zone() reading the state, fails the suite.
123. **Now playing and the share card in the album page's type** (owner, 2 Dec, screenshots of Holy Tongue's "Basilikum"
    and Now playing "Vuoto 25": "the same font style from album view screen on the now playing screen, artist name in
    brass. Retain them as clickable links … artist names are brass coloured on webpages in portrait, and landscape 3
    column views. Same font styles as well. Share card, same font styles as album view screens"). Now playing's track is
    Young Serif 400 at its 27 and two lines (hifi.css .np-track; Mallard NowPlayingScreen, lineBox with Face.YOUNG_SERIF),
    its artists brass 600 (--accent-text / colorScheme.secondary) and still links, the " · " between them dim. Every
    album view's artist is brass 600: the web's three columns lost their dim override (album-page.css), Mallard's wide
    page (AlbumWideParts) and plugin album page (AppAlbumPage) too, and the Shelf's album view (shelf-open.css .ov-sub).
    The share card's title is drawn in Young Serif (a "weight" of SERIF in the one layout, sharecard-layout.js =
    ShareCard.kt CardLayout), the artist line Manrope 600 in brass #d4b06a (Palette.ACCENT_TEXT); share-sheet.js loads
    the serif before it draws. lib/sharecard.test.js / ShareCardTest.kt and lib/tablet.test.js hold it.
124. **Listen Later's covers, for albums saved before item 110** (owner, 2 Dec, screenshots of the Listen Later grid and
    Home's row, every tile blank but one: "Was item 110 to fix listen later not showing album art? Still don't"). Item
    110 made Listen Later send each album's artwork, but an album saved before it is stored with no picture, and the
    plugin gives it its own section icon, which the apps leave out. Such a row still carries its service's album id
    (extid qobuz:album:<id> / tidal:album:<id> / wimp:album:<id>): asAlbum (lib/listenlater.js = MppLater.pm llAsAlbum)
    marks it `mpp_cover`, and after the folder is read the engine's `more` step asks Mallard helper for that album's
    cover — the server with `mallard cover` (lib/listenlatercovers.js, lmshelper.cover), the plugin with ById::cover
    (MppLater llCoversMore, plugin 1.5.48) — as the player's account. At most 2.5 s for all, a slower one kept for the
    next visit; a cover found is kept for good, a miss 6 hours. Home's row reads the same folder, so it gets them too.
    lib/listenlatercovers.test.js, lib/plugin-parity-apps.test.js and helper.t hold it.
125. **The opening animation slower, the word Lyrion readable, a smoother end** (owner, 2 Dec, a screen recording of
    0.7.0-t594's: "Make the animation a little slower so the word Lyrion can be read. Make the animations smoother towards
    the end and morph it better"). The 2.5 s animation drew Lyrion's logo at the mark's bar height, wider than the
    screen, so the word only ever slid past (about 0.4 s); at the end Lyrion's bars and the mark's cross-faded in
    different places and the duck's near half faded through them (ghosting), and the overlay was then taken away at
    once. Now 4.5 s: the logo comes up whole at 80% of the screen's width and holds still 1.2 s; it grows to the mark's
    size as the duck slides in and the word runs into the head; Lyrion's bars dim beside the whole duck; the near half is
    wiped away left to right with a soft edge that uncovers the mark's waveform behind it (never two sets of bars at
    once); the line grows from its middle, the tile and the name come up, and the whole fades out over the app. Every
    movement eases in and out with no jolt. The timeline is core's SplashPlan (SplashPlanTest: the word whole and still
    over a second on phones and tablets, nothing jumps, never two sets of bars, ends exactly on the mark); Splash.kt only
    draws it.
126. **Mallard's update offer showed each note's first line only** (found at the v0.7.0 release, 2 Dec: mallard.json's
    notes read "…Add to Listen Later / Wish List for" and stopped). .github/mallard-notes.sh took only the lines starting
    "- ", so a CHANGELOG entry wrapped onto indented lines lost the rest. It now joins an entry's wrapped lines back
    into one before it filters (a "Mallard" on a wrapped line counts) and keeps whole entries up to 1200 characters.
    lib/mallardnotes.test.js holds it. The published 0.7.0 offer keeps the cut notes until the next Mallard release.
127. **"Mallard Plugin" and "Mallard App"** (owner, 2 Dec, a screenshot of Settings → System: "Change Mallard in Lyrion to
    Mallard Plugin. Change Mallard to Mallard App"; the first item for Mallard App v0.7.1). The plugin's update row, its
    version line and Home's offer say "Mallard Plugin" (core UpdateWords/SettingsLists.version = public/update-words.js
    and app.js's version foot); the app's row, its version line, its update offer and download messages say "Mallard App"
    (SettingsSystem, AppUpdate, core MallardRelease.offer). UpdateWordsTest, LyrionConnectTest, MallardReleaseTest and
    lib/updatewords.test.js hold the words. Dev's app is 0.7.1 (versionName; mallardBase 8 keeps it over 0.7.0's 7999).
128. **Now playing: a title's "(…)" on its own line** (owner, 3 Dec, screenshots of "Behind the Lines (2007 Remaster)"
    wrapping in Mallard App and split on the iPad's web page: "do what the webpage version does… an exact match").
    Mallard App now splits a title as the page's setNpTrack does (core NowTitle, the same regex): the title on one line,
    its trailing "(…)" under it in the serif at 17 in 1.25, dim, 3 below (the page's .np-track-sub); still two lines
    tall, so the cover never resizes. NowTitleTest and lib/nowtitle.test.js run one table against both copies.
129. **Mallard App stops on Recently played** (owner, 3 Dec, 0.7.1-t609, a crash log: "Key "10276" was already used",
    scrolling to the bottom of Recently played, every time). The list named one album twice: two copies of it played (or
    two parts of a set) each became its main album. Recently played (lib/browse.js history = Browse.pm, plugin 1.6.2) now
    lists each album once, at its newest play's place (lib/recentlyplayed.test.js; lib/plugin-parity.test.js holds the
    Perl to it). And Mallard App's
    grids and Home rows no longer stop on a repeat whatever the list says: core GridKeys gives a repeat a key of its own
    (WallGrid, HomeTiles Carousel; GridKeysTest).
130. **Listen Later shows no covers, and no Versions for albums saved by name** (owner, 3 Dec, screenshots of Mallard App's
    Listen Later and Material's: "none show at all. So this is the plugin at fault… add this plugin to my plugin and make
    it work… embed it in mallard"). Listen Later (SimonArnold002's, MIT) is now carried in the Mallard Plugin
    (lms-plugin/MallardHelper/ListenLater/, its packages renamed, nothing else changed but MALLARD-marked lines; Later.pm
    starts it only while the original plugin isn't running), with its own commands, settings, database and Material
    actions, so a saved list carries over. LaterCovers.pm fills what the original left empty: a library album's Lyrion
    cover, a Qobuz/TIDAL album's cover by its id, and for one saved by names only the service's album with that title
    and artist (never another year), whose id it also saves (latercovers.t). Plugin 1.6.3.
131. **Classical albums: works and their movements** (owner, 3 Dec: "If genre classical and has movements and parts it
    needs to show them correctly. Mandarin and Rouen do this… I think LMS does as well"). In work: Mandarin's works
    (Works.cs: by WORK tags, else by titles "Work: I. Movement" with neighbours) on the album page of both apps; Lyrion
    9 gives a track's work (tag b) but never its movement. Rouen has none. In dev: lib/works.js = Works.pm (rolesOf,
    group, dress; lib/works.test.js runs both) groups by Lyrion's work, else by titles with a numbered rest or a
    composer, consecutive on one disc; the album answer gains `works` and, for classical (a work, or a classical
    genre), the head (composers, conductor, performers). Web album-works.js/.css and Mallard AlbumWorks.kt (core
    AlbumWorks lines + performers, AlbumWorksTest) draw it; a work plays through /api/play-tracks. Checked on a real
    Lyrion 9.2. Mallard's Play next on chosen tracks no longer reverses them (LMS's insert keeps a block's order).
    Plugin 1.6.5.
132. **Years in the Library's Focus** (owner, 3 Dec: "Focus on library has decades but not years. Shelf has years. Add
    years to library focus"). A Year group under Decade, every year listed newest first (never cut to the 40 most common
    as other groups are), a year chosen or left out as any chip; saved views and Dynamic Playlists keep it
    (lib/libraryview.js = Views.pm, liveplaylists FACET_IDS + keepYear, app.js, Mallard LibraryView). lib/focusyears.test.js
    runs the server and the plugin. Plugin 1.6.4.
133. **Random albums on a tablet** (owner, 3 Dec: "Random album grid on a tablet should show 5 columns, 3 rows"; then,
    after the first cut: "Tablet landscape, without the album tiled being too small, 7 columns 4 rows. Tablet portrait,
    maintain same album tile size as above but 5 columns, 5 rows as long as the bottom rows album details stay on
    screen, otherwise 4 rows"). In dev: on a touch tablet the web wall (public/wall-tablet.js, hooked from app.js's
    applyWallGridSizing, computeAlbumCount, the resize watch and loadRandom) is seven by four sideways (28 albums) and
    five across upright, 25 when a fifth row's names end above the player, else 20. ONE cover size both ways round: the
    smaller of a seventh of the long side and a fifth of the short (main's widest padding, 44, in both), so the covers
    keep their size as the tablet turns and are never shrunk to fit rows: an iPad in Safari sideways shows three rows
    and scrolls to the fourth. A desktop with a mouse keeps 9 × 5, a phone its fitted three columns. Mallard: core
    WallPrefs randomCols / randomCover / randomCount (600 dp and up, unless the grid is fixed at 3 or 2), the grid
    centred so each column is that cover (WallGrid randomPadding). lib/tablet.test.js, WallTest. Plugin 1.6.7.
134. **Mallard App stops on an album grid** (owner, 3 Dec, 0.7.1-t625, Android 16, a crash log: "All crashed again",
    IndexOutOfBoundsException "Index 0 out of bounds for length 0" in WallGrid's AlbumGrid). In dev: item 129's keys were
    made once, in composition, from the albums as they were then; a lazy grid runs its item lambda again by itself when a
    live list it reads changes (the Library hands over its own list), so the albums that had just arrived met the keys of
    the empty list. AlbumGrid now reads its lists ONCE, inside the lazy lambda, from copies (core GridKeys.freeze: the
    copies, their keys and each block's first place together). GridKeysTest.
135. **Listen Later: some covers still missing** (owner, 3 Dec, four screenshots of the Listen Later grid: "some covers
    now show, but not all"; Material shows the same, so the rows themselves had none). The blank ones were the titles
    the Qobuz/TIDAL menus mark ("Clark (Hi-Res)", "Candyass [E]", "Get This In Ya (Hi-Res) [E]") and remasters ("Pink
    Flag (2006 Remastered Version)"). LaterCovers found the album but `pick` compared the saved title with the marks
    on it against the service's plain title, and the row's year against Qobuz's streaming year only. In dev: titles
    compared through Albums::bareTitle on both sides, and the year may be either of that release's own (streamed or
    first out); another year is still another record. latercovers.t. Plugin 1.6.6.
136. **Mallard App: the album page's tabs cut off** (owner, 3 Dec, a screenshot of Pocket Full Of Kryptonite
    (Anniversary Edition): "Tab bar should not be restricted. Version number partially cut off but is scrollable to the
    left. Allow it to show in full, no boards, no scrolling wanted"). The row kept 44 dp at each side for Back (which it
    sits below, held or not) and scrolled sideways when Tracks, Discs, About and Versions with its count didn't fit the
    rest. In dev: AlbumTabRow spreads its tabs across the page's whole width (SpaceEvenly), each on one line, never
    scrolled. lib/tablet.test.js holds it.

137. **A Qobuz or TIDAL album's page says less than the library's** (owner, 3 Dec, the same album in two versions: "2nd
    image … misses information like format etc. Also versions don't show up … shows album name along side artist name on
    tracks … Mallard is to present a unified library across all albums from all sources. An albums view screen from one
    version to another should match … All must display release date, format, album time, genre"). The service's page
    showed only the year; its Versions tab showed the tracks again; every Qobuz track read "Artist - Album". In dev: the
    plugin's /mallard/api/streaming/album (ApiStreamingAlbum.pm, plugin 1.6.8) answers the release date, the rate, the
    length, the genre and each track's length from the service's own album (ById `mallard album`), what the service
    doesn't say (TIDAL's genre) from the library's copy of that record; /mallard/api/album/versions takes the page's
    names, the page's own copy Viewing and first. Both apps draw them as the library page does (Mallard AppAlbumPage +
    core StreamingAlbum / AppAlbumFacts.trackLine, lengths; web app-album.js + app-album-rules.js, album-versions.js).
    streamingalbum.t, StreamingAlbumTest and lib/appalbumrules.test.js hold it.
138. **A classical Qobuz album shows no works or movements** (owner, 3 Dec, Mozart: The Complete Wind Concertos in Qobuz's
    app, Mallard and Material: "Albums with classical genre not showing correctly … not showing movement and works").
    Qobuz's plugin (useClassicalEnhancements, on by default) sends a playable row per WORK ahead of the tracks, then a
    text heading "Composer: Work" over each work's movements and "--------" after one. The page listed the work rows as
    the numbered tracks and took each heading ("Wolfgang Amadeus Mozart: Concerto…", shaped "Label: value") for an
    About fact. Now a fact is such a row only AFTER the last track, and a heading straight over a track starts a work:
    its movements under it, its own row's tokens on the brass ring (Play now / Play next / Queue), the composer off its
    name (named where the album has several), who plays its movements on its row — a movement's line drops the
    album's artists, the album and the work. Web app-album-rules.js split/works + app-album.js; Mallard core
    AppAlbumWorks + AppAlbumFacts, app AppAlbumTracks.kt. lib/appalbumworks.test.js and AppAlbumWorksTest hold one table.

139. **A Smart Pick added to Qobuz shows "+ Add" again** (owner, 3 Dec: Emilíana Torrini's "Me and Armini" — added, left
    Smart Picks, came back, "+ Add" again, while Qobuz's Releases favourites list it). Whether a Qobuz pick is added is
    its name key against the favourites' keys (QobuzMenu favKey), and the key kept only a-z and 0-9: the pick's
    "Emilíana" became "emil ana", Qobuz's "Emiliana" "emiliana". Now accents are taken off first (NFKD, marks off), in
    both copies (lib/qobuzmenu.js, QobuzMenu.pm; lib/plugin-parity-apps.test.js holds them equal).
    The same log's "Can't use string ("Concertos") as a HASH ref … Qobuz/API/Common.pm line 152" is the Qobuz plugin's
    own: with favourites over several pages, its _pagingGet can answer twice when a page comes from its cache (`keys`
    resets the `each` it loops with) and the second answer fails on albums already made ready. The first answer is whole.

140. **Versions show "+" for a version already added to Qobuz** (owner, 3 Dec, Emerson, Lake & Palmer: three versions
    added from Versions, the album page's ⋯ said "Remove from Qobuz library", Versions still "+"). A version counted as
    in its service only when it was a Lyrion library album, i.e. after Lyrion's Online Music Library import. Now each
    version carries `in_service` from the service itself (ApiStreamingLib::mark: Qobuz's favourites, TIDAL's
    collection, a change made in the last minute first); both apps use it, else the old rule. versionsmark.t.

141. **No release date on Now playing or the share card for a streamed Qobuz album** (owner, 3 Dec). album/extras took
    the date only from a library album. When the library has no album of that name it now asks Qobuz by name
    (ApiStreamingAlbum::byNames, the album page's own lookup and cache, 8 s at most). TIDAL by name is not done.

142. **Away from home: the plugin as This phone's music server, step 1 of 3** (owner, 3 Dec: with mobile data off, skip
    stopped working; with it back, the old track played on for about 15 s after a skip. "Once it has tracks cached …
    it must act like a normal music app"). Away, the phone will own its queue, as Mandarin's phone does, and the plugin
    serves it. Nothing but the phone controls This phone away (Lyrion doesn't list it there), so no command channel is
    needed. Step 1, the plugin (ApiPhoneList.pm, PhoneLists.pm): POST /phone/list turns a play request into the
    phone's track list by id, leaving Lyrion's queue alone, and makes each Qobuz/TIDAL track fetchable; POST
    /phone/keep keeps the phone's own next tracks made; POST /phone/plays takes its plays (live or sent later) into
    the log once each. Each item carries the ReplayGain facts Lyrion would use, and the answer the levelling the
    phone's player is set to. Not yet: plays from plugin menus (Apps) away. Step 2 is the Mallard App (item 143),
    step 3 the hand-over home and away and removing the relay (item 144).
145. **A classical Qobuz album shows works on one disc and not another** (owner, 3 Dec, Mozart: The Complete Wind
    Concertos added to Qobuz from Mallard: "better… Oddly this test album didn't show much change to disc 1, but did
    disc 3"). Lyrion keeps a WORK only where the Qobuz plugin imported one (only for a track with a composer); disc 1's
    tracks are titled "I. Allegro", so nothing named their work. Qobuz's app groups by each track's own `work`. Now the
    album page of a library album imported from Qobuz (one Lyrion album, classical or with some works, a track lacking
    one) reads the album from Qobuz (`mallard album` now carries `work`) and gives each such track Qobuz's work, by disc
    and track number, else by title; kept 6 h, 4 s at most, the page as Lyrion has it when Qobuz doesn't answer.
    QobuzWorks.pm, lms-plugin/test/qobuzworks.t.
146. **Now playing: "Couldn't find that album on Qobuz any more"** (owner, 3 Dec, a screenshot: Haydn: Symphonies
    Nos.Hob.I:81 & Hob.I:45 "Farewell" by Orpheus Chamber Orchestra, added from Mallard → Apps → Qobuz, playing; a tap on
    the album name). The streamed album is found again on Qobuz by SmartSources find, which searched the ARTIST alone and
    matched the album among the first 20: an orchestra has far more. Now, not there, the artist and album are searched
    together (as the TIDAL path already did). lms-plugin/test/smartfind.t. The owner's wider ask in the same message —
    the plugin keeps the Qobuz/TIDAL libraries itself, has Lyrion rescan, and gives Lyrion the play counts — is item 147.
147. **The library: Lyrion imports streaming favourites soon after Mallard changes them** (owner, 3 Dec, with item 146's
    screenshot: "I suspect it is because LMS isn't seeing it in the LMS library as it hasn't rescanned. This is exactly what
    I'm trying to fix … feed back to LMS to rescan the library (6, 3, 1 a day) and tell LMS what's been played … should a
    user stop using Mallard"; chosen: library first, a rescan after changes + 3 a day). Lyrion's OnlineLibrary plugin runs
    `rescan onlinelibrary` itself only when its HOURLY check says so. Now the plugin runs it a minute after an add or
    remove made in Mallard (ApiStreamingLib change, ApiQobuz toggle, a Smart Pick's TIDAL add; several changes, one
    rescan) and N times a day (settings.onlineRescans 0/1/3/6, 3 unset; the last run in the plugin's prefs), never while
    Lyrion scans, only while its Online Music Library is on with Qobuz or TIDAL. Both apps: Settings → LMS server →
    Check for new favourites (web online-rescan.js, Mallard SettingsLms OnlineRescanRow). OnlineRescan.pm,
    lms-plugin/test/onlinerescan.t. Next: 148 (an added album in the library at once, before Lyrion has it) and 149
    (plays on the phone away into Lyrion's play counts).
148. **An added album in the library at once, before Lyrion imports it** (owner, 3 Dec: ON HOLD — "Try 147 first"; built
    only if the wait after 147 is still too long).
149. **The phone's plays away from home in Lyrion's own play counts** (owner, 3 Dec: "tell LMS what's been played for LMS
    to register play counts to its library"). Away, the phone plays on its own (item 142) and Lyrion never streams those
    tracks, so it never counted them. Each play the phone hands to phone/plays with its track id, once (the play log's
    de-duplication decides: a resent batch counts nothing), is counted as Lyrion's Slim::Player::Song counts its own
    players' plays: the track's persistent row, playcount + 1, lastplayed (never moved back); a library file by its id, a
    Qobuz/TIDAL track by its address in Lyrion's tracks (qobuz://<n>.%); never while Lyrion scans (held, counted when the
    scan is over). At home Lyrion's player plays and counts and the phone sends no plays. LyrionPlays.pm,
    lms-plugin/test/lyrionplays.t, phonelist.t. The Mallard App sends its plays (with ids) from away step 2 (item 143).
150. **Back from an album page another screen opened goes back to that screen** (owner, 3 Dec, with screenshots: Smart
    Picks → Gin Blossoms' New Miserable Experience (not in the library) → ‹ showed Browse Qobuz: "it should take me back to
    the previous screen … for any and all albums which may not be in my library regardless of where they came"). Mallard
    opened such an album (a Smart Pick, Now playing's streamed album, a search's Qobuz album: QobuzOpen) on the Qobuz
    screen, whose Back only closed the album and left Browse Qobuz showing. Now an album handed in leaves the screen on
    Back (core QobuzBack, QobuzTest), as a pick found on TIDAL already did (AppsScreen `alone`). The web app opens these
    as an overlay over the screen they came from, so its Back already went there.
151. **Types in the Library's Focus, as the Shelf has them** (owner, 3 Dec, with a screenshot of the Shelf's Types tab:
    "Another minor inconsistency between the shelf focus options and library focus options. Types. Add this to library
    focus"). A `type` facet in both copies of the facet table (lib/libraryview.js, Views.pm), after Record label as the
    Shelf's tabs run: the kinds of release (album, EP, single, compilation, live, soundtrack, remix, other) in the Shelf's
    order and words (lib/albumkinds.js KINDS; the plugin's copy moved from Shelf.pm into Albums.pm so Views.pm can use
    it); an album counted under each kind it is (a live compilation is both), one Lyrion gives no type in none. In every
    FACET_IDS list (liveplaylists.js, LivePlaylists.pm, app.js, Mallard LibraryView), so a Dynamic Playlist keeps the rule;
    a coverage note in both apps. Mallard's Focus notes had never shown: it read a `coverage` object neither side sends —
    now each facet's own `covered`. lib/focustypes.test.js, plugin-parity cases, core FocusFacetsTest.
152. **Focus sheet: "Save as Dynamic Playlist" cut off on a phone** (found checking item 151 on every screen, 3 Dec). The
    web Focus sheet's footer shares a phone's width three ways and `.action-btn` is one centred line that clips, so the
    label read "e as Dynamic Pla" (and "Show albums" was cut on an iPhone SE). In the footer a label now takes two
    lines, as Mallard's (maxLines 2). Every footer label whole on nine screens, phone to desktop; lib/focusfoot.test.js.

202. **The service's mark on what plays and on the bookmark tiles** (owner, 4 Dec: "The Qobuz and Tidal logos also need to
     show in the same position on the now playing screens cover art and keep the size ratio to album art. Same for the
     mini transport bar and bookmark tiles on the bookmark carousel … all screen types and sizes and the Android app").
     Qobuz's Q or TIDAL's diamonds at the cover's top right as a tile wears it (TileSource: a 22 chip 6 in from a 120
     cover's corner, a 13 glyph, 6 round), AS FRACTIONS OF THE COVER'S SIDE (core `CoverMark` = public/cover-mark.css,
     lib/covermark.test.js; the share card's 85/23/50 of 464 are them): Now playing (from the square cover's own corner,
     style.css min(100cqw, 100cqh)), the mini player (`#mt-art-box`), the Shelf bar, and each cover of a bookmark's 2 × 2
     in its cell (home-bookmarks.js `marks`, Mallard `markTiles` → AlbumTile `mosaicSources`). Web cover-mark.js
     (`__npSource`, `__mtSource`, `__putCoverMark`); Mallard `ServiceMark` (CoverMarks.kt). A file of the library wears
     none. On a real Lyrion 9.2 (the service injected into the answers): phone, tablet and desktop, every mark 0.183 of
     its cover and 0.05 in, changed with the service. *On dev (testing).*

238. **Mallard: a late answer from the network just left never raises "can't reach the server"** (owner, 5 Dec: "Fix the
     other race conditions too"; found looking over the code after item 223). Mallard looks at the server on a thread of
     its own; coming back on screen, a network change or Try again starts a new look but never took back the one already
     out. That older look, answering after the newer began (often a miss from the Wi-Fi just left), counted toward the
     two misses in a row that raise the banner, and what it said could overwrite the newer look's answer. Now each look
     has its turn and only the newest one's answer counts (core `ReachLooks`, in the app's ServerReach). New core
     ReachLooksTest (4; two failing without the turn check). *On dev (testing).*

266. **Spotify, YouSee and Telmore albums look like your own files** (contributed, 6 Dec). Lyrion's library also holds
     albums imported by Spotty (`spotify:album:…`) and by YouSee/Telmore Musik (Music247e, `music247e:yousee:album:…`,
     `music247e:telmore:album:…`), but only Qobuz and TIDAL were told apart, so these wore the library's mark and counted
     as local files. Now they are `spotify`, `yousee` and `telmore` wherever an album's service is shown: the album
     record (Rows albumSource / lms.js), an artist page's versions (Discography sourceOf), a playing Spotify track (Zones
     trackSource; a Music247e track's address doesn't name its service), the Library's Source filter (Views /
     libraryview), Smart Picks' "from …" (SmartStore pickSource), the online library's counts (Services onlineAnswer /
     onlinelib: listed once they have albums), and the marks: an initial in strokes, not the services' logos
     (source-badge.js, cover-mark.js; Mallard CoverMark, Sources.words, TileSource, ServiceMark, src_spotify/yousee/
     telmore). What needs the service's own plugin (add to/remove from its library, This phone, the Signal path, the
     share card's mark, the Shelf's format) stays Qobuz and TIDAL; like theirs, these albums are not downloads of files
     (core Downloads) and Mallard's multi-select doesn't merge them (WallSelect). Your own files win a tie with any
     service's copy (albumversions / Layers). lib/plugin-parity-sources.test.js, sourcemarks.test.js,
     core CoverMarkTest.

265. **Mallard's volume for another phone's room sticks where it is set, and − and + move it** (owner, 6 Dec: "The volume
     slider on my phone with the t25 app doesn't control the r7 volume … it's now set at 28 but springs back and the - & +
     don't work … Webpage does it"). The log has every command reaching the R7 (43, 56, 66, 77, 80 from the slider), but
     the Nothing Phone's screen drew the room's last read, polled every 2–6 s, so the slider jumped back to 28 as it was let
     go, and each − or + was worked out from that 28 again: 29 sent five times over, 27 once — undoing the slider. And on a
     phone whose media volume has coarse steps 28 and 29 are the same step, so 29 changed nothing. Now the level sent is
     held on screen, and the steps go from it, until the room answers or 4 s pass (core VolumeHold); the room is read again
     at once after each change; and a phone asked a level off the one it reads always moves a step that way (core
     VolumeIndex, PhoneVolume.set). VolumeHoldTest.
     *On dev (testing).*

264. **A phone's Audio Devices page has no Fixed/Variable volume choice** (owner, 6 Dec: "if I go to a devices audio devices
     settings which partially mirror LMS settings and set the volume from fixed 100% to variable it is fine until an
     update and it reverts to fixed 100% … Is it because Mallard doesn't have a save button like LMS"). Not a save button:
     the choice was saved in Lyrion, but a phone's own player (the R7's) is set back to fixed at 100% by the plugin
     whenever it starts it (Phones.pm _up — every Lyrion restart, so every update), and the choice never changed the sound:
     the phone's volume is its own, and every device's slider already sets it (item 260; the log has the R7 going 30 → 34
     from the Nothing Phone). Owner's choice: say so. A phone's page (02:6d:…) shows "Volume control — The phone's own",
     its ⓘ explaining, in place of the choice; every other player keeps it. Both apps, one rule and the same words (core
     AudioDevices.prefShown / PHONE_VOLUME[_INFO], web audio-devices.js); AudioDevicesTest, lib/audiodevices.test.js (the
     web page drawn for a phone and a Squeezebox). *On dev (testing).*

263. **Split screen on a tablet is half and half** (owner, 6 Dec: "Tablet webpage and android app split screen view set to
     50/50 split"). A tablet held sideways shares the screen half and half, as an opened fold does; its left side was a
     phone's width (430). One rule in both apps (core SplitScreen.left, public/split-layout.js left), one table
     (SplitScreenTest, run by lib/splitlayout.test.js); a computer's divider is unchanged. *On dev (testing).*

262. **Every album view's way back is a brass (<) at the top left, nothing else** (owner, 6 Dec: "Split screen view on
     tablet and desktops … When on the carousel and I tap on an album it still shows the (< Remote) button under the (<)
     button … this must be how all album views should display the (<) button only and brass. This includes the shelf on
     non split screen views with 3 column album views. Tablet and desktop 3 column album views currently have a (x) top
     right. That's wrong"). The web Shelf's album view: its Back is Mallard's brass disc at every width (40, top left, 12
     in; the × it turned into from 720px is gone), and the corner pills (‹ Remote, Wall Display) step aside while it is
     open (`html.shelf-album`, by visibility so the shelf still stands under them after). The remote's album page and
     Mallard's (AlbumScreen, ShelfCorners) already had it; lib/albumback.test.js holds all three. *On dev (testing).*
261. **The volume in every mini player's zone picker, one slider everywhere** (owner, 6 Dec: "The home screen of the Android
     app on a phone is near perfect for the zone selector and volume control / Just need the - & + to move up slightly from
     the slider and a slightly bigger space between them / Then apply that layout to all mini transport bars"; "The tablet
     non split view is wrong. It shows the volume control still as a separate button and the slider indicator dot is not
     centred on the line"; "The shelf in landscape non split screen view is the same"; then: "All Now playing screens have
     separate zone selectors and volume buttons … the sliders need to all match. Use the one from the android app now
     playing screen … Applies to tablets, phones, desktops, TV's").
     Done: every mini player and Shelf bar, both apps, every screen size, has no volume button; the zone's volume is at the
     foot of its zone picker, as Mallard's phone Home had it, with − and + 16 apart and lifted 14 clear of the slider (Mallard
     `ZoneVolume.kt` STEP_GAP/SLIDER_GAP; web `zone-views.css`). Now playing keeps its own zone and volume buttons; the web's
     volume sheet is Mallard's Now playing sheet (the speaker and level 26 in brass, the slider across, − and + 44 brass
     rings). ONE slider, Mallard's, on every web screen (`zone-picker.css`): a 6 px track drawn as the track, the 22 px brass
     thumb lifted −8 onto its middle — Safari centred a thumb on the old unstyled track and the −8 lifted it off the line —
     and no other stylesheet moves it. lib/zonevolume.test.js. *On dev (testing).*
258. **The bottom row and the mini player docked side by side in landscape** (owner, 6 Dec: "On large desktop screens …
     To the left of it, add the bottom bar like a tablet in landscape has, reduce the length of the mini transport bar to
     accommodate it / 25/75 split … The height will match the mini transport bars height which needs to increase by 15% …
     Tablet webpage and android app - 50/50 split, once the bottom bar is moved the combined bottom button bar and mini
     transport bar will drop to the bottom of the screen … Also add back and skip buttons to all the landscape mini
     transport bars / < Play/pause > / Use the same style as the now playing screen"; answer: "Docked, no phones").
     Done: held landscape on a tablet (shorter side 600 or more) or a computer, the row (the same buttons, a switched-off
     feature's hidden, evenly spaced) takes the left of the foot and the mini player the rest, both 112 tall (the docked
     bar's 97 grown by 15%, its cover 74), welded to the bottom of the screen; the mini player gets ⏮ ⏯ ⏭ in Now playing's
     style. 50/50 on a tablet, 25/75 on a computer. Web `dock.css` (the row pads for the home indicator, the mini player is
     lifted by the base rule alone; with no mini player the row is the full width at 58); Mallard `BottomDock.kt` on every
     screen with the mini player (MiniPlayer, LocalMini and TouchNav read `LocalDocked`), core `Dock` (DockTest = the same
     screens). Phones and upright tablets are unchanged. lib/dock.test.js (+ lib/safearea.test.js). *On dev (testing).*
257. **The volume at the foot of the zone picker; next on a phone's mini player** (owner, 6 Dec: "Add the volume bar (when
     not set to fixed 100%) to the bottom of the zones selector … This will match across all the UI for the mini transport
     bars. But will for the Android app on a phone and phone webpage allow us to move the zone selector across to the right
     where the volume button is … to make space for the skip button"; "Android app and phone webpage … add a skip button
     only in the same style as the now playing screen"; answer: "⏯ ⏭ art+track zone").
     Done: the mini player's zone picker ends with VOLUME, the level with − and + over the slider, for a zone whose volume
     isn't fixed — web `zone-volume.js` (the page's one volume panel moves in while the picker is open, so its handlers are
     the sheet's: the remote's and the Shelf's), Mallard `ZoneVolume.kt` in PlayOnMenu (the sheet's slider and steps, shared).
     On a phone (shorter side under 600: Mallard's ScreenSize.portraitOnly, touch-layout.css) the bar is play/pause, next
     (Now playing's brass glyph; web `mini-skip.js`), the cover and the track, then the zone; the volume button goes.
     Tablets and desktops keep it. lib/zonevolume.test.js. *On dev (testing).*

256. **The web Shelf as the scrolling list on an upright tablet** (owner, 6 Dec: "the same changes to the shelf for portrait
     view … apply to the webpage portrait versions for tablets"; answer: "The scrolling list"). Item 250 made the phone held
     upright a list of rows; an upright iPad still drew the flicking shelf in a strip under the choices.
     Done: shelf-rows.js `page()` — a phone upright as before, or any page at least 561 wide that is a quarter taller than
     wide (an iPad, a 10" Android tablet upright); an opened fold (nearly square), landscape and desktops keep the shelf.
     On a tablet the choices stay above the rows and only the lane's tab is cleared (shelf-rows.css); folded away, the rows
     start under the Remote pill as on a phone. lib/shelfrows.test.js holds the screens. *On dev (testing).*

260. **Another device's volume for This phone** (owner, 6 Dec: "volume control from my Nothing phone's Android app doesn't
     control the FiiO R7 app's volume for the R7's internal DAC"). A phone's player is fixed at 100% in Lyrion and its
     volume is the phone's own (Android's media volume, or its USB DAC's level). So the Nothing Phone's slider for the R7
     moved Lyrion's volume, which the R7 never hears (the relay ignores audg), and the zone showed no volume at all.
     Done: the phone says its own level with every report (`volume` 0–100, null when it can't be changed; `muted`: core
     reportBody/PhoneLevel, PhoneRelay); /api/zone-state shows that level for its zone; /api/volume for its zone goes to the
     phone over its event channel ({ cmd: "volume", value | relative | mute }: plugin `PhoneLevel.pm`, Phones setVolume,
     ApiZones), and Mallard sets it (PhoneRelay "volume", core RelayCommand). With no phone listening, Lyrion's volume is
     used as before. lms-plugin/test/phonelevel.t (12), PhonePlayerTest (2 new). End to end against the sandbox Lyrion
     with a fake phone: the zone showed 30 once the phone said so, the slider to 55 told the phone 55, a step of -5 and
     mute reached it, and a fixed level hid the slider. *On dev (testing).*

259. **A paused track on This phone skipped to the next one when resumed** (owner, 6 Dec: "Playback to the Android app on
     the FiiO R7 has stopped a few times and I don't know why"; the 10:37 log). At 10:36 the R7 paused itself (Android
     said its sound output had gone) and Lyrion was told; resumed from the Nothing Phone at 10:36:57, Lyrion RESTARTED the
     paused Qobuz track at the paused place, the restart failed ("stream failed to open [qobuz://18440954.flac]") and Lyrion
     went on to the next track, 1 min 30 s of the song lost. Lyrion restarts a paused track whenever nothing is streaming
     (StreamingController _JumpOrResume), and a phone's player is always in that state: a track it plays by its id is let
     go at once and said delivered (Relay.pm _fromPlugin). Every resume on a phone reopened the track.
     Done: `ResumeInPlace.pm` wraps the controller's resume and pause. For a phone player alone in its group, paused with
     nothing streaming, whose relay holds the paused track for a phone that is listening (Phones::resumesInPlace, Relay
     holdsCurrent), it drops the controller's resumeTime first, so Lyrion sends strm u and the phone plays on where it
     stopped. Any other player resumes as Lyrion always did. lms-plugin/test/resumeinplace.t (9; two failing without the
     drop). End to end against the sandbox Lyrion with a fake phone: before, resuming told the phone "stop" and the track
     again from 5.7 s; now it tells it "resume". *On dev (testing).*

255. **The live queue's own options** (owner, 6 Dec: "The queue history selection options, apply this to the live queue as
     well"; answered "Play from here, Next, End, Remove"), every screen, both apps.
     Done: a tap on an upcoming track (not the playing one, not while choosing) opens its options in the same zone-picker
     popover as a played track's: Play from here, Play next, Move to end, Remove (QueueMenu.LIVE in web queue-edit.js =
     core QueueMenu; the popover is public/queue-options.js, Mallard QueuePlayed.kt QueueOptions). Play from here no longer
     asks first; Remove still does. The moves go through /api/queue/move as the ⋯'s do. lib/queueedit.test.js (a tap
     opens the four, each does its work), QueueMenuTest. *On dev (testing).*

253. **The Queue's played tracks** (owner, 6 Dec: "Once tracks have played they disappear from the queue. I'd like a
     history of the tracks played, so if I wanted I can go back … up the queue and select a track again which would give
     me the option to play track next, play from here and add to end of queue … Multi-select would be added as well. This
     will work exactly like the current queue with the same UI. The queue history play option UI will match that of the
     zone selector"), every screen, both apps.
     Done: Lyrion keeps the played tracks in its list; /api/queue now sends them as `played` (oldest first, each by its
     place, the latest 100: lib/zonesview.js = Zones.pm queueOut), and the Queue shows them above "Now playing" behind a
     fold, "N played earlier" (web queue-edit.js, Mallard QueuePlayed.kt). A tap opens the track's options in the zone
     picker's look (its title, then three boxed buttons): Play next, Play from here (/api/play-from-here), Add to queue.
     A long press or the ⋯'s "Select played tracks" chooses among them, the ⋯ then putting the chosen in again (the
     QueueMenu table, lib/queueedit.test.js = QueueMenuTest). POST /api/queue/again (lib/queue-routes.js againPlan =
     QueueMove.pm, ApiZones.pm): each track again by its url, `playlist insert` (in reverse, so they play in order) or
     `playlist add`, a stale `count` 409. The phone's own list copies its items (OwnMove.again, OwnList, LocalPlay).
     *On dev (testing).*

254. **The Shelf's top strip on tablets and desktops** (owner, 6 Dec, with a photo of an iPad in landscape). The Shelf on
     desktops and tablets (the web page, and Mallard in landscape) had the same thick bar at the top as split screen had:
     end it just below the "‹ Remote" and "Wall Display ›" buttons.
     Done: the stage kept room above the spines for the tallest divider card there can be (a wide card raised over
     another, in perspective, 1.5 of a spine) and on a wide screen also centred the shelf in its height. Under the pills
     it now keeps a letter card's room (0.8 of a spine; a raised or turning card may rise into the pills' strip) and
     stands at their foot; where a wide stage gives no tall card, the cover may be 62% of its width instead of 55%, so the
     height isn't left empty below instead. shelf.js layout = core ShelfGeometry.of (`under`), ShelfTest holds the
     page's measures. *On dev (testing).*
252. **The Shelf's rows: Spin, the right edge, split screen's top** (owner, 6 Dec, with screenshots of Mallard and an
     iPad's split screen, after item 250). Spin didn't spin the shelf, and once pressed its animation never stopped. Move
     the quality onto the date's line ("16/44.1 • 2009") with the genre above it, both to the right edge — split screen
     too. In split screen the strip at the top where "‹ Remote" is was taller: end it just below the Remote button.
     Done: Mallard's shelf moves on its own clock (ShelfStage.kt shelfClock), which only the 3D stage ran — the rows
     run it too, so a spin moves on and lands and the button stops. In both apps the list follows a spin, the album in
     front in its middle (core ShelfRows.front/topFor, one table), and that album is marked brass. On the right, the
     genre over "quality • year". The web's narrow screens kept the corner pills' room twice (shelf-pick.css's and the
     rows' own): one now, the rows starting 8px under the Remote pill. *On dev (testing).*

251. **A tag-views test that failed now and then on CI** (found 6 Dec, PR #575's Tests run, passed when run again).
     lms-plugin/test/lyrionviews.t checked the first look's time (Time::HiRes) against Perl's whole-second time(), which
     can lag the fine clock, so a look due in exactly 60 s could read as over 61. Both sides are Time::HiRes now and the
     window is 59–60.5 s, which a look at 59 or 61 s fails (the old 50–61 let both through).
     Done. *On dev (testing).*

250. **Phones held upright: the Shelf as rows you scroll up and down** (owner, 6 Dec). On a phone-sized screen in
     portrait (not a Fold or a flip), in Mallard and on the web page, the Shelf's albums run down the screen as
     horizontal spines you swipe up and down. Each spine has a small cover at the far left, then two lines: the artist
     (top) and the album (bottom). At the far right are the quality (top) and the date (bottom). The genre sits a little
     right of centre, one word to a line ("Alternative & Indie" shows Alternative over & Indie). No big cover in the
     middle as on the upright shelf. A tap opens the album page in use. Normal phones only (not flip), both apps.
     Done: narrower than 600 and half again as tall as wide (core ShelfRows.on: a phone upright, a Flip opened or a
     Fold's cover screen — not a phone on its side, an opened Fold, a flip phone's outer screen or a tablet), the shelf
     is a list in its own order and choices: cover, artist over album, the genre just left of the quality and year (its
     first word over the rest; owner, 6 Dec: closer to them), the quality over the year. A tap opens the album page as tapping the case in front does.
     Entering, the album in front is at the top; the "flicking through the shelf" help waits while it is rows.
     Web shelf-rows.js/.css, Mallard ShelfRowsList.kt; one table (ShelfRowsTest / lib/shelfrows.test.js). *On dev (testing).*

249. **Wall display: Shelf at the top left, Remote at the top right** (owner, 6 Dec). Tapping the wall display shows
     its controls; with them, a button at the top left goes back to the Shelf and one at the top right to the Remote, in
     the Shelf's own button style (its "‹ Remote" / "Wall Display ›" pills). Every screen size, the web page and Mallard.
     Done: shown with the controls bar, "‹ Shelf" at the top left (only while the Shelf is switched on; it replaces the
     wall display and takes the chosen zone) and "Remote ›" at the top right (the remote, or Lyrion's /mallard/), in the
     Shelf's pill sizes, edge and ink on the bar's veil. Where the bar would run under a pill (a phone) it drops below
     them. Web only: Mallard has no wall display. display-ways.js; lib/wallways.test.js. *On dev (testing).*

248. **Wall display: Mallard's progress bar and Now playing's type** (owner, 6 Dec, with a photo of the wall). The thin
     white line becomes Mallard's Now playing progress (the brass level meter, times under it), and the title and
     artist lines take Now playing's fonts (the serif title, Manrope below). Every screen size, the web page and Mallard.
     Done: the strip's track is in Young Serif, the artist brass under it and the album dim on its own line, as Now
     playing; the progress is Mallard's level meter (hifi.css's segments, brass over faint) with elapsed and length under
     it, left and right. The slides leave the taller strip its room. Web only: Mallard has no wall display.
     lib/wallstrip.test.js holds it to hifi.css and the Mallard palette. *On dev (testing).*

247. **Wall display: a zone chooser in its controls bar, in Mallard's look** (owner, 6 Dec, with a photo of the wall).
     Tapping the wall display shows its controls bar (Auto, Art, Photos, Bio, Review, Library); a zone chooser goes there,
     looking as Mallard's zone chooser does. It ONLY changes which zone the display shows — it plays, moves and stops
     nothing. The bar itself takes Mallard's look (dark glass, brass for the chosen one) instead of the white pill.
     Done: the bar starts with a zone button (the mini player's zone glyph in brass and the zone on screen); its list,
     in the mini player's zone picker rows, is Follow the music and every zone. A choice pins the display (the address
     keeps ?zone=, so a reload keeps it) and sends nothing to Lyrion. The bar is Mallard's glass with a brass edge,
     Manrope, the chosen mode a brass pill. Web only: Mallard has no wall display. The controls moved out of display.js
     into display-controls.js; lib/wallcontrols.test.js runs it on a stand-in page. *On dev (testing).*

246. **Split screen: the Shelf beside the Remote keeps only Spin** (owner, 6 Dec, with a photo of the tablet). With the
     Shelf in one half and the Remote (Home or Now playing) in the other, the Shelf's own transport row (previous,
     play/pause, next, the playing track, zone and volume) repeats what the other half shows: in split screen the Shelf
     shows only its Spin button there, and no Wall Display button. Web tablets and desktops, and Mallard's tablets.
     Done: the web Shelf marks itself shelf-split while it is the left side of a split page (shelf-page.js): its bar keeps
     the shelf's own row and Spin; the Wall Display pill, zone menu and volume go; Remote goes back to the left side; and
     it never leaves for the wall display when idle. Mallard's Shelf bar draws only that row in the left side
     (LocalSplitLeft). lib/splitlayout.test.js holds both. *On dev (testing).*

245. **The Shelf's zone chooser and volume, as the mini player's** (owner, 6 Dec, with screenshots). The Shelf's "Play in"
     list and its volume card are its own; they become the mini player's (which is Now playing's): the zone sheet with
     All zones (Pause, Mute, Unmute), Play on, Group zones and Device power, and the same volume card. The Shelf bar's zone
     and volume buttons turn Mallard brass. Every screen size, the web page and Mallard.
     Done: the web Shelf draws the remote's own markup and rules (public/zone-picker.css, moved out of style.css, and
     zone-views.js, which now also answers All zones for both pages; lib/zonepicker.test.js holds the two pages to one
     shape); Mallard's Shelf bar uses the mini player's PlayOnMenu and volume sheet. *On dev (testing).*

239. **The web page: one state fetch per tap, and an older answer never repaints a tap** (owner, 5 Dec: "Fix the other
     race conditions too"; found looking over the code after item 223). Play/pause on the web page asked for the zone's
     state twice (its own refresh, then play-watch.js's), and seek did the same; two answers in flight could come back in
     either order, and the older one drew the button back for a moment. Now a tap asks once (play-watch.js), and an
     answer older than the newest ask is dropped. On the Shelf, a poll already out when play/pause is tapped answered
     with the zone from before the tap and flipped the button back; such a poll is now dropped. On a real Lyrion 9.2:
     state fetches in the 1.1 s after a tap 2 before, 1 now; on the Shelf (a poll held across the tap) the button went
     Play → Pause → Play before, and stays Play now. *On dev (testing).*

237. **Mallard: a room chosen just after This phone wins; the phone never plays anyway** (owner, 5 Dec: "Fix the other race
     conditions too"; found looking over the code after item 223). At home, choosing This phone says hello to Lyrion
     on a worker thread; choosing a room says goodbye. The goodbye looked for the phone's player at once — and while the
     hello was still out there was none yet, so it did nothing; the hello, answered, then started the phone's player
     and its sound though a room had been chosen. Now each choice only says what is wanted, and the steps toward it run
     in order on the one worker thread (core `HereSwitch`): a hello answered after a room was chosen is said goodbye to
     at once and never played. New core HereSwitchTest (5; the late hello's case failing without the check).
     *On dev (testing).*

236. **The web page's queue is drawn once, whatever order its loads come back in** (owner, 5 Dec: "Fix the other race
     conditions too"; found looking over the code after item 223). Each load of the queue (opening the Queue tab, a
     move, Play from here) cleared the list, asked the server and drew what came back. Two loads at once both drew:
     every track twice, two "Now playing" dividers, and the ticks and grab pads put on twice. Now each load has its
     number and only the newest draws (an older one's error doesn't overwrite it either). On a real Lyrion 9.2 (the first
     load's answer held 1.5 s, a second load 0.2 s after it): 4 rows and 2 dividers for a 2-track queue before; 2 and 1
     now. *On dev (testing).*

235. **The web page polls once, however often it is hidden and shown** (owner, 5 Dec: "Fix the other race conditions
     too"; found looking over the code after item 223). The mini player asks for the zone's state every 2 s while
     playing, stopping while the page is hidden. Shown again while a poll was still out, the page began a new round of
     polling and the old round, once its answer came, went on too: two rounds, three after the next quick hide and
     show, each asking Lyrion every 2 s. Now each round has its number and only the newest goes on. On a real Lyrion
     9.2 (each answer held 0.8 s, three quick hides and shows): 12 asks in 12 s before, 4 now. *On dev (testing).*

244. **Mallard: coming back on screen asks each thing once, not over and over** (owner, 6 Dec, from the server log of
     1.6.67t21). Brought back on screen, Android briefly reports none → off screen → home → on screen within 300 ms, and
     each part of the app that looks again on that asked for itself: /status four times (the reach banner, offline mode,
     the way home or away, the menu) and /library/albums six times at once, every ask on Lyrion's one thread. Now a read
     of an address already on its way waits for that read and is given its answer (core `SharedReads`, in
     ServerClient.getJson; nothing is kept once it lands, so the next read asks again). New core SharedReadsTest (4; the
     two "asked once" cases failing with sharing off). *On dev (testing).*

243. **Lyrion restarting: the library answers at once, from the rows kept on disk** (owner, 6 Dec, from the server log of
     1.6.67t21). Each time Lyrion started, the plugin's library index was read again from Lyrion's albums (11–15 s), and
     Mallard's Home asks for about 15 things at once: they waited 10–29.5 s behind the build, Mallard's requests timed
     out and it logged "[OFFLINE] a request missed". Now each build keeps the rows it read (Lyrion's own, before the
     edits, merges and versions, which are laid on fresh each time) in Lyrion's cache folder with Lyrion's last scan and
     album count (`IndexDisk.pm`, as the old server's index-cache.json). The first ask after a restart is answered from
     them at once; when the library moved while Lyrion was off, they answer while the new index is built behind them. An
     index made from them writes nothing back and starts nothing in the background (covers, labels, release dates wait
     for Lyrion's rows); a file that can't be read is not used. Not done: a "Lyrion is starting" status — with the rows
     kept, a restart no longer waits, so only the very first start (no file yet) still builds while screens wait.
     lms-plugin/test/index.t (+9; four failing on the old Index.pm). On a real Lyrion 9.2: eight answers (library,
     facets, two albums, stats, artists, random, search) the same, types included, from a fresh build and after a
     restart from disk (no build after it: the file was not written again). *On dev (testing).*

242. **The label search asks the Qobuz plugin, not Lyrion's album info four times** (owner, 6 Dec, from the server log of
     1.6.67t21: the Listen Later handler ran four times per Qobuz album, twice within 22 ms and again 2.5 s later). Not a
     race: the handler only builds its menu row and writes nothing. It was the plugin's label search (LabelScan.pm
     `_lyrion`): it asked Lyrion's album info, then its Qobuz section (Lyrion builds the whole menu again for that, every
     plugin's handler with it), then both once more 2.5 s later if no label was found — every ask on Lyrion's one thread.
     Now a Qobuz album's label is read from the Qobuz plugin's own album (`ById::qobuzLabel`, its API's getAlbum, as
     ById's covers): no album-info menu at all, and a Qobuz album with no label is believed. Lyrion's album info is asked
     only when Qobuz can't be (not enabled, no account, the album not found). The server's own label scan
     (lib/lmslabels.js) can't reach the Qobuz plugin's API and is unchanged. New lms-plugin/test/labelqobuz.t (7; four
     failing on the old way). *On dev (testing).*

241. **The plugin's library index read by a helper program, off Lyrion's thread** (owner, 6 Dec: "add the index helper
     as an item"). Lyrion runs on one thread; heavy work goes to separate programs (its own scanner, the transcoders).
     The plugin's index read every album row and its facts on that thread, a page at a time, after every scan: on a
     large library, minutes of steps between everything else Lyrion does. Now a helper program does that reading
     (`IndexHelper.pl`, started and watched by `IndexJob.pm`): Lyrion's own perl starts it, as Lyrion starts its scanner,
     on every platform (one quoted command line on Windows). It opens Lyrion's library database READ-ONLY (WAL: a reader
     never holds up the scanner's writes) and its persistent database for the plays. It makes the rows by the same SQL
     and rules as Lyrion's albums query (`AlbumRows.pm`: its join, its collation, the disc in the title, favorites_url,
     artwork, release types) and the facts by the same queries (`Facts.pm`, moved out of Library.pm). It writes them
     where item 243 keeps them. Lyrion's thread now only reads that file, lays the edits, merges and versions on, and
     swaps the index in; that last step is still on its thread, as one step. Wherever the program can't run (Lyrion not
     on its own perl, a database that isn't SQLite, the program failing or taking over 15 minutes), the rows are read on
     Lyrion's thread as before, and after a failure the program rests an hour. New lms-plugin/test/indexhelper.t (32,
     on a real SQLite stand-in of Lyrion's database in WAL mode: the rows as Lyrion's, the program run for real while a
     write is held open, failures, the starter). index.t +6 (helper rows used, its file kept, both fallbacks; failing
     on the old Index.pm). On a real Lyrion 9.2 the program ran inside it: its rows and facts are the same as the build on
     Lyrion's thread (as parsed JSON), and so are eight answers (library, facets, two albums, stats, artists, random,
     search). *On dev (testing).*

234. **The web page, on a zone switch: the old zone's late answer is never shown, and a tap never goes to it** (owner,
     5 Dec: "Fix the other race conditions too"; found looking over the code after item 223). The mini player and Now
     playing ask for the chosen zone's state every 2 s. A poll for the zone just left, answered after the switch,
     painted that zone's track over the new one; and until the new zone's state came in, Play/Pause, Next, Previous,
     seeking and the volume went to the zone just left (they named the zone last painted). Now an answer for a zone no
     longer chosen is dropped, and the transport acts only once the chosen zone's own state is in (a moment after the
     switch). On a real Lyrion 9.2 with the old zone's answer held back 3.5 s: before, its track came back over the new
     zone's and a tap paused the old zone; now neither, and a tap once the new zone shows plays it. *On dev (testing).*

233. **An album keeps its number from scan to scan, so a page opened earlier never acts on the album next to it**
     (owner, 5 Dec: "Fix the other race conditions too"; found looking over the code after item 223). Both apps name an
     album to the plugin by its OFFSET: an album page, a selection, a tag, an edit, a merge, Play, a track (offset and
     place). The offset was the album's place in Lyrion's list sorted by album, so an album added or gone (a scan, an
     online import of a Qobuz/TIDAL favourite) moved every offset after it: a page opened before that, then edited,
     merged, tagged or played, acted on THE ALBUM NEXT TO IT. Now each album keeps its offset from build to build and
     across restarts (Offsets.pm, the map in Lyrion's cache folder, mallard-offsets.json: title, artist and Lyrion's
     extid as Lyrion names them); an album new to the library gets a number never used before, and one gone and back
     (a scan part-way, a clear-and-rescan) gets its own again, so an old page's offset names the same album or none
     (404). The first build after the update keeps today's offsets, so nothing moves at the upgrade. (This replaces the
     plan to refuse a write made against an older index: nothing to refuse once the numbers hold.) The retired Docker
     server keeps its positional offsets. New lms-plugin/test/offsets.t (9; 6 failing without it). On a real Lyrion
     9.2: an album added before every other got the next number and all 18 kept theirs, through a rescan, its removal
     and a restart; added back, it had its own number again. *On dev (testing).*

232. **Labels' "already tried" list is added to, never written over** (owner, 5 Dec: "Fix the other race conditions
     too"; found looking over the code after item 223). The plugin's label scan (LabelScan.pm) keeps the albums it
     asked about and found nothing for (labels-tried: each rests 30 days before it is asked again). A scan read that
     list when it began and, minutes later, put its copy back whole: anything written meanwhile (a restore, a server's
     copy synced in) was lost, and those albums were asked about again at once. Now what a scan tried is ADDED to the
     list as it stands at the moment of writing (the later time kept for an album both hold, the expired ones let go,
     tried again on a write conflict). The server keeps its own tried list (lms-labels-tried.json) with one writer.
     New lms-plugin/test/labelstried.t (4; 1 failing before). *On dev (testing).*

231. **Covers are looked for in the newest library, never only the old one** (owner, 5 Dec: "Fix the other race conditions
     too"; found looking over the code after item 223). After each index build the plugin looks for covers for the
     albums that have none (ArtStore.pm sweep), one album at a time. A build that ended while a sweep still ran (a
     scan, an online import, an edit) asked for a sweep and was turned away: the running one went on over the OLD
     index's records, and an album new in that build waited for the build after it for its cover. Now a sweep asked
     for while one runs is kept; the running one stops at its next album and the newest records are swept. The
     server's sweep (lib/albumart.js) dropped one the same way and is mended the same way
     (lib/albumart.test.js, a case failing before). New lms-plugin/test/artsweep.t (6; 3 failing before). *On dev (testing).*

230. **Tailscale in Lyrion: one status poll, whatever restarts** (owner, 5 Dec: "Fix the other race conditions too";
     found looking over the code after item 223). Tailscale.pm asks its engine how it is every 5 s, a chain of timers
     begun when the engine starts. An engine started again (Restart, the watchdog's restart after 4 minutes unwell, or
     after it exited) began a new chain while the old engine's chain, its /status answer still on the way, went on
     against the new one: two polls every 5 s, three after the next restart, and so on, each also able to ask it to
     serve. Now an answer for an engine that has since been replaced goes no further, and only one poll ever waits.
     lib/tailscale.js clears its one timer at every poll already. New lms-plugin/test/tspoll.t (6; 3 failing before).
     *On dev (testing).*

228. **A track fetched again for the phone never shares the first download's file** (owner, 5 Dec: "Fix the other race
     conditions too"; found looking over the code after item 223). PhoneFiles.pm downloads a Qobuz/TIDAL track to
     "<file>.part" and makes its Opus as it arrives; when that making fails it fetches the track again, once. The
     first download could still be running then, and both wrote "<file>.part": the second deleted the first's file at
     its start, and when the first ended it judged the SECOND's half-written bytes, threw them away as "not whole" (or
     kept them as the track) and cleared the second's "growing" entry, so the phone's answer, read from it, was cut.
     Now each download writes a file of its own ("<file>.<n>.part"), only the download that still owns the growing entry
     clears it, and the parts a restart left behind are deleted at start. phonefiles.t (4 new; 3 failing before).
     *On dev (testing).*

229. **A relayed track's waiters are each answered in time; a stall answers them at once** (owner, 5 Dec: "Fix the
     other race conditions too"; found looking over the code after item 223). Relay.pm `whole()` waits for a track the
     phone fetches to be all here (/phone/track, 60 s), each caller with a deadline. The deadlines were timers keyed by
     the track, so the first caller's answer (its time running out) killed every other caller's deadline: one whose
     track never came then waited for good. And a stream that brought nothing (the stall, after 6 s) was let go without
     marking the track done, so whoever waited for it, its Opus made from it included, waited for the deadline, or for
     good. Now each caller's deadline is its own timer, and a stall marks the track failed and answers everyone at once,
     as a stream Lyrion closed with no audio already did. lib/relayplayer.js does both already (a per-promise timeout;
     its stall ends the socket, whose close says failed): the Perl now behaves as it does. New
     lms-plugin/test/relaywhole.t (9; 4 failing before). *On dev (testing).*

227. **One keep-ahead chain per phone: a new ask stops the old one** (owner, 5 Dec: "Fix the other race conditions
     too"; found looking over the code after item 223). PhoneFiles.pm keeps the phone's next tracks made (Opus, or the
     file) one at a time; each ask from the phone (`/api/phone/ahead`, every queue change) was meant to supersede the
     chain before it by its generation. But each ask made a NEW want record, and the older chain compared its generation
     with its own old record, which nothing moved again: every chain ran to its end. A phone skipping through a queue
     had Lyrion making Opus of tracks no longer ahead, several at once, on a small server. Now the player's one want is
     changed in place, so the older chain sees the newer generation and stops; a want let go (unused for WANT_FOR) ends
     its chain too. phonefiles.t (5 new, 3 failing before). *On dev (testing).*

225. **Random album radio queues one album at a time, however long the library index takes** (owner, 5 Dec: "Fix the
     other race conditions too"; found looking over the code after item 223). Radio.pm looks at each radio player every
     3 s and, when its queue is on its last track, waits for the library index and queues a random album. It held the
     player (4 s) only once the index answered. While the index was being built (after a scan or a restart, minutes on a
     big library), every look waited again, and when the build ended each of them queued an album: five looks, five
     albums. Now a player whose look is waiting for the index is skipped until that look is answered (`%waiting`). New
     lms-plugin/test/radio.t (6; 3 failing before). *On dev (testing).*

226. **A change made while the library index is being built is answered by a build that saw it; a bad row never leaves
     it building for good** (owner, 5 Dec: "Fix the other race conditions too"; found looking over the code after item
     223). Index.pm built in steps, reading Lyrion's albums a page at a time. A write here (an edit, a merge, Reindex)
     while a build ran joined that build's waiters and was answered by it: Lyrion's rows read before the write, so the
     one who made the change could see the old library, and the build recorded a signature from before it. And a row
     that failed to read (Rows::albumRecord dies outside any eval) ended the step with the build still marked running:
     every later screen that had to wait for a build waited for good. Now every write here counts (`$gen`): a build
     answers only those who waited for a write it started after, and another build starts at once for the rest; a step
     that dies ends the build as a failure, logged, with every waiter answered from the index there was. New
     lms-plugin/test/index.t (10, 6 failing before; Lyrion's timers and routes run in an eval, so does the test). On a
     real Lyrion 9.2: an edit made straight after a Reindex comes back with the edit. *On dev (testing).*

240. **The relay test waits for what it checks** (found while making items 223 and 224: `npm run check` failed twice on
     "started: STMs, then the held DSCO, then STMd" and passed when run again). lib/relayplayer.test.js slept a fixed
     50 to 600 ms after each frame and then looked; on a busy machine the relay had not answered yet. Each check that
     waits for something to arrive now waits until it has (`until`, every 10 ms, 3 s at most); the check itself is
     unchanged, and the waits that prove nothing came (LMS's volume) stay fixed. With every core busy: 6 of 8 runs
     failed before, none of 8 after. *On dev (testing).*

224. **Every timer of the plugin waits out Lyrion's own work** (owner, 5 Dec: "Fix the other race conditions too, one
     item each"; found looking over the code after item 223). Item 223 kept the tag views out of main::idleStreams, the
     one pass of Lyrion's loop it runs from inside a long statement (a view's fill, a scan's step, an albums query's
     fetch). Every other timer of ours fired there too, on the same database connection, with nothing served: the play
     detector (Plays, every few seconds over every player), Radio's tick, the index's build steps, the play counts
     written back to Lyrion (LyrionPlays: an UPDATE, the likeliest "database table is locked" of the user's log), the
     labels' hourly look, Smart Picks' clock, release dates, the online rescan's looks, Listen Later's covers, backups,
     clearing leftovers, the file tags' read and the phones' sweep. Each now opens with `Nested::later` (it now carries
     the timer's arguments too, for OnlineRescan `_retry`): inside Lyrion's work it comes back half a second later, on a
     fresh timer. A moment's deadline (an answer's time-out, a ping) is left as it was. New lms-plugin/test/nested.t:
     later() itself, then each timer, 46 cases, 32 failing without the guards. On a real Lyrion 9.2: the plugin loads,
     the index is rebuilt after a rescan, worst JSON-RPC answer 13 ms through it. *On dev (testing).*

223. **Tags as Lyrion's library views froze Lyrion: in small steps now, never inside Lyrion's own work** (a user's
     report, 5 Dec, Mallard 1.6.66: 4,142 tags, "Registering library view" 4,143 times in 65 s after every start, the web
     page and JSON-RPC answering nothing, CPU at 100%; owner: "see what might cause a race condition"). Lyrion is one
     thread. LyrionViews registered every view in one loop and filled each again (Lyrion's `rebuild`) at every start and
     after every scan. A fill's SQLite progress handler runs Lyrion's loop once (main::idleStreams): it serves only the
     players' streams, while every timer that is due fires, ours too. So the next minute's look ran a SECOND sync inside
     the first. A view whose albums had moved meanwhile was taken away and given again: the report's "Mr. E's Beautiful
     Blues", 3 s apart. Reproduced on a real Lyrion 9.2 with 3,000 file tags (ROONALBUMTAG): JSON-RPC stalled 14.4 s at
     the first start and 11.6 s at every restart. Now (LyrionViews.pm `changes`, `_step`): a view is filled only when
     its TRACKS differ, from Lyrion's own table after a restart (a digest of library_track) or from this run's after a scan
     (once the index is built from it). Lyrion fills a view that has no rows as it registers it. A changed view is changed
     where it is, never taken away and given again. The work is done 50 ms at a time, 0.2 s apart, given up while Lyrion
     scans, and never run from inside Lyrion's own work (new `Nested.pm`: `nested()` finds main::idleStreams on the
     stack, `later()` comes back). Views left from before a restart lose their rows (`mallard-views.json`). A tag past
     Latin-1 (Cyrillic) gets an id Lyrion can take: Lyrion keys a view by md5_hex(id), which dies on such characters, so
     those tags never became views. On the same Lyrion: worst JSON-RPC answer 16 ms at a restart, 86 ms while 3,000
     views were dropped and 3,000 made, 98 ms through a rescan. A sandbox-only probe plugin showed `nested()` true from
     a timer fired inside idleStreams and inside SQLite's progress handler. lyrionviews.t (42). *On dev (testing).*

222. **Split Screen Mode in landscape only** (owner, 5 Dec: "If split mode is turned on, this is for landscape only, for
     portrait it automatically switches to the single screen UI"). Item 218 split an opened fold upright (nearly square)
     and any computer window 1000 across, whatever its shape. Now the screen must be wider than tall (core
     `SplitScreen.kind` = split-layout.js `kind`: h < 500 or w ≤ h is NONE, then tablet/desktop from 1000 across, fold from
     600 up to 4:3); turned upright, the ordinary page comes back by itself and the switch stays on for turning back. So a
     Pixel Pro Fold opened upright (791 × 820) is one screen, and splits held sideways (820 × 791). The words say so in both
     apps (NOTE, NOTE_PHONE, INFO; index.html's row). SplitScreenTest's table (lib/splitlayout.test.js runs it on the
     web's copy) gains the upright iPad, the portrait computer window and the fold turned sideways. *On dev (testing).*

221. **Coming home: the trip's queue is This phone's, and a playing zone is named** (owner, 5 Dec: "Going from mobile data
     to WiFi was odd. The queue didn't transfer but the phone showed the queue from before the transfer … Does the phone
     zone have two queue systems"). It has: away, the phone's own list (OwnList); at home, Lyrion's queue for This phone's
     player, which still held what it had before the trip. And the home zone (Stop Transfer Zone Playing off) was still
     playing, so it was left to it, silently. Now, owner's choice ("Leave it, keep the queue on This phone"): a zone playing
     is still left alone, but the phone says so ("DietPi-Squeezelite is playing, so your queue stayed on This phone.", core
     Handover.stayed from the plugin's 409 words), and WHETHER OR NOT a zone took it the trip's list becomes This phone's own
     queue at home, not playing (phone/give `here`, ApiPhoneHand.pm: the asker's own player, whatever the switches; core
     Handover.here; HomeAway.arrive, before PhoneZone.goHome says goodbye). Default Home Zone's note: "If that zone is
     playing, the queue stays on This phone." phonehand.t, HandoverTest; on a real Lyrion 9.2. *On dev (testing).*
220. **Audio Devices on one screen; a Mallard device at home is a zone for the handover** (owner, 5 Dec: "tweak the notes
     layout so all remains on the same screen without needing to scroll. Also it doesn't show my FiiO R7, running the
     Android app"). Each switch's note is one line on a phone (core Handover.WORDS = transfer-prefs.js, HandoverTest holds
     58 characters at most) and the pane's two dividers 12 over and under, not 18, so the zones and the handover fit
     without scrolling. A Mallard device kept at home (the owner's FiiO R7) was left out as "a phone": now it is a zone like
     any other — the last zone that played (Transfer.pm: Lyrion's news of it, but never while that phone is away, Phones.pm
     `away`: it said hello over the tailnet) and a Default Home Zone choice (core homeChoices: every zone but THIS phone's
     own player; the web page lists them all) — while a phone never takes from or gives to its own player (fromZone/homeZone
     `self`). The version the FiiO runs doesn't matter. lms-plugin/test/phonehand.t. *On dev (testing).*
219. **Leaving home hands the queue over, NOT PLAYING; the handover set from Audio Devices** (owner, 5 Dec: "As soon as I
     lost my home's WiFi … the music that was playing transferred to my phone zone … and started playing immediately.
     That's wrong behaviour. Transferring the queue is correct, but not playing"). Under the zones in Settings → Audio
     Devices, both apps (web transfer-prefs.js, Mallard SettingsTransfer.kt; words in core Handover.WORDS, held by
     lib/transferwords.test.js), the plugin's switches (/api/settings/transfer, Transfer.pm): **Transfer Queue (last
     playing zone)** (on) — leaving home the phone takes the queue of the LAST ZONE THAT PLAYED (Lyrion's own news of a
     player playing, never a phone's), playing or not, and holds it ready (OwnList prepares, never plays a handed list);
     **Stop Transfer Zone Playing** (off) — yes: that zone stopped and its queue cleared once the phone has it, no: it plays
     on with its queue (it used to be paused); **Away from Home Transfer Queue** (on) — home again, a list taken or played
     on this trip (never one left from before) goes to the **Default Home Zone** (the last playing zone, or a chosen one),
     waiting for Play; the phone stops and keeps its list and place. A home zone playing something then is left to it.
     lms-plugin/test/phonehand.t, HandoverTest. *On dev (testing).*
218. **Split Screen Mode: search and build the queue on one screen** (owner, 5 Dec: "the Searching and building the Music
     Queue on one Screen", as Lyrion's own web control does). Settings → Appearance → Split Screen Mode, off, saved on the
     device (web `musicd-split`, Mallard Store.split): the page AS ON A PHONE on the left without its mini player, a hairline,
     and Now playing with its Queue tab on the right, always there. Where (core SplitScreen = public/split-layout.js,
     lib/splitlayout.test.js runs SplitScreenTest's table): an opened FOLD (nearly square, 600 to 999 across; a Pixel Pro
     Fold's inner screen is about 690 to 790) half and half; a TABLET held sideways (1000 across or more) a phone's width,
     430, on the left; a COMPUTER (the web, a mouse) 430 until the hairline is dragged (360 at least, 400 left for Now
     playing); anything else, a tablet upright too, the ordinary page. On a phone the row is greyed out, with a note. The
     web's left side is the page itself in a frame (split-screen.js: `?split=left`, screen.* made the frame's own so it is a
     phone to itself); the right is the page's own Now playing, pinned (Escape and Back never close it), an album or an
     artist opened from it opens on the left, a zone chosen on either side is both's, and a change of what plays makes both
     look at once. Mallard draws it natively (SplitShell.kt): the screens on the left given a phone's width (the phone's
     album page, never the three columns), NowPlayingScreen as a pane on the right. On a real Lyrion 9.2: tablet, fold,
     computer (dragged), phone (greyed out), the album link, the Queue tab, the switch from either side. *On dev (testing).*
217. **Settings' "Wall display" is "Wall Display & Shelf"** (owner, 5 Dec: "Rename Wall Display settings to Walls Display &
     Shelf. Correct the note under it also"). The pane holds both the wall display and the Shelf's switch, so its row and
     its heading say so in both apps (index.html's settings-nav and pane head; Mallard core Settings.kt HOME and
     SettingsMallard.kt), the note under it "Always-on now playing screen & the album Shelf". *On dev (testing).*
216. **Genres on the Shelf's spines; the foot a little clear of the shelf** (owner, 5 Dec: "for the shelf, I want genres
     to show on the spines of the albums on the shelf. It would be at the bottom where quality and date is shown. Also
     leave a slightly bigger gap from the bottom to the last digit in the date. A little too close to the bottom"). Each
     spine's foot reads, down, the genre, the format, the year (and the catalogue number): ONE genre, the first the server
     lists for the album (the library's commonest of its genres), cut short at nine ems before it crowds the names
     (web shelf-faces.js spineGenre + .sp-gn; Mallard core ShelfLibrary.spineGenre, ShelfFaces.kt; lib/shelfspine.test.js
     and ShelfTest hold one table). The spine's bottom padding is 16% of its width, not 6%, in both apps. *On dev (testing).*
215. **Web Now playing in landscape: the cover left, the rest right** (owner, 5 Dec: "For tablets and desktop webpages in
     landscape this must show the albums cover to the left and the albums details, transport buttons and progress bar
     to the right"). public/np-landscape.css: wider than 5:4 and 768 across (an iPad turned, a desktop window) the Now
     playing tab is two columns under the centred tabs, the cover against the gap at the left and the names, quality,
     progress, transport and the zone/volume row held to 460 at the right; an upright tablet and every phone keep the one
     column, and the Queue tab is as it was. Measured on the sandbox's Lyrion at 1180 × 820, 1440 × 900, 820 × 1180 and
     393 × 852. *On dev (testing).*
214. **The web's zone picker groups zones and switches power; Group and Power open IN the picker, both apps** (owner, 5 Dec:
     "I notice for webpage zone selector that grouping is missing from both now playing screen and mini transport bar. I
     must have this function for webpage"; "I want the zone grouper and power selectors to match the style of the zone
     selector. They popup in the same position as the selector. Tap group zone and the zone selector changes to the group
     zone popup. Same for power popup. Make the background less translucent (darker). Make the buttons on all three more
     inline with the mallard theme"). Both web pickers (Now playing's and the mini player's) gain Group zones and Device
     power under Play on (public/zone-views.js + .css); a tap turns the picker into that view in the same place, with Back,
     Cancel / Apply or Done, and the picker comes back on its next opening. Mallard's PlayOnMenu does the same in its one
     menu (ZoneViews.kt; the two sheets are gone). The picker's ground is darker (the page's ground at .97) and its
     buttons Mallard's: the raised ground, a brass edge, brass glyphs; ticked rows and lit power buttons solid brass.
     FIXED ON THE WAY: the plugin's "sync with" (ApiPlayers.pm `_sync`) asked the player itself to sync, which in Lyrion
     makes the OTHER player join it — so Mallard's Group Apply grouped the wrong way round (the room stopped, the other
     took its list). Now the named room asks, as the server always did (lms-plugin/test/transferzone.t). *On dev (testing).*
213. **Mallard won't install on a Fire TV Stick** (owner, 5 Dec: "I tried to sideload install mallard app on a fire TV
     stick … it failed to install. Why. Can it be installed and if so fix it"). The APK's native code (the Opus decoder,
     the USB DAC driver, the Tailscale engine) was built for 64-bit ARM alone, and Fire TV Sticks run 32-bit apps only
     (armeabi-v7a; Amazon's specs, AFTVnews' list): Android refuses an APK with nothing for the device's ABI. The Opus
     decoder and the USB driver are now built for both (build.gradle.kts abiFilters), and mallard.yml fails a build whose
     APK lacks either one's libraries (lib/mallardabi.test.js). The phone's Tailscale engine stays arm64's — Go builds
     android/arm only through the NDK's linker, and a TV never goes away from home — and Settings → Away from home says
     "it needs a 64-bit phone" there. Mallard still needs Android 8.0 (Fire OS 7 or 8); a stick still on Fire OS 6 can't
     take it. *On dev (testing).*

212. **The share card's genres under the artist** (owner, 5 Dec: "As sub genres are being added to the share card and
     just the primary genre let's place it under the artist name as it looks silly on its own"; item 204 had put one row
     of chips under the cover). The chips are now part of the words' block, 24 under the artist and centred with it
     against the cover, from the words' left edge; a chip that doesn't fit starts a second row, two rows at most, never
     into the duck tile's column (484 wide). The review starts straight under the cover, genres or none
     (sharecard-layout.js = core ShareCard.kt CardLayout, `Chip.y`; lib/sharecard.test.js = ShareCardTest). Rendered in
     Chromium: one genre, four in two rows, a four-line title with chips at its foot beside the duck. *On dev (testing).*

211. **Test builds count one up; the plugin's are tN, not release numbers** (owner, 5 Dec: "Slow down on the txxx for test
     builds. Each test build should increase by 1. Ideally test builds of the plugin should have a tx so we aren't burning
     through release numbers"). Mallard's N was the workflow's RUN NUMBER, used up by every work-branch push, pull request
     and cancelled run (t888 → t892 for one merge); it is now one up from the published mallard-test build's code
     (`.github/mallard-test-number.sh`, lib/testbuilds.test.js), mallardBase 13 so the next is 0.7.5-t1, and a work
     branch's pushes no longer run the build beside its pull request. The plugin's version was raised with every change
     (1.6.65 …), because Lyrion reads nothing after a "-"; but Lyrion (Slim::Utils::Versions) DOES order a "tN" welded to
     the last number — 1.6.66t3 below 1.6.66, above 1.6.65, in N's order, each asked of a real Lyrion 9.2. install.xml now
     holds the NEXT release's version (1.6.66), raised only once a release is out, and each changed plugin goes to the
     test channel as 1.6.66t1, t2 … (tools/helper-pack.js `testBuild` writes it into the zip's install.xml and Plugin.pm,
     its files dated apart so Lyrion re-reads strings; lib/lmshelper.js `lyrionOrder`; lib/lmshelper.test.js). A real
     Lyrion 9.2 loads 1.6.66t1 and says it (`mallard version`). *On dev (testing).*

210. **Clear doesn't take a removed service's albums out** (owner, 5 Dec: "28 TIDAL albums are still in Lyrion's
     library … Clear doesn't work"; the log: three Clears, each 200 in ~10 s — the index rebuild — and nothing gone).
     Item 159's Clear removed the service's TRACKS with Lyrion's own Scanner::Local::deleted, counting on it to drop each
     album left with none. It does that only for a track it still knows as audio (isSong by the row's content type); with
     the plugin gone its tracks may not be, and its other branch deletes the row alone — so the first Clear left the
     albums with no tracks, and every Clear after started from the tracks and found none. Clear now also asks Lyrion's own
     Album->rescan and Contributor->rescan for the service's albums and artists (extid tidal:/wimp:, qobuz:, as Lyrion's
     importer counts them), which remove each one left with no track, and takes tracks by extid too (Leftovers.pm
     `idsSql`; lms-plugin/test/leftovers.t, with the owner's case: 28 albums and no tracks). Its diagnostic log says what
     it found and removed. On a real Lyrion 9.2: 28 TIDAL albums with 3 tracks of an unknown type — the old Clear took the
     tracks and left the 28; the new one took all 28 and the artist and nothing else, and a track known only by its extid.
     *On dev (testing).*

209. **Now playing's and the share card's service mark at the album page's size** (owner, 5 Dec: "Reduce the size of
     the streaming service logo on the now playing screen and share card. Use the size of the service logo thats used in
     the wrong location on an album view screen."). Both wore it in a tile's proportion (22 of 120: 0.183); both now wear
     the album page's (item 206, core `CoverMark.PAGE_*`: 28 of 275, 8 in — 0.102 and 0.029): web cover-mark.css's Now
     playing rule, Mallard `ServiceMark(page = true)` on NowPlayingScreen, and the card's 47 chip 14 in, a 27 glyph, 13
     round of its 464 cover (sharecard-layout.js = ShareCard.kt CardLayout; lib/sharecard.test.js = ShareCardTest,
     CoverMarkTest holds them to PAGE_*). The mini player and the bookmark tiles keep a tile's proportion. On a real
     Lyrion 9.2: Now playing's mark 0.102 of the cover, 0.029 in, on phone, tablet and desktop; the card rendered.
     *On dev (testing).*

208. **The Album of the Day wears its service's mark** (owner, 5 Dec: "The album of the day must also display the
     streaming service logo if it is one."). Both apps draw the day's album as the Library's tile, which wears the mark
     by its `source` — but neither answer carried it (`/api/home/album-of-the-day`: ApiBrowse.pm `_aotd`, index.js).
     Both send `source` now (lib/albummark.test.js). On a real Lyrion 9.2 the plugin's answer carries it.
     *On dev (testing).*

207. **Home's Smart Picks tiles the size of the other rows'** (owner, 5 Dec: "The smart picks carousel, album tiles are
     not the same size as other carousel tiles. Reduce smart pick tiles to match."). Both apps drew a Home pick 156 wide
     against the other carousels' 144 (hifi.css `.home-carousel .pick-card`, which also overflowed the carousel's 144
     column; Mallard `PickCardHome`); both are 144 × the tile size now (lib/tablet.test.js holds each to its app's other
     tiles). On a real Lyrion 9.2: phone and tablet, a pick 144 beside a 144 album. *On dev (testing).*

206. **An album page's service logo at the top right, and on albums only in a service** (owner, 5 Dec: "Album view
     screens, the streaming service logo must be in the top right corner to match everywhere else. If it was set to show
     a pitchfork score there, remove that function."; "albums not in my library (added as a service favourite) do not
     show a service logo. They must."). Mallard's album page badge was at the cover's bottom left (28 on the phone's ~275
     sleeve); it is now at the top right in that proportion (core `CoverMark.PAGE_*`: 28, 8 in, a 16 glyph, 8 round of
     275 — `ServiceMark(page = true)`), and the web's album page, which wore none, wears the same (cover-mark.css,
     album-page.js `__albumOpening`). No album view put a Pitchfork score on its cover (it is About's), so nothing went.
     A plugin's album, not in the library, wears its service's mark — on its album page (Mallard `AppAlbumPage` Sleeve,
     the web through `album.app`) and on its tiles in the plugin's screens (`AppAlbumTile`, Home's ListenBrainz rows,
     apps-browser.js), the service by its row (core `AppRow.source` = source-badge.js `__rowSource`, one table:
     lib/albummark.test.js, CoverMarkTest); a tile's ⋯ moves to the cover's bottom right. On a real Lyrion 9.2: phone and
     tablet, 0.102 of the cover, 0.029 in from the top right; a file of the library none. *On dev (testing).*

204. **The share card: the duck in its corner, the genres above the review** (owner, 5 Dec: "Correct the placement of
     the logo to the bottom right corner for all of them", "the genre to be above the review"; 4 Dec: "genres need to be
     increased in text size a bit, perhaps with a translucent rectangle behind them … keeping on one line"). The genres
     are one row of chips (30, on a 50 translucent chip) under the cover and over the review's hairline, from the cover's
     left edge, ending at the first that doesn't fit before the duck's column; the duck tile is the card's bottom-right
     corner on every card, and a review's last line ends 24 above it (the source line beside it). sharecard-layout.js =
     ShareCard.kt CardLayout (`chips`, `logoX/logoY`), lib/sharecard.test.js = ShareCardTest, the same cases.
     *On dev (testing).*

203. **Home's bookmark tiles are a 2 × 2 of their first four** (owner, 4 Dec: "Bookmark carousel tiles should actually be
     showing the first 4 albums, tracks or artists pictures on the tiles in a grid"). A bookmark is a Library view, so its
     pictures are albums: the first four of its view with a cover, asked as the Bookmarks screen's 2 × 2 is (web
     home-bookmarks.js `art`, drawn by buildAlbumTile's mosaic, always 2 × 2 on these tiles — `.home-bookmark-tile`;
     Mallard HomeRows `BookmarkTile.covers` = markCovers, AlbumTile's `mosaic` → `TileMosaic` in the tile's own sleeve,
     2 apart as the page's). One alone fills the tile; a missing one leaves its cell to the sleeve. lib/homebookmarks.test.js
     runs home-bookmarks.js over a stand-in page. On a real Lyrion 9.2, phone and tablet: four, three and one cover laid
     out as said. *On dev (testing).*

200. **Reviews and biographies name their real source** (owner, 4 Dec, from Lyrion's developer: "the current attribution
     lines on album reviews and artist reviews saying they are from MAI isn't right it should be the actual source of the
     material … Under Wiki licence this needs to read as per the 1st image [Material: "(Source: Wikipedia)"]. For all but
     the share card, show both. For the share card show what's in the 1st image only"). The Music & Artist Information
     plugin says where its words are from only in its web answer, so both the server (lib/albuminfo.js) and the plugin
     (ApiExtras.pm, ApiArtistInfo.pm) now ask it with `html:1`, as Material does, and read that answer with one rule
     (lib/maisource.js = MaiSource.pm): its last "(Source: X)" line (translated words, either colon) is taken out and X is
     the source, with its page from the plugin's "More online sources" list; a Last.fm biography is Last.fm's by its own
     "Read more on Last.fm" link, which stays in the text; the list and the style sheet link are dropped; a paragraph's
     end stays a paragraph. A file beside the music or a generated biography says no source and shows none. The answers
     carry it (`descriptionOrigin`/`descriptionOriginUrl`, a bio's `origin`/`originUrl`, the wall's review and bios);
     words kept before this are asked again. Every screen shows "(Source: Wikipedia)" over the plugin's own line (web
     album About, artist page, album page's artist bio, the Shelf, the wall display; Mallard's About, wide album page and
     artist page: core `Credits.line`, `Review.attribution`, `ArtistBio.credit`); the share card shows "(Source:
     Wikipedia)" alone, or nothing. lib/maisource.test.js (cases shaped as the plugin's own code writes them, the Perl
     held to them, both apps' words), ShareCardTest / AlbumExtrasTest, lib/sharecardprefs.test.js. *On dev (testing).*

201. **The share card wears the service's mark; no Pitchfork score** (owner, 4 Dec: "the share card needs to show the
     source logo of the music being played. So like album tiles in album grids show the Qobuz Q and Tidal logos on the
     album art, top right corner. I do not want the Pitchfork review score to show anymore"). Both layout copies
     (sharecard-layout.js = core CardLayout) place a chip at the cover's top right in a tile's proportion (Mallard's
     TileSource, 22 on a ~120 cover, at the card's 464: an 85 chip 23 in, a 50 glyph, 23 round), drawn by sharecard.js
     (the tiles' own paths) and ShareCardPainter.kt (src_qobuz / src_tidal); the score and Best New Music are gone from
     both. The service: what the screen says — Now playing's track by its address (`now_playing.source`, lib/zonesview.js
     trackSource = Zones.pm: qobuz://, tidal:// or wimp://), the album page's album's `source` — else /api/album/extras'
     new `source` (the library record's). lib/sharecard.test.js / ShareCardTest.kt, lib/sharecardprefs.test.js, parity in
     lib/plugin-parity-queue.test.js. On a real Lyrion 9.2: a file's card has no mark, Qobuz's and TIDAL's do, the screen's
     TIDAL wins over the extras' Qobuz, and a score in the answer draws nothing. *On dev (testing).*

199. **Genres on the share card** (owner, 4 Dec: "optional and added to the appearance settings under review on the
     share card … A max of 4 genres … Main genre first, followed by a max of three sub genres … centred to the centre line
     … must not extend past the left edge … keep that same distance from the edge on the left to the right … the bottom
     of the share card extends down to accommodate the genre line. Spacing above and below will be equal … The current
     items on the share card do not move"). A second switch beside the review's, off by default: /api/settings/share-card
     {review, genres} (lib/sharecardprefs.js = ApiSettings.pm), and /api/album/extras sends the album's first four genres
     (`genres`, main first — lib/albumgenres.js genresOf = AlbumGenres.pm) with `card.genres`. Both layout copies
     (sharecard-layout.js = core CardLayout) place everything in the card as it was (`baseH`), then the line: 28px Manrope
     600, the genres joined with " · ", the last dropped until it fits the 1088 between the 56px margins (a main genre
     too wide alone cut with "…"), centred, 56 under the lowest item and 56 above the new foot; the duck tile stays where
     it was. lib/sharecard.test.js and ShareCardTest.kt run the same cases. Web: share-card-prefs.js #share-card-genres;
     Mallard: AppearancePane. On a real Lyrion 9.2 the card grew 600 → 676, the top unchanged pixel for pixel but for the
     line, the widest line drawn from x 59 to 1139 centred on 600. *On dev (testing).*

198. **The Queue's numbers in one column** (owner, 4 Dec, after item 196: "The play indicator is showing but pushes the
     track number to the left … Align all track numbers to the track being played. Move the track name details over
     slightly as room for double digits is needed. Keep spacing between album art, track number, playing indicator and
     track name/details the same"). Item 196 moved the playing row's number 16 left to fit the disc. Now every row, in
     both apps, has the same places: 14 from the cover, the number right-aligned in two figures' width (20), 8, the
     disc's 14 (the disc only on the track playing), 8, the name (web style.css .q-num, a row without a number keeps its
     box; Mallard QueueParts QueueRow). The names moved 14 over. lib/nowdisc.test.js holds both apps' measures. On a
     real Lyrion 9.2 at 393×852, 1024×1366, 1280×800 and 1366×1024: every number ends at one x (1, 8, 10, 12 alike),
     the disc 8 after it, every name 8 after the disc, the lengths in line. *On dev (testing).*

197. **The web's Appearance is Mallard's; the Mallard theme the only one** (owner, 4 Dec: "The mobile app has the 1st
     images appearance settings options … Webpage versions on all screen types must have the same options and page
     layout. Remove all themes from the webpage screens for all screen types and apply the mallard theme as default.
     Once it is applied as default, and the others removed their is no need to display the mallard theme"). The web
     pane had the Theme list, "Show sample rate on artwork", Under album tiles and the share card's review. It now has
     Mallard's rows in Mallard's order and words (lib/uiprefs.test.js reads them from SettingsMallard.kt and
     SetupSettings.kt): Album & artist text, Grid screen title, Menu & Home Screen text, Grid layout, Tile size
     (public/ui-prefs.js + .css: zooms, and the columns of WallPrefs.cols, or one row per album; saved on the device),
     Under album tiles, Opening animation (public/splash.js over splash-plan.js = core SplashPlan, SplashPlanTest's cases
     in lib/splashplan.test.js, the pieces in public/splash written by make-icons.py --splash), "Saved on this device
     only.", a line, then Review on the share card. The theme picker, its THEMES table and the sample-rate switch are
     gone; app.js always applies Mallard (hifi dark), whatever an install chose before. On a real Lyrion 9.2 at 393×852,
     1024×1366 and 1280×800: every label level with its control, 2 columns / 6, 10, 18 at −50% / List, text and menu
     sizes, kept on reload, the animation as Mallard's and off when switched off, no page errors. *On dev (testing).*

196. **The disc on the track playing, everywhere; the Queue's ✕ gone and its times in line** (owner, 4 Dec: "The mobile
     app has an animated indicator that indicates which track is playing on an album … Ensure this indicator is enabled
     for all screen types, all album view types … Add the same indicator to the queue screens on all screen types …
     Between the track number and track name. … Webpage queue screens … have a X on the right of each track. I don't want
     these there … All track times are to be in line. All webpages on all screen types and the mobile app"). The web had
     no disc at all; public/now-disc.js (+ .css) draws Mallard's (14, brass, turning while the room plays; app.js's poll
     hands each answer to `__zoneNow`, a redrawn list is seen by a MutationObserver): on the album page's row (every view:
     library, service, plugin, works and movements, a movement found by its own name kept as `data-name`) found by names
     as Mallard finds it (core NowTrack = `__nowRow`, lib/nowdisc.test.js = NowTrackTest), placed where Mallard's sits;
     and on the Queue's playing row, its number moved 16 left to make room. Mallard: NowDisc.kt, now also on a plugin or
     service album page (AppAlbumTracks, the room as the screen under it follows it: `keptRoom`) and the Queue's playing
     row (QueueParts). The web's per-row ✕ is gone (Mallard never had it). The playing row has no tick or grab pad, so its
     length sat further right: both apps keep their places (web `.q-blank`, Mallard spacers). On a real Lyrion 9.2 at
     393×852, 1024×1366, 1280×800 and 1366×1024: the disc on the album page (and a work's movement), the Queue's disc
     between number and name, every length in one column, also while selecting, no ✕. *On dev (testing).*

195. **The zone picker's look in Mallard and on every screen** (owner, 4 Dec: "The first two images are of the zone selector
     and all zone pause, mute and unmute control. I want that style applied to all screen types and android app. 3rd
     image shows current android app version. Not very good"). Mallard's Play on was a Material list of brass text
     rows. It is now drawn as the web's popover (PlayOnParts.kt, from style.css .np-popover-title, .zone-all-row,
     .zone-all-btn, .np-device-item): 230 wide on the veil with the brass glass edge and 14 corners; ALL ZONES' three
     boxed buttons (the web's own outlined icons, zone_pause/zone_mute/zone_unmute), a hairline, PLAY ON's rooms with the
     one playing here a brass pill on the soft fill, then Mallard's Group zones and Device power as boxed buttons too.
     On the web, the Now playing picker inherited the screen's centred text; it is left-aligned now, as the mini player's.
     Checked on a real Lyrion 9.2 at 393×852, 1024×1366 and 1280×800 (mini player and Now playing). *On dev (testing).*

194. **Long press on tablets and desktops, as Mallard's** (owner, 4 Dec: "Long press on all screens that the mobile app has
     long press function. Match webpages on tablets and desktop to the mobile app long press functions on all screens").
     With a mouse or trackpad the web's long press did nothing on album and label tiles: the click on release undid the
     selection it had just started, and a 1 px wobble cancelled it. ONE long press for every device, public/long-press.js
     (window.__addLongPress): pointer events, a finger, a pen or the mouse's left button held half a second, a wobble under
     10 px still holding, the click that ends it swallowed before any handler (the window's capture phase; heard even when
     what it opened lies under the finger), never the browser's menu. And the screens Mallard has a long press on that the
     web lacked: an Apps album tile or row opens the row's menu (Play now, Play next, Add to queue, More…; nothing when it
     has none, never the album sheet), a Queue row starts choosing with it (never from its grab pad), the share card
     downloads. lib/longpress.test.js; on a real Lyrion 9.2 with a mouse at 1280×800 and a finger on a tablet: Library
     album, album page track, Artists wall, Queue row, share card, Apps album and row. *On dev (testing).*

193. **The Queue's ⋯ menu, tick boxes and grab pads** (owner, 4 Dec: "for those who could be struggling with long press on
     the queue screen, add an overflow menu and add select tracks to it … tick boxes to the track lines … Click with a
     mouse or trackpad will add a tick … similar options to what Roon has … Add these same options to the mobile app";
     "On all screen types I want a grab pad … Hold to grab and move up or down the queue … multiple tracks selected …
     move them together. If selected tracks have tracks in between not selected, they remain where they are and the group
     moves as one"). The Queue's ⋯ (web public/queue-edit.js + .css, Mallard QueueHead in QueueParts.kt, the album page's
     outlined disc and menu, one table: queue-edit.js QueueMenu = core QueueMenu.kt): Select tracks, Clear upcoming
     tracks; selecting, a tick box on each row (a tap or click ticks it), then Play now, Play next, Move to end, Remove
     from queue, Select all, Done. A ⠿ grab pad on every row but the playing one (Home Screen settings' handle): held, the
     row — or every chosen row, gathered round it as one block — follows the finger or the pointer and drops where it is
     let go; the list scrolls at its edges. POST /api/queue/move and /api/queue/clear (lib/queue-routes.js, the plugin's
     ApiZones.pm, plugin 1.6.49): Lyrion moves one track per `playlist move`, so lib/queuemove.js = QueueMove.pm plans the
     fewest steps (from the top or the bottom), only after the playing track and never above it, refusing a queue that
     changed under the screen (409); the phone's own list moves the same way (core QueueMoves, ExoPlayer's moveMediaItem).
     Long press is left as it is for now (the owner may move to the ⋯'s Select, not confirmed). *On dev (testing).*

192. **A Fresh Release opens on the streaming service, as Mallard's album page** (owner, 4 Dec, with screenshots: "If I tap
     on an album it opens to the plugin's selections screen for that album … Tapping on one of these albums should open the
     album using the user's preferred streaming service"; without embedding the plugin, the owner's choice). A release the
     library lacks is marked `release` (lib/listenbrainzfresh.js asRelease → lib/appalbums.js dressRows, = MppReviews.pm /
     AppAlbums.pm, plugin 1.6.48): a tap — Home's For You and New Releases, the Apps grids, both apps — reads the plugin's
     page for it and opens its FIRST streaming match (the plugin orders them by its own service priority) as Mallard's album
     page (web app-album.js `__openRelease`, Mallard `firstMatchOf` over core `AppRow.firstMatch`), the plugin's page only
     when it has none. That page's prose comes without the HTML the plugin writes for Material (`plainText`: the raw
     "<div style='margin-left:72px'>" rows). Choosing the preferred service in Mallard's Settings is next. Tested on a real
     Lyrion 9.2 with a stand-in plugin: *On dev (testing).*

191. **A Lyrion restart in the diagnostic log, and whom it stopped** (owner, 4 Dec: "Music was playing to a Squeezelite zone
     and stopped randomly. I know why but want you to check the logs to see if it's detectable"). It was the app's Restart
     (18:32:37, after four plugin changes), but the log said so only as a bare `POST /mallard/api/lms/restart` and
     Lyrion's own start line, never which players it stopped. `Restarts.pm` (plugin 1.6.47): the app's Restart names who
     plays now; Lyrion stopping (shutdownPlugin) keeps who was playing in <prefs>/plugin/mallard-run.json; the next start
     says why it stopped — asked from the app, or not (Lyrion's page, an update, the system) — and which players are
     stopped now, or that it ended without shutting down (a crash). lms-plugin/test/restarts.t: *On dev (testing).*

190. **Mallard went offline in the background with the server answering** (owner, 4 Dec, with a log: "I returned to the
     phone app and it showed offline, a separate issue that shouldn't be happening"). At home on Wi-Fi, off screen,
     requests stopped reaching the server while Lyrion answered everyone else (17:05 and 18:42): Android holds a
     backgrounded app's network back, and Offline Mode heard each miss as the server lost — and three minutes of them
     would have turned its switch on for good. Now a miss counts only on screen with the network free (core
     `Offline.trusted`, `OfflineRules.looked(…, trusted)`; Android's `onBlockedStatusChanged`), a look off screen never
     goes offline or turns the switch on, back on screen it looks at once (`OfflineMode.resumed`), and the log names the
     request that missed and Android holding the network back (NET); "level 20" reads as the screen hidden: *On dev (testing).*

189. **Android Auto: a Smart Pick tapped in the car didn't play** (owner, 4 Dec: "Android auto random albums on it tap one
     it plays smart picks tap on one does not play but returns you back to the now playing screen"). A pick the library
     hasn't reached the car as "pk:<n>", the pick itself kept only in Mallard's memory (`CarPlay.picks`); the car keeps
     its list while Android restarts Mallard, so a tap found nothing, played nothing, logged nothing, and the car went to
     Now playing all the same (Random albums carry their offset, so they played). The id now carries the pick (core
     `CarShelf.pickId`/`pickOf`: artist, album, service, url, cover), and a tap that names nothing is logged (CAR):
     *On dev (testing).*

188. **Albums added in Qobuz's or TIDAL's own app reach the Library in minutes** (owner, 4 Dec: "Mallard should be going via
    the Qobuz Plugin app section in LMS and my favourites as this pulls in fresh from qobuz"). Lyrion imports streaming
    favourites into its library only when its Online Music Library's hourly poll asks each plugin "anything changed?"
    (onlineLibraryNeedsUpdate), so an album added in the Qobuz app could take an hour to reach Mallard's Library. The
    Mallard Plugin now asks the same question itself every 10 minutes, and when a Qobuz or TIDAL page is opened in Mallard
    (at most every 2 minutes), and runs Lyrion's import when one says yes — at most every 20 minutes, so an import that
    fails can't loop. A plugin with no account (-1) is "no": Lyrion's poll switches the service off for good on that, the
    plugin never does. Off in "Check for new favourites" checks nothing; the note there says so in both apps.
    OnlineRescan.pm (lms-plugin/test/onlinerescan.t); checked on a real Lyrion 9.2 with a TIDAL stand-in. — *On dev
    (testing).*
187. **Mallard: an album added in Qobuz's own app missing from its favourites page** (owner, 4 Dec: "I add an album in
    mallard and it shows instantly in the Qobuz native app. But the other way around it isn't showing mallard instantly. It
    took a force close and reopen"). The plugin's own My Favourites page is fresh from Qobuz each time it is read (TIDAL's
    My Collection asks TIDAL what changed); Mallard for Android was showing its own kept copy. A plugin's page on screen
    was never read again when Mallard came back to the front, and a page opened again re-read only its first 100 rows,
    keeping the rest as they were — on a long favourites list sorted A to Z, an album past row 100 never showed until the
    app was closed. Now the page is read again on coming back from another app, and a re-read asks for every row shown,
    as the web page always did (core AppMenuKeep.firstRead, AppMenuKeepTest). — **Fixed.**
186. **Date added reset by a full rescan** (owner, 4 Dec: "confirm what determines date added for local music files. Where
    does it come from"). Lyrion keeps two added dates per track: `tracks.added_time`, the time the scan made the row,
    and `tracks_persistent.added`, when Lyrion first saw the track (the file's date on the very first scan), kept across
    a clear-and-rescan — the one its own New Music orders by. The plugin read the first, so after "Clear library and
    rescan everything" every album was added that day and Date added fell back to A–Z. Library.pm `facts` now reads the
    album's earliest persistent date, the scan's time only for a track Lyrion keeps none for (helper.t). Checked on a
    real Lyrion 9.2: a clear-and-rescan keeps the order, newest first as New Music's. — **Fixed.**
185. **The share card's file named SC_<time>_<date>** (owner, 4 Dec: "Share card use the albums name when creating the
    share card to copy to clipboard. A long track name make the copy to clipboard fail. Just name it SC_time&date … time and
    date of creation"). Mallard's copy wrote the card to a file named "Artist-Title.png" and cut the name at 96 characters,
    so a long title lost ".png" and the copy failed. Both apps now name it by when it was made, "SC_14-05-09_2026-12-04.png"
    (web sharecard-layout.js fileName = core ShareCard.fileName; lib/sharecard.test.js, ShareCardTest). Plugin 1.6.44.

184. **Away Opus made in 64-bit float throughout** (owner, 4 Dec, on the signal path sheet: "The float section is wrong /
    should be 64 bit float for everything which is what roon and Mandarin does / No note … The -3 DB Headroom does not need
    the notes … Again the signal path is gospel it must represent fact"). SoX holds samples as 32-bit integers between its
    steps, so the plugin now has its own program for them: mallarddsp (tools/opusenc/mallarddsp.c, soxr 0.1.3 with only its
    64-bit engine, built for every platform by opusenc.yml beside opusenc, Bin/<arch>/mallarddsp). SoX only decodes, to
    64-bit float WAV with no effect; mallarddsp turns it down 3 dB and resamples to 48 kHz at soxr's very high quality, all
    in 64-bit float, and hands opusenc 32-bit float (the most Opus takes); opusenc marks the file MALLARD=f64 (OpusTags).
    The signal path reads that mark from the copy the phone played (Mallard reports it, else the plugin's own file): "64-bit
    float" and "Headroom −3 dB" with no note; the old SoX words only for an unmarked copy. The plugin's Opus files moved to
    a new folder, so every track is made again the new way. Without mallarddsp the SoX way stays. Plugin 1.6.43.

183. **A Bookmarks row on Home** (owner, 4 Dec: "a new carousel for the bookmarks … the full album art tile with the
    bookmarks title underneath including the ascending or descending arrow … added to the home screen top of switches and
    can also be moved up and down as per the others"). Each bookmark is a tile: the first album its view shows with a cover
    (asked of the Library wall, as the Bookmarks screen's 2 × 2), its name and way under it ("Newest first ↓"; none for a
    random one, nor twice when the name says it: web bookmarks.js tile = core Bookmarks.tile, one table). A tap opens the
    Library as it was saved; the title opens the Bookmarks screen; the row hides while there are none. It is the first of
    Home's switches (`bookmarks` first in HOME_ROW_IDS, Settings.pm, HomeRowsSettings), and a row an older layout lacks now
    goes in its OWN place (after the row before it in the list, else the top) instead of at the end, both copies
    (lib/features.js = Settings.pm, the parity test). Web home-bookmarks.js; Mallard HomeKept.bookmarks + "library-view".
    Plugin 1.6.42 (it carries the web page) — also the owner's test of Lyrion's manual plugin update.

182. **The signal path in the wrong order, and +3 dB read twice** (owner, 4 Dec: "The initial float must be before the
    first headroom adjustment … it reads that +3dB has been added twice … Signal path process can be shortened … This must
    be honest and accurate and correct"). Item 180's sheet put "To 32-bit float" after the headroom and the resampling,
    said the +3 dB once as the plugin's step and again in the phone's ("its header gain +3.0 dB applied"), and named the
    decoder "libopuslibopus 1.5.2" (media3 joins "libopus" and its version). Now, in the order it is done: Source; To 32-bit,
    64-bit float maths (SoX holds samples at 32 bits and works the gain and the resampling in 64-bit float, so this is
    first); Headroom −3 dB; Resampled to 48 kHz; Opus N kbps (SoX hands opusenc 32-bit float); +3 dB (written in the Opus
    header, the decoder applies it: said once); On the phone: Opus N kbps · 24/48 ✓ (decoded to 32-bit float, 24-bit
    precision); the output. Both sides name the decoder "libopus 1.5.2". lms-plugin/test/signalpath.t. Plugin 1.6.41.

181. **The plugin-update notice assumed Lyrion downloads updates by itself** (owner, 4 Dec, from an LMS developer: "the
    text is written assuming that LMS is configured to automatically download plugin updates. That LMS function is
    configurable and many, me included, have it turned off so that they can check what is in a plugin update before it is
    installed"). Home's notice said "Plugin updates ready … is ready: restart Lyrion to install it" with Restart LMS, while
    what Lyrion lists is only ON OFFER, and that button downloads each update first. Now it says "Plugin updates
    available", "Mallard 1.4.74 is available. Install downloads it and restarts Lyrion.", the button is Install (Restart LMS
    only for changes already downloaded), and Review opens the Plugins page to see what is in each before installing
    (web `window.__openPlugins`, Mallard Settings pane "plugins"). Both apps' words: lib/plugintoast.test.js = HomeToastsTest. Plugin 1.6.40 (it carries the web page).

180. **Now playing shows the signal path, confirmed by the phone** (owner, 4 Dec: "do the logs tell us what the quality is,
    it's signal processing path … I want the plugin to tell the app what the signal path is and display the quality on the
    now playing screen. Tapping the quality will open to show the signal path. Look at Mandarin … The signal path must be
    honest, and the phone can verify and confirm this back to the plugin"; and "ensure it works across all albums. Local
    and downloads … just actual quality will do"). The logs said only part of it ("Opus from flc", "opus96"): never the
    source's rate and depth, nor what the phone decoded or sent out. Now a few seconds into each track the phone tells
    the plugin what it did (POST /api/phone/path: its decoder, what came out of it, the Opus header gain the decoder took,
    its ReplayGain, Android's audio or the USB DAC at its rate and depth; app SignalCheck). The plugin reads what it made
    from the files themselves (the source FLAC's STREAMINFO, the Opus file's OpusHead gain; SignalPath.pm, ApiSignal.pm)
    and answers the whole path, ticked (✓) only when the phone's report matches it; a mismatch is a step of its own, and
    Android's mixer is never called lossless. Shown for the relay's tracks and the phone's own list (Random albums, which
    showed nothing: OwnPlay.zoneState carried no format), only for a track played from the plugin's own file. Tap the
    lines: the Signal path sheet, Mandarin's (green unchanged, brass changed on purpose, red lossy, ring not confirmed).
    Music on Phone and downloads say their actual quality ("FLAC 24/96", "Opus · 24/48", "MP3", never a depth for lossy;
    core LocalQuality). Plugin 1.6.39. lms-plugin/test/signalpath.t, core SignalPathTest.

179. **Offline Mode switched itself on away from home, with nothing playing** (owner, 4 Dec: "the app appears to be going
    onto offline mode, through lost connections. It's occurred several times when no music and I'm on another app").
    Away, off screen and not playing, the phone's Tailscale stops itself (idle, or its CPU guard — on purpose, so that
    Android doesn't end the app for it). Nothing started it again: every request then knocked on the closed local port,
    Offline took that for the server lost (30 s), its looks over three minutes hit the same closed port, and the switch
    was turned on (the owner's logs, 09:37 and 10:45). Now a request that misses while the engine has stopped itself
    starts it again and is not counted as the server lost (core Offline.resting/wake, Away.resting); the offline look
    starts it before asking; the relay's channel waits for it quietly (said once, not every 2 s), or starts it at once
    while the phone plays. A server really lost still goes offline as before. OfflineTest.

178. **Opus kept its peaks: 3 dB of headroom before resampling** (owner, 4 Dec: "Did you apply a 64bit float and did
    headroom get applied before downsampling?" — then "Yes, do 178"). SoX passes samples between its steps as 32-bit
    integers, so a true peak that resampling 44.1 → 48 kHz brings over 0 dBFS was cut off (a full-scale test track:
    "rate clipped 238500 samples", peak 1.000 where it should be 1.414). Now the plugin turns the level down 3 dB before
    `rate`, and writes +3 dB into the Opus file's own header gain (OpusHead output gain, after opusenc, which has no
    option for it: Opus.pm RAISE, a small Perl step that rewrites the first page and its CRC). Every Opus decoder applies
    that gain — Mallard's libopus in float — so the track plays at its own level (RMS the same to 0.05 dB) with its peaks
    whole (1.45 decoded). Each file says it itself, so tracks cached before play as they were. Not on Windows' Lyrion
    (no Perl to run the step): there, as before. Downloads made in Opus get it too. Plugin 1.6.38; opus.t.

177. **Lighter Opus away from home: 128 and 96 kbps** (owner, 4 Dec: "Additional transcoding options for Away from
    Home streaming. Does not affect downloads. Additional Opus support 96kbps 24/48, 128kbps 24/48"). Settings → Away
    from home → Stream away as: Opus 256 kbps (the default), Opus 128 kbps, Opus 96 kbps (all 24-bit/48 kHz) or
    Bit-perfect. The phone asks `q=opus&kbps=128|96` (a bare `q=opus` stays 256, as every download asks); the plugin
    makes that bitrate (Opus.pm) into a file of its own (opus/<id>-128.ogg, -96.ogg; <id>.ogg stays 256) and the phone's
    cache keeps each as its own entry (t<id>:opus128), so a lighter copy is never served as 256 or the other way. Now
    playing says the bitrate the phone plays ("Opus 96 kbps · 24/48 · from FLAC 16/44.1"); the cache's note works out
    the data by it. Downloads unchanged (Opus 256). Plugin 1.6.37; opus.t, phonefiles.t, PhonePlayerTest, parity cases.

176. **The web page's address is /mallard** (owner, 4 Dec: "The /mallard/ is wrong. It only needs to be /mallard").
    README and the website say `http://<your Lyrion>:9000/mallard` (Lyrion sends it on to /mallard/). And a correction
    to the pages now goes live when it reaches main: pages.yml publishes main's pages, with docs/helper still from the
    Latest release's tag and the version texts written to Latest's numbers, so versions still wait for the marking.

175. **Versions change only when a release is marked Latest** (owner, 4 Dec: "Update readme.md and GitHub.io so the
    versions only update when an update is marked latest"). The website is published from the Latest release's tag
    (pages.yml, started when the Release run marks it Latest), never from main: its pages, its version texts and
    Lyrion's plugin repository (docs/helper) wait for the marking. That run also releases the Mallard app (mallard.yml
    stable). README's versions are badges of the Latest releases; the site's pages also ask GitHub (site.js) and hide a
    What's new section newer than Latest. Once: Settings → Pages → Source "GitHub Actions".

174. **Offline mode** (owner, 4 Dec: "A user can select offline and play locally stored music or downloads on the phone.
    Same UI … Offline mode would be a manual toggle from the side menu … kick in automatically after 30 seconds of a lost
    connection … attempt reconnection every 30 seconds until it does or after 3 minutes will turn offline mode on …
    a redline across the top of the UI"). Mallard only. The side menu's first row is Offline Mode - On/Off with a switch,
    where Mandarin has it. Offline, by the switch or 30 s without an answer from Lyrion (a look at the end of the 30 s
    missed too), nothing is asked of the server: core `Offline` stops every request before it goes and says "Offline"
    where a screen says why something failed. Home shows only Music on Phone and Downloads; a red line runs across the
    top; the Settings panes that are all the server's (LMS server, Labels, Home Screen, Smart Picks, Wall display,
    Backup) say Offline; Qobuz, TIDAL and Radio in the side menu, and any service in Apps, show a brass "Offline" pill.
    Lost, Lyrion is looked for every 30 s (and when the phone's network comes back); an answer brings everything back,
    read afresh. Still lost three minutes after going offline, the switch turns on, and nothing is looked for (Away's
    home-or-away looks and the away player's event channel too) until it is switched off. The rules: core
    `OfflineRules`, OfflineTest.

173. **Phone music: the mini player opened the album again, and Back needed many taps** (owner, 3 Dec: "The back < on
    both local and download is very unresponsive"; "on the downloaded album when it plays and I tap on the mini
    transport bar it isn't opening the now playing screen"). The log showed one cause: while Music on Phone or a download
    played, the mini player's tap opened the album's page again, one more on every tap, so Back went through each copy.
    The tap now opens Now playing on This phone, answered from the phone's own player in the server's shapes (LocalPlay,
    as OwnList answers the list away): the track, cover, place, queue, play/pause, next, seek, shuffle and repeat. Its
    album name opens the phone's album page in Now playing's place.
    Then (owner, t763): Play Now loaded the album but didn't play. Starting the phone's music pauses Lyrion's player for
    this phone, and that pause now went through the phone's own player first, pausing what had just started. It goes to
    Lyrion alone (ServerClient.lyrionControl; OwnQueueTest).
    Then (owner, t767): the mini player for the phone's music had no Play on, so there was no way back to a room but
    closing Mallard. It has Play on now; choosing a room stops the phone's music and the bar is that room's again (this
    phone can't play to a room, and the phone's music left playing would have nothing on screen to control it).

172. **Download library albums to the phone** (owner, 3 Dec: "download music from the server. Local files only. Never
    streaming services. Option to download on opus 256kbps at 24bit 48khz. And as the are in original format. Each local
    album will have a Download option in their overflow menu on the album view page. A 'Download' carousel on the home
    screen only to appear when an album is downloaded … Downloads will use the same folder as local music. Albums
    downloaded are to look no different to music on the server"). Mallard app: an album of the library's own files has
    Download in its ⋯ (Downloading… 3/12 while it comes, Remove download once it is on the phone; never on a Qobuz or
    TIDAL album, nor on the phone's own). Each track comes from the plugin as the phone's own player takes it
    (/api/phone/list for its Lyrion id, /api/phone/file for the bytes): the file itself, or Opus 256 kb/s made at 48 kHz
    from 24-bit float, as chosen in Settings → Downloads & Local (Download as, at the top, above Music on Phone). They go
    into "Mallard Downloads" in Music on Phone's folder (the folder is now taken with permission to save; one taken
    before asks to be chosen again), an album a folder with its tracks, cover.jpg and album.json (the server's album page
    kept whole), each track kept only when it came whole, tried three times; a "data sync" foreground service with its
    progress in a notification. Home's Downloads row (only once one is on the phone; moved and switched in Home Screen
    as any row, plugin 1.6.36 knows its id) and its wall open them on the server's album page, played on this phone with
    no server. Music on Phone leaves "Mallard Downloads" out. Core `Downloads` (DownloadsTest), app `PhoneDownloads`,
    `DownloadService`, `AlbumDownload.kt`.

171. **Music on Phone looks as the server's albums do** (owner, 3 Dec: "local music on the phone is to be playable through
    the app. An option to select where the music is stored in the phone. Albums will/must show like albums do from the
    server. Not negotiable … Both settings are to be located on one screen in settings 'Downloads & Local'"). Music on
    device (item 47) played and had its folder, but its albums opened a page of their own (Play Now, Shuffle, Queue, the
    tracks). Now the album page itself draws them (AlbumScreen's `phone`, AlbumPhoneSource.kt): the same head, Play Now,
    Queue and ⋯ (Play next, Go to the artist), Tracks, Discs and About tabs, the three columns on a tablet, Share; played on
    this phone's own player as before. Shuffle takes the heart's place (the phone keeps no favourites); Versions, Edit, tags
    and selecting stay the server's albums'. The row and its wall are "Music on Phone" (still shown only once the folder
    has music, kept apart from the library, moved and switched in Home Screen as any row), and the folder is chosen in a
    new Settings → Downloads & Local (downloads to come above it, item 172).

170. **The diagnostic log says what Lyrion and its machine were doing** (owner, 3 Dec: "in case of users saying they have
    issues and point a finger to Mallard"). It told what Mallard asked and how long each request took, but nothing of
    Lyrion's load. Plugin 1.6.35 (`Perf.pm`): every five-minute snapshot now adds Lyrion's memory (and peak) and CPU since
    the last one, how late Lyrion's own timers fired (one thread: a stall there is everyone's wait; average, worst with
    its time, stalls of 250 ms or more), the programs Lyrion runs (opusenc, sox, the Tailscale engine…), the machine's
    cores, free memory, load and uptime, and the library (albums, Mallard rebuilding, Lyrion scanning, Opus being made).
    A downloaded log's header names the machine and every other plugin Lyrion runs, with its version. Mallard's heavy jobs
    each write how long they took (index build, Smart Picks, labels, release dates, file tags, library views, each Opus
    track). Only while diagnostic logging is on; Linux reads /proc, macOS asks ps for memory, elsewhere a reading it
    can't make says "unknown". lms-plugin/test/perf.t.

169. **Artists: every other Sort tap showed nothing** (owner, 3 Dec, with a log: "Tap it again to show Z-A and nothing
    shows and overflow menu disappears … Random shows all … A-Z then shows nothing"). Mallard's Artists screen ran two
    effects keyed on the order: one cleared the wall, and clearing changed the other's key, which cancelled the new
    order's first ask; its "being asked" was never let go, so no page was asked again (no total, so no ⋯ either). From an
    empty wall the clearing changed nothing, so the next tap worked: every other one. Now one effect per order clears and
    reads pages, and core `ArtistPager` lets each ask go however it ends, by generation (ArtistPagerTest). The web wall
    already kept a sequence per order (checked: 120 artists after each of seven taps). Then (owner, 3 Dec, 0.7.2-t739: "each tap of the
    sort button momentarily makes the button move far right and the overflow button disappears"): a new order cleared the
    count, and with no count there is no ⋯, so the row shrank to the Sort pill alone at the right edge. The last count
    is kept (`ArtistPager.shown`) until the new order answers; "No artist matches" waits for the find's own answer.

168. **Moving the music to another room stopped it** (owner, 3 Dec, issue #473: "I do get the option to move the queue but
    it's not moving to the new zone"). Lyrion's `sync` is the ASKING player's group taking the other in: the move asked
    from the new room, so the playing room was stopped and given the new room's empty list. Now as the Material skin's own
    "Transfer queue" (move) does it, Lyrion having none of its own: the new room is switched on (a room that is off joins
    but never plays), the playing room asks (`sync <new room>`: the new room joins at the same track and place) and leaves
    (`sync -`), its queue cleared, and the new room is told to play if the music was playing. Seen on the sandbox's Lyrion
    with two rooms; lms-plugin/test/transferzone.t plays Lyrion's sync rules. The retired server's syncPlayers too.

167. **Release titles name the part** (owner, 3 Dec: "Mallard app v0.7.x / Mallard plugin v1.6.xx"): release.yml titles
    the plugin's release "Mallard plugin v<version>", also on a re-run (which used to change nothing but Latest), and
    mallard.yml titles the app's "Mallard app v<version>" (mallard-v… and mallard-latest). The re-run's title edit, sent without
    `--latest=false`, let GitHub mark v1.6.33 Latest although the run was not ticked; the edit now says `--latest=false`.

166. **Coming home started the music in the room** (owner, 3 Dec: "I got home and found music started playing immediately
    to my default zone … transfer the queue but do not start playing it"). Item 144's hand-over loaded the phone's list with
    `playlist loadtracks`, which plays, then sought to the phone's place. Now ApiPhoneHand.pm `_give` uses Lyrion's load
    without play: `power 1 1` (on, not resuming), `playlist clear`, `playlist addtracks`, `playlist jump <i> '' 1` (noplay:
    a stopped player only takes the track as its next), the index found in the shuffled order when the room shuffles. Lyrion
    can't hold a place in a track it isn't playing, so Play starts that track from its top. phonehand.t; the sandbox's
    Lyrion: the room on, three tracks, index 1, stopped, nothing streamed until Play (plugin 1.6.33).

165. **Tags as pills on album and artist pages** (owner, 3 Dec, with screenshots: "In a roon style put the tag title for
    tags on albums that are included in that tag in a pill shape with a brass outline opaque inner and the word name of
    the tag in brass writing as well. Place it centered under the play now and Queue buttons leaving space above it and
    below it for the tracks. Show a render first"; render approved: "if one album is covered by two or more tags show them
    as well"; "Do the same for artist pages, same format under the play and shuffle buttons"). Every tag an album or an
    artist wears (the owner's and its files', each once) as a pill centred under Play Now / Queue (the three columns: under
    the buttons) and under an artist's Play / Shuffle; a tap opens the tag's page; no tags, no row; read again when the
    tags sheet changes them. Web `tag-pills.js` (+ tags.css, called from album-page.js and artist-page.js; tags.js
    refreshes it), Mallard `TagPills.kt` + core `Tags.pillsOf` (lib/tagpills.test.js = TagsTest).
163. **Artists wall: ⋯ with Tags…, choosing artists, Z–A and Least albums** (owner, 3 Dec, with a screenshot of Mallard's
    Artists wall: "Add overflow menu for tags and add multi-select support / Add Z-A after A-Z / Add Least Albums after
    Most Albums"). Sort now goes A–Z, Z–A, Most albums, Least albums, Random (server lib/artists.js = Artists.pm `za`,
    `fewest`). The wall's ⋯ (beside Sort in Mallard, the top bar's in the web) says how many artists it shows and offers
    Tags… (every artist shown, or every one a find found, read 500 at a time) and Select artists. A long press chooses an
    artist (a tick on the picture); a tap then chooses or lets go; the chosen ones' ⋯ offers Tags…, Select all shown and
    Clear selection. The tags sheet tags or untags them all at once (POST /api/tags/set { artists: [names] }; lib/tags.js
    setOn and Tags.pm look a row up by key once, so a thousand artists is one pass). Web `artists-wall.js`, `page-menu.js`,
    `tags.js` `__tagsForArtists`; Mallard `ArtistsScreen.kt`, `ArtistsSelect.kt`, core `ArtistsWall` (ArtistsWallTest),
    PageMenu's noun (lib/pagemenu.test.js = PageMenuTest).
162. **Rescan library back in the side menu** (owner, 3 Dec, with a screenshot of Mallard's menu: "My mistake, but add
    Rescan back to the side menu. Add just above settings but below the divider. Confirm this scan does LMS first and then
    Mallard"). Item 160 took it out. It is back in both apps, under the line, just above Settings: Lyrion's everyday scan
    ("Look for new and changed media files"), then Mallard's library, which the plugin builds again by itself when Lyrion
    says the scan is done (Index.pm, `rescan done`). Both apps follow the two (Lyrion's `scanning`, then the index's
    `building`) and say "Rescan finished: Mallard's library is up to date." when both are done; Mallard then reads its
    screens' albums again. Seen on the real Lyrion: a changed file, Lyrion's scan ended 16:10:19, Mallard's index built
    16:10:20 (a scan that finds nothing changes nothing, so nothing is built). Settings → LMS server keeps every choice.
    Web `menu-rescan.js`, Mallard `MenuRescanRun.kt` + core `MenuRescan` (MenuRescanTest); lib/rescan.test.js.
144. **Away from home: the list goes with the phone, step 3 of 3, first half** (owner, 3 Dec; items 142 and 143). Leaving
    home while the room kept for home plays, the phone takes that room's queue and plays on from the same track and place
    on its own list, and the room is paused once the phone holds it. Coming home while the phone's own list plays, that
    room takes the list over at the same track and place, and the phone stops. Plugin: ApiPhoneHand.pm (POST /phone/take,
    /phone/taken, /phone/give), PhoneLists.pm fromQueue/toQueue/streamUrl (phonehand.t). App: core Handover.kt
    (HandoverTest), HomeAway.kt, called by Away. Guards: only on leaving home (the phone was on the home Wi-Fi in the last
    10 minutes, never when the app is opened already away); a room playing something else when the phone comes home is
    left to it (someone at home is listening); This phone as the home room hands nothing over; a radio or an app's stream
    playing stays in the room. A track Lyrion can't name is left out of the hand-over. Found on the way: coming home after
    a failed hello left the phone's own list playing. Still to do (item 164): removing the relay.

161. **An Artists button in the bottom bar** (owner, 3 Dec: "add an artist button to the bottom bar between library and
    search and if shelf is enabled it would be between library and shelf … the artist button will open up all artists").
    Both apps: Artists after Library (before the Shelf while it is on, else before Search), opening every artist.
    `/api/artists` (lib/artists.js = Artists.pm, ApiBrowse.pm): every act an album is credited to, one credit per album,
    sorted A–Z / most albums / random (seeded), found by part of a name, paged 120. Web `artists-wall.js` (round tiles in
    the album grid, find and Sort over it, a tap opens the artist page, Back comes back); Mallard `ArtistsScreen.kt`
    (ShellRoute.ARTISTS, core ArtistsWall). lib/artists.test.js holds the list, the Perl's agreement and both bars' order.
160. **One way to rescan** (owner, 3 Dec, with a screenshot of Settings → LMS server: "Why are there duplicate scan/import
    buttons/functions … keep the main one … which is the drop-down menu"). Four controls were two Lyrion commands: the side
    menu's Rescan library = the dropdown's "Look for new and changed media files" (`rescan`), Import now = its "Only rescan
    online music library" (`rescan onlinelibrary`); both went, in both apps. "Check for new favourites" stays (a schedule,
    not a button). And "Clear library and rescan everything" sent `rescan full`, which Lyrion runs as a plain rescan: it
    is `wipecache` now, as Lyrion's own Settings → Basic sends it (lib/onlinelib.js rescanCommand = Services.pm;
    lib/rescan.test.js), asked first in Mallard too. Seen on the real Lyrion: 3014 tracks scanned as new.
159. **Streaming albums of a plugin that is gone** (owner, 3 Dec: "I have uninstalled the tidal plugin but it's still
    shows a number of albums synced. If Mallard detects no tidal plugin it needs to give an option to clear entries").
    Settings → LMS server still said "98 TIDAL albums in your library" with TIDAL's plugin removed. Cause: no rescan of
    Lyrion's removes an online album whose plugin is gone (only that plugin's own importer does), and the line never knew
    the plugin was gone (it read only a service the list named). Now, once the services are known, a service missing from
    them with albums left says so in red with "Clear TIDAL albums"; asked first, the Mallard Plugin
    (`Leftovers.pm`, POST /mallard/api/library/online/clear) refuses while the plugin is there or Lyrion scans, else
    removes that service's tracks (tidal:/wimp:, qobuz:) through Lyrion's own `Scanner::Local::deleted` (which drops an
    album left empty) a few at a time, clears Lyrion's caches, rebuilds the index and answers once it is the new one
    (Index::ready no longer answers the old index while a write's build runs). Web online-clear.js, Mallard
    OnlineLibraryBlock + core SettingsLists.clearAsk; lib/leftovers.test.js, lms-plugin/test/leftovers.t; e2e on the
    sandbox's Lyrion with three TIDAL albums written into its database.
158. **Backup & restore, a Settings page of its own** (owner, 3 Dec: "Move backup and restore out of system and put into
    its own settings page … placed under appearance"). Both apps: Settings → Backup & restore, between Appearance and
    System, holds what System's Backup section held (Back up now, the schedule, the kept backups, Restore from a file);
    System keeps updates and the diagnostic log. Web settings-backup.js loads as that page opens; Mallard BackupPane
    (SettingsBackup.kt), core SettingsLists.HOME (SettingsTest).
157. **Tags from the music files, all of them** (owner, 3 Dec: "any track that contains a ROONTRACKTAG or ROONALBUMTAG
    file tag will automatically be tagged inside of Mallard at the album or track level", then "we need to adopt support
    for all tags"). Lyrion keeps no such fields, so the plugin reads them with Lyrion's own tag reader (FileTags.pm,
    Slim::Formats->readTags, no artwork; READ ONLY, nothing written to a file or to Lyrion): album level ROONALBUMTAG and
    STYLE, track level ROONTRACKTAG, MOOD, GROUPING and TAGS, plus any field the owner adds (Settings → LMS server → Tags
    from your music files, /api/settings/file-tags; web file-tags.js, Mallard SettingsFileTags.kt over core FileTagsSetting).
    A value holding several is split at ";". A few files at a time on Lyrion's loop, never while it scans; a minute after
    Lyrion starts, after every scan and every six hours, keeping each file's values by its date and size in
    <cachedir>/mallard-filetags.json, so only changed files are read again. The values are laid into the tags as READ
    (ApiTags view: the list, the album and track sheets, a tag's page, the Library's Focus, Lyrion's library views), never
    into the stored document: a file's tag carries `file` and shows ticked and fixed in both apps' sheets ("From the music
    file"); renaming or deleting a tag only the files give is refused (409). lms-plugin/test/filetags.t, FileTagsTest.
156. **Tags on tracks and artists** (owner, 3 Dec: "following the principles of Roon for Tags"). Roon tags albums,
    artists and tracks; a tag's page shows each. Both apps now tag an ARTIST (their page's ⋯ → Tag this artist…), a TRACK
    (its row's Tags… on the album page) and CHOSEN TRACKS (their menu → Tags…), and the Tags screen opens a tag's PAGE:
    Albums | Artists | Tracks (only the kinds it is on), the albums as the wall's tiles with Open in the Library, the
    artists as round pictures, the tracks as rows with their cover — a tap plays the tag's tracks from that one, Play all
    and Add all to queue above them. The tags document gains `artists` (keyed by search.artistKey: P!nk is Pink) and
    `tracks` (album key + the title, a repeat numbered), one spelling across the three kinds; a track keeps its tag across a
    rescan as an album does. /api/tags/artist, /tracks, /page, POST /play, /set { artists | tracks } (lib/tag-routes.js =
    ApiTags.pm; away, the phone's own list takes /api/tags/play, ApiPhoneList.pm). Web tags.js + tag-page.js, Mallard
    TagsSheet.kt + TagPageScreen.kt over core Tags / PageMenu. lib/plugin-parity-tags.test.js holds lib/tags.js = Tags.pm;
    lib/tags.test.js, lib/tagsui.test.js = TagsTest, lib/pagemenu.test.js = PageMenuTest.
155. **The ⋯ always there on every album grid** (owner, 3 Dec, with three screenshots of the Mallard App's Rock wall:
    "Add a overflow menu to artist pages, genre pages etc and put Tags in it. The only way currently to view the overflow
    menu on library, genre grids etc is entering multi select mode. Show the overflow menu at all times"). The Library,
    a genre, decade or random wall, Not played, a label and an artist's page carry a ⋯ top right while nothing is
    chosen: Play all, Add all to queue, Tags… (every album on the page) and Select albums; choosing albums still brings
    the selection's own ⋯. On the Library the page is its VIEW, not the albums loaded so far: Tags… tags every album the
    Focus shows (POST /api/tags/set { view }, server and plugin), and Play / Queue are left out (a whole library is not a
    queue). Web page-menu.js, Mallard PageMenuButton.kt over core PageMenu (lib/pagemenu.test.js and PageMenuTest hold
    one table).
154. **Tags and bookmarks in Lyrion** (owner, 3 Dec: "Tags and bookmarks are currently only for Mallard. Anyway these can
    some how sync back to LMS on the sync schedule"; chosen: as Lyrion's library views, on change and after scans). The
    Mallard Plugin keeps one of Lyrion's own library views per tag ("Tag: jazz": every track of its albums, every copy,
    every disc of a merged set) and per bookmark with a Focus ("Bookmark: …": what the Focus matches; a view has no
    order, so the sort is not carried; a bookmark with no Focus is the whole library and is left out). Material, Lyrion's
    web page and Squeezebox players can switch to one; Artists, Albums and Genres then show only those albums. One way,
    Mallard → Lyrion: looked at every minute (a tag or bookmark changed, the library re-indexed, a new day), never while
    Lyrion scans, every view filled again after a scan (LyrionViews.pm; lms-plugin/test/lyrionviews.t).
153. **Bookmarks and Tags as screens, with covers** (owner, 3 Dec, with screenshots of both sheets in the Mallard App: "Show
    them like album grid screens. Retain the layout in principle. Add a small album art cover … based on the first four
    albums … placed on the far left of each"). Both are screens of their own now, as Playlists and the album walls are
    (the serif heading, Back to where they were opened from), their rows as the sheets' were — "Bookmark this view",
    each bookmark's name and view, each tag's name and count, Rename and Delete — with a 2 × 2 of the first four albums
    the bookmark or tag opens on, asked of the Library wall itself (web marks-screen.js; Mallard MarksScreens.kt, core
    Marks; lib/marksscreen.test.js and MarksTest hold one table). The side menu opens both; the Library's bookmark
    button opens Bookmarks over the Library. An album's and a selection's Tags… stay sheets.
    Found on the way: any wall opened from the Library (web) kept the Library's Focus and Sort row on screen and its
    paging live — app.js enterFullWall lowered the Library's flag before calling exitLibraryWall, which only acts while
    it is up. Swapped.
143. **Away from home: the Mallard App owns its queue, step 2 of 3** (owner, 3 Dec; the plugin's half is item 142). Away,
    a play request (an album, a track or several, albums chosen on a wall, Random album, a playlist, a Smart Pick, a
    Qobuz or TIDAL album page) is no longer sent to Lyrion: the app asks the plugin what it means (/phone/list) and plays
    the tracks on the phone's own player from its cache, as Music on device does (core OwnQueue.kt, app OwnList.kt).
    Skip, back, pause, seek, shuffle, repeat, Play from here and Remove act on the phone at once, signal or none; Now
    playing, the mini player, the Queue and the lock screen are answered from the phone's list in the server's shapes.
    Each track is levelled as Lyrion would (Slim::Player::ReplayGain: track, album, smart, a stream's remote setting,
    held under the peak; PhoneGain), the next tracks are kept made by the plugin (/phone/keep) and fetched onto the phone
    (PhoneAhead), each play counts as Lyrion's do (30 s and half the track or 4 minutes) and goes to /phone/plays, kept on
    the phone until the plugin has it. The list and its place are kept on the phone (phone-queue.json): away again, Now
    playing shows it and Play takes it up. What the plugin can't list (an app's row, radio) still goes to Lyrion as
    before. Coming home still stops the phone's own player; step 3 (item 144) hands the list over and removes the relay.
    core OwnQueueTest.
