# Changelog

What each version of MusicD LMS Remote (the server, its web app and the wall display) and Mallard (the Android remote)
changed. Work merged into `dev` goes under `## Unreleased` until the owner says to cut a version; then that heading is
renamed to the version and the Release workflow's notes are taken from it. Lines start Added / Changed / Fixed /
Removed. Versions before v1.0.86 are described in their GitHub releases.

## Unreleased

- Added - Home tells you when Lyrion has plugin updates (Mallard's own among them): Restart LMS downloads them and restarts Lyrion; Not Now hides the toast on that device for 24 hours. The Plugins page's own Restart LMS stays until Lyrion restarts. Both apps (Mallard helper 1.4.74).
- Changed - Mallard's own update on Home says Update Now and Not Now; Not Now hides it for 24 hours (it came back each visit before). Settings → System's update still works at any time.
- Changed - Mallard in Lyrion's diagnostic log keeps the live file and ten archives of 8 MB each (it kept one): a full live file becomes archive 1, each moves up one and the tenth goes.
- Fixed - Mallard's album page: as it scrolls, nothing slides under Back, Edit and Share any more (Play Now and Queue did); the page is cut off under them and the tabs are held just below them.
- Added - The queue shows each track's number on its album, left of its title as on the album page, in both apps (issue #345; Mallard helper 1.4.73).
- Fixed - Away from home, plugins' icons (Radio, Apps, TIDAL, Qobuz…) showed as blank squares: they are Lyrion's own files, which the tailnet doesn't let in. Mallard now asks the plugin for them (/api/icon: pictures only) (Mallard helper 1.4.72).
- Fixed - A plugin's settings page fits the phone's width again (ListenBrainz Fresh Releases' ran off the right edge): indented boxes, long lines and wide tables are held to the screen.
- Changed - While Lyrion's own Don't Stop The Music is enabled, it is the one random-album picker: Mallard's Random album radio is hidden from every player's page in Audio Devices (both apps) and the web page's Now playing, and it no longer adds albums anywhere (Mallard helper 1.4.71).
- Added - Mallard in Lyrion has a test channel, as Mallard's app does: every plugin change on dev is published, under its own version (1.4.70, 1.4.71 …), at one fixed address Lyrion follows — https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-helper-test/repo.xml. Add it in Plugins → Repositories and each new build is offered as an update.
- Fixed - Two backups made in the same second are listed in the same order by the server and by Mallard in Lyrion (it depended on the order the disk listed them).
- Fixed - Mallard said "Can't reach Mandarin" on the Shelf when Lyrion was slow to answer; it names itself (Mallard) everywhere now.
- Changed - Plugins → Repositories describes the plugin as it is now (Mallard lives in Lyrion), not as the small favourites helper it began as (Mallard helper 1.4.70).
- Fixed - Away from home, opening Lyrion's own settings (Server settings, a plugin's settings) says they open only at home, instead of a bare "forbidden": the tailnet lets in Mallard and nothing else of Lyrion's.
- Changed - Away from home, Lyrion no longer streams a track the phone plays from Mallard in Lyrion: its player for the phone keeps the queue, and the plugin alone fetches the track (a Qobuz or TIDAL track was downloaded twice). Lyrion's stream is still used for what has no id, such as internet radio (Mallard helper 1.4.69).
- Fixed - Label merges, Home's picks and the labels found are in every backup, so moving to Lyrion and restoring a backup keep them (they could be lost when the move ran early).
- Fixed - When Lyrion stops or restarts, Mallard in Lyrion stops its Tailscale and lets the phones' players go at once (the engine ran on for up to 30 seconds).
- Changed - Set logo on a label is offered only by the Mallard server: Mallard in Lyrion keeps no label logos, and the button did nothing there (Mallard helper 1.4.68).
- Fixed - Mallard in Lyrion is quicker: screens no longer wait on work done again for every request. Its documents are read once and kept until they change, the update check is answered from what was last read, the Library's pages are kept as you scroll (and its random and genre orders are far cheaper), favourites, history, More by, album pages and Smart Picks find albums at once, genre counts are kept until the library changes, Smart Picks' cards show at once, covers come in a few sizes Lyrion keeps, and a rescan rebuilds the library in the background instead of in the first screen to ask (Mallard helper 1.4.67).
- Changed - Settings → System's update row, in Mallard and the web page, updates Mallard in Lyrion when that is what they use: it is called "Mallard in Lyrion", and says that Lyrion downloads the update and restarts by itself (the Docker server's row is as it was). Mallard helper 1.4.66.
- Changed - Away from home, every track comes from Mallard in Lyrion by its id: the plugin fetches it (your file, Qobuz's or TIDAL's), makes it Opus or keeps it bit-perfect and sends it to the phone as it is made — the playing track too, not only the ones ahead — and a track Lyrion starts part-way (a seek, or Play after Pause) plays from that place. Lyrion's own stream is used only for what has no id, such as internet radio (Mallard helper 1.4.65, Mallard 0.5.0).
- Fixed - Mallard helper 1.4.64 runs the Tailscale engine that lets a player's settings through away from home (Audio Devices → the phone no longer answers "HTTP 403").
- Fixed - Away from home through Lyrion, a player's settings (Audio Devices → the phone) answered "HTTP 403": the Tailscale engine refused every address with a player's id in it. It now refuses only an encoded slash, backslash, dot or NUL.
- Fixed - The web page served by Lyrion came up blank, and the Shelf said it couldn't reach Mallard, over a slower link such as a VPN: large answers were cut short. Mallard helper 1.4.63 sends them as Lyrion sends its own pages.
- Fixed - Away from home, Play after Pause starts again where it stopped. Lyrion restarts a paused Qobuz or TIDAL track part-way, and sent the FLAC without its header, which the phone and the Opus maker couldn't read; the relay now puts the header back (Mallard helper 1.4.62, and the server's relay).
- Fixed - After the move, the command to remove the old server names its container by its id: with host networking the old one named the computer instead, and removed nothing. It also says which data volume can go once you're happy.
- Fixed - The move's "Add to Lyrion" adds the website's repository on a release build, so Lyrion keeps hearing of plugin updates once the old server is gone; the retired server still answers for its own repository meanwhile.
- Fixed - Random Album Radio now steps aside while Lyrion's own Don't Stop The Music is on for that player (it kept adding albums as well).
- Added - Mallard helper 1.4.26 browses Qobuz, plays from it and keeps its favourites itself (not used by the apps yet).
- Added - Mallard helper 1.4.27 says whether a streaming album is in your Qobuz or TIDAL library, and adds or removes it (not used by the apps yet).
- Added - Mallard helper 1.4.28 finds an artist's albums on your streaming services and an album's other versions (not used by the apps yet).
- Fixed - Mallard helper's search across your apps (Qobuz, TIDAL…) found nothing: it refused every search box.
- Added - Mallard helper 1.4.29 serves album covers (Lyrion's own, at any size) and finds a Pitchfork review's album in your library (not used by the apps yet).
- Added - Mallard helper 1.4.30 makes an artist's page: photos, biography and band members (not used by the apps yet).
- Added - Mallard helper 1.4.31 makes an album page's About: the year, the review and the Pitchfork score (not used by the apps yet).
- Fixed - Albums by artists with an accented name (Björk, Sigur Rós…) now find their Pitchfork score.
- Added - Mallard helper 1.4.32 finds cover pictures for an album (not used by the apps yet).
- Added - Mallard helper 1.4.33 saves a cover you choose and finds covers for albums with none, kept inside Lyrion (not used by the apps yet).
- Added - Mallard helper 1.4.34 shows record labels: the Labels screen, label of the week, label search and each album's label (not used by the apps yet).
- Fixed - A merged record label opened to an empty page from the Labels screen or search; it now shows its albums.
- Added - Mallard helper 1.4.35 finds record labels itself, from Lyrion's Qobuz information, MusicBrainz and iTunes (not used by the apps yet).
- Added - Mallard helper 1.4.36 merges and unmerges record labels (not used by the apps yet).
- Fixed - Merging record labels with an empty choice gave a server error; it now says what is wrong.
- Added - Mallard helper 1.4.37 makes and renames playlists (not used by the apps yet).
- Added - Mallard helper 1.4.38 shows Pitchfork's latest and best reviews and searches Pitchfork and Qobuz (not used by the apps yet).
- Added - Mallard helper 1.4.39 carries Smart Picks' way of choosing and its store, the first of five steps (not used by the apps yet).
- Added - Mallard helper 1.4.40 carries Smart Picks' Tune and how it picks the artists to start from, the second of five steps (not used by the apps yet).
- Changed - Smart Picks' "Why these picks" lists tuned genres and decades in name order.
- Added - Mallard helper 1.4.41 reads what Smart Picks asks ListenBrainz and MusicBrainz, and keeps its cache, the third of five steps (not used by the apps yet).
- Added - Mallard helper 1.4.42 plays, queues and saves a Smart Pick (its service's library, Listen Later), the fourth of five steps (not used by the apps yet).
- Added - Mallard helper 1.4.43 makes the day's Smart Picks itself, with "Not for me" and its settings (not used by the apps yet).
- Added - Mallard helper 1.4.44 carries Smart Picks' Tune, Why these picks and a pick's album page (not used by the apps yet).
- Added - Mallard helper 1.4.45 keeps the record of what you play (not used by the apps yet).
- Fixed - A damaged entry in the play history no longer stops new plays from being recorded.
- Added - Mallard helper 1.4.46 makes, keeps and restores backups inside Lyrion, in the same format as the server's (not used by the apps yet).
- Added - Mallard helper 1.4.47 gathers what the wall display shows for the playing album (not used by the apps yet).
- Added - Mallard helper 1.4.48 keeps the diagnostic log and gives it as a file with Lyrion's own logs, everything private taken out (not used by the apps yet).
- Added - Mallard helper 1.4.49 answers the apps' questions about Lyrion itself: its settings page, its preferences, the label folder depth (not used by the apps yet).
- Added - Mallard helper 1.4.50 says why Smart Picks found, or didn't find, its far-out pick (not used by the apps yet).
- Added - Mallard helper 1.4.51 lists, installs, updates and removes Lyrion's plugins itself, without touching any plugin it wasn't asked to (not used by the apps yet).
- Added - Mallard helper 1.4.52 offers its own updates through Lyrion's plugin list, and shows the Qobuz plugin's raw menus while diagnostics are on (not used by the apps yet).
- Fixed - Mallard helper no longer adds empty fields to the Qobuz rows it reads.
- Added - Mallard helper 1.4.53 serves the web app, the wall display and the Shelf from Lyrion itself, at Lyrion's address /mallard/ (the server keeps serving them as before).
- Added - Mallard helper 1.4.54: Lyrion's settings pages fit the app's frames when the plugin serves the app, as they do through the server.
- Added - Mallard finds Mallard in Lyrion too: the Wi-Fi search asks Lyrion's port (9000) as well as the server's (3390), and says which it found.
- Added - Mallard signs in to Lyrion when Lyrion has a password: it asks for Lyrion's username and password once, and keeps them.
- Added - Mallard: Lyrion's settings pages fit its viewer when Mallard runs in Lyrion, as they do through the server.
- Added - Mallard helper 1.4.55 keeps the phone's next tracks ready itself, away from home: as many as Mallard's cache-ahead count past the one playing, from your library, Qobuz or TIDAL, as Opus 256k (made by the plugin's own encoder) or the file itself bit-perfect. Mallard asks for Opus when that is what it is set to.
- Fixed - The phone's player refuses a malformed player address instead of reading it as zeros.
- Added - Mallard helper 1.4.56 makes each phone one of Lyrion's players itself ("This phone"), as the server did: Lyrion plays to it like any other player, and each track reaches the phone as the file itself (bit-perfect) or as Opus, with the phone's own volume. Not used by Mallard yet.
- Added - Mallard helper 1.4.57 carries its own Opus encoder for every system Lyrion runs on (Linux on PC, Raspberry Pi and other ARM boards, Windows, macOS), so it makes the phone's Opus with nothing else to install.
- Added - The Tailscale engine can be run by Lyrion's plugin: it says its control port in a file, stops itself when the plugin stops calling it, and lets in only your own devices and only the app's own pages. Each build is kept for the plugin to download on the `musicdnet-engine` pre-release.
- Changed - The Tailscale engine's gate lets Lyrion's cover pictures from streaming services through (their address is written inside the path).
- Added - Mallard helper 1.4.58 brings Lyrion away from home itself: switch Away from home on and the plugin downloads Tailscale for your system, checks it and runs it, and Lyrion joins your tailnet with no Tailscale on the machine. Only your own devices get in, and only to the app: never Lyrion's own pages, settings or file downloads. Mallard doesn't use it yet.
- Added - Mallard helper 1.4.59 can take over the server's Tailscale connection when you move from the server to Lyrion: Lyrion becomes the same machine on your tailnet, at the same address, with no new sign-in.
- Added - The server can move you to Lyrion: your settings, favourites, playlists, covers and Tailscale go into Mallard's plugin, then the server retires — it only says where Mallard went and how to remove it. A release does this by itself once Lyrion runs the plugin; a test build only when asked (POST /api/move).
- Added - Mallard and the web page follow the move by themselves: told the server has moved into Lyrion, they switch to Mallard in Lyrion (found on the Wi-Fi if need be) and say how to remove the old server. Settings → System → Move to Lyrion shows what's left to do — add Mallard to Lyrion in one tap — and starts the move.
- Fixed - A Qobuz search made while Lyrion's Qobuz was still starting no longer stops every later Qobuz search finding anything until the server restarts.
- Fixed - A Pitchfork review's page no longer carries the review's text in its title.
- Added - Mallard helper 1.4.24 fills Home's ListenBrainz For You and New Releases rows itself (not used by the apps yet).
- Added - Mallard helper 1.4.23 searches every app in Lyrion itself (not used by the apps yet).
- Added - Mallard helper 1.4.22 saves albums to Listen Later and fills Home's Listen Later rows itself (not used by the apps yet).
- Added - Mallard helper 1.4.21 draws Listen Later, Listening History, Pitchfork Reviews and ListenBrainz Fresh Releases as the apps' own screens itself (not used by the apps yet).
- Changed - Mallard helper 1.4.20 runs on every Lyrion 9 install, including ones with a minimal Perl, and needs only Perl 5.10.
- Fixed - Mallard helper sends empty counts as numbers, not text.
- Added - Mallard helper 1.4.19 browses every Lyrion plugin's menus itself, as the apps draw them (not used by the apps yet).
- Added - Mallard helper 1.4.18 says itself which streaming services Lyrion has and which are signed in, and explains the streaming albums in the library (not used by the apps yet).
- Added - Mallard helper 1.4.17 makes, reads and saves playlist shares itself (not used by the apps yet).
- Fixed - A shared playlist finds an album credited to several artists by the one artist the share names, and a share of a stored playlist carries each track's own track number.
- Added - Mallard helper 1.4.16 serves the Shelf's whole library itself (not used by the apps yet).
- Added - Mallard helper 1.4.15 runs Random Album Radio and the play-something buttons itself (not used by the apps yet; while the Mallard server runs, the server's radio does).
- Added - Mallard helper 1.4.14 answers your Home rows, feature switches and Dynamic Playlists itself (not used by the apps yet).
- Added - Mallard helper 1.4.13 answers the Player settings, rescan and reindex itself (not used by the apps yet).
- Fixed - Favouriting a streaming album that isn't in your library could add the library's first album to Lyrion's own Favorites instead.
- Added - Mallard helper 1.4.12 handles the heart (one album or several, mirrored into Lyrion's Favorites) and adding to or deleting playlists itself (not used by the apps yet).
- Added - Mallard helper 1.4.11 answers Now playing, the queue and every transport control itself (not used by the apps yet).
- Added - Mallard helper 1.4.10 can edit albums, merge and unmerge them and choose an album's main version itself (not used by the apps yet; while the Mallard server runs, the server keeps these).
- Added - Mallard helper 1.4.9 lists, opens and plays your playlists itself (not used by the apps yet).
- Added - Mallard helper 1.4.8 answers your Favourites list itself (not used by the apps yet).
- Added - Mallard helper 1.4.7 answers the Shelf's More by, the merged albums list and search status itself (not used by the apps yet).
- Added - Mallard helper 1.4.6 answers Home's Recently played and Album of the Day itself (not used by the apps yet).
- Fixed - Your favourites, Dynamic Playlists, Home picks, Smart Picks, radio settings, edits and merges are now kept in Lyrion too: the server sent them in a form Lyrion cut off at the first line, so it refused them.
- Added - Mallard helper 1.4.5 answers the library's browsing itself: artist pages, genres, decades, Not played lately and Random albums (not used by the apps yet).
- Added - Mallard helper 1.4.4 opens an album's page and plays albums and tracks itself (not used by the apps yet).
- Fixed - Mallard helper 1.4.3: your data with a letter outside plain English (an album by Björk, a title with "é") is kept in Lyrion too; 1.4.0 to 1.4.2 refused it.
- Added - Mallard helper 1.4.3 keeps its own copy of the library, with your edits, merges and versions, and answers search and the Library wall itself (the next step towards Mallard without Docker; the apps don't use it yet).
- Fixed - Lyrion kept showing the plugin's old name and description after the update; 1.4.2 shows "Mallard" and "A modern UI experience".
- Changed - The Lyrion plugin is shown as "Mallard", by MusicD Projects: "A modern UI experience", linking to the website (1.4.1).
- Added - Mallard helper 1.4.0 keeps your data in Lyrion: favourites, album edits, merges, versions, Dynamic Playlists, Home, settings, play history and Smart Picks are mirrored into the plugin, so a new or rebuilt server takes them back by itself (logins and API keys stay on the server).
- Changed - Mallard helper 1.3.0: the server reads each album's added date, format and genre straight from Lyrion's database through the helper, instead of sweeping every track (the first step towards Mallard without Docker).
- Fixed - A track played on the phone could stop part-way with "corrupted stream": the server could skip a stretch of a track it was still receiving or encoding.
- Fixed - Android Auto's lists no longer come up empty on a busy mobile connection: they wait longer and keep what was shown last.
- Fixed - Updating a Lyrion plugin from Mallard or the web page: Mallard helper's row offers Update only when Lyrion has one (or adds this server's repository when Lyrion's is behind), an update waits visibly for the restart instead of vanishing, and Restart waits for downloads to finish.
- Fixed - On an iPad, the Shelf's zone selector and volume open over the album view (they opened underneath it, the button only turning brass).
- Fixed - An album's Versions lists the same album on Qobuz and TIDAL as well as its other editions, in the web app and Mallard: a service's copy was hidden whenever your library had that album from anywhere, so Versions showed none.
- Changed - With Mallard helper 1.2.0 in Lyrion (offered under Plugins), whether a Qobuz or TIDAL album is in your library, adding or removing it, and playing, queuing or adding a Smart Pick go by the album's own id through the services' own code: quicker and exact. Without it, as before.
- Fixed - Mallard's Shelf shows your favourites under Favourites again (it said "No favourites yet" with favourites there).
- Changed - One tile per album, in the web app and Mallard, as Mandarin: the same album in your files and imported from Qobuz or TIDAL, or in another edition, is one album in the Library and every list, shown by its main version (the best copy, or the one you choose), its tile saying "3 versions". The others are under the album's Versions, and ⋯ on one of them makes it the main version.
- Fixed - An album's Versions lists Qobuz's and TIDAL's other editions (remasters, deluxe and special editions) as well as the library's, in the web app and Mallard: each service is searched for the artist and the title. As in Mandarin, the same title from another year with no edition words is another album, not a version, and each row says where it is from, its year and its quality.
- Fixed - Settings → LMS server → Plugins → Repositories says the Mallard helper version Lyrion really runs, in the web app and Mallard: "installed and working", or that Lyrion has an older one and to update it (it used to show the server's own copy's number).
- Fixed - The server's update notes, in the web app and Mallard (Settings → System), read as plain text: no "###", "**" or back-ticks, no sentence broken in the middle, and the whole of a release's notes rather than the first 600 characters cut mid-word.
- Changed - Mallard's test builds are 0.5.0-tN (versionCode 5000+N), above the v0.4.0 release (4999).

## v1.0.89

### What's new

- **Mallard helper**, Mallard's own small Lyrion plugin (optional): your Qobuz and TIDAL favourites read straight from
  their plugins, and their tracks kept ahead on the phone. Add it from Plugins → Repositories in the app, or in Lyrion
  with `https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml`. Lyrion's plugin updater keeps it up to date.
- **One search for everything**: your library and every app in Lyrion (Qobuz, TIDAL and the rest).
- **Every album of an artist**, and an album's **other versions**, from your library, Qobuz and TIDAL.
- **Add or remove** a Qobuz or TIDAL album from that service's library, on its album page.
- **Plugins as Mallard's own screens**: Listen Later, Listening History, Pitchfork Reviews, ListenBrainz Fresh Releases.
- **Home rows**: New Releases, ListenBrainz For You, Favourites, Listen Later, Wish List.
- **Smart Picks**: Tune, Why these picks, and picks found on TIDAL as well as Qobuz.
- **Backup and restore**, in Settings → System.
- **Android**: Music on device, and Android Auto.

### What's changed

- The web app's album page is Mallard's; a sideways tablet or an opened fold shows three columns.
- The side menu has a new order, and its Qobuz and TIDAL open their full pages.
- Away from home, the phone holds the whole playing track (up to 30 minutes).
- The server hears Lyrion's changes at once, and asks it far less often.
- YouTube is gone from the wall display.

### What's fixed

- The phone no longer starts playing by itself when it moves between Wi-Fi, mobile data and the VPN.
- A Qobuz album in your library no longer flips to "not in your library" now and then.
- Qobuz and TIDAL come back to the side menu within seconds after a restart or update.
- Screens no longer reload when you come back to them.
- What you start shows in the player at once, and Smart Picks show on Home as soon as they are made.

## Mallard v0.4.0

- Added - Music on device: a folder of music on the phone, on Home, played on the phone.
- Added - Android Auto: Random albums and Smart Picks in the car.
- Added - One search for everything, an artist's albums on Qobuz and TIDAL, an album's other versions.
- Added - Add or remove a Qobuz or TIDAL album from its library; backup and restore; Smart Picks Tune and Why.
- Changed - Away from home, the whole playing track is held, and Qobuz and TIDAL tracks are kept ahead (Mallard helper).
- Fixed - Playback no longer starts by itself when the network changes.
- Fixed - Screens no longer reload when you come back; Qobuz and TIDAL return to the side menu within seconds.

## v1.0.88

### What's new

- Shelf: a Types tab — Albums, EPs, Singles, Compilations, Live and more, from Lyrion's own tags (Lyrion 8.4+).
- Shelf: leave things out — tap a tile once to choose it, again to leave it out, again to clear it. Albums, but not
  Compilations or Live, is three taps.
- Shelf: Decades or Years — the Years tab lists single years as well as decades.

### What's changed

- It's called Mallard: in the browser tab, on an iPhone's home screen, on the wall display and in the Android app.
- A new README and website, with the name up front.

### What's fixed

- Nothing this time.

Lyrion keeps only the first release type a file names, so an album tagged "album; live" counts as an Album, not Live.

## Mallard v0.3.0

- Added - Shelf: a Types tab (Albums, EPs, Singles, Compilations, Live and more), from Lyrion's own tags.
- Added - Shelf: tap a tile again to leave it out — Albums, but not Compilations or Live.
- Added - Shelf: the Years tab lists single years as well as decades.
- Changed - The server is called Mallard throughout the app.

## v1.0.87

The first release of MusicD LMS Remote as it is now: the server, the web app, the wall display and Mallard v0.2.0 for
Android, one design across all of them — and a new [website](https://meltface-80.github.io/MusicD-LMS-Remote/) and README.
New and least tested, so please try them and report what you find: **This phone** (Mallard as a Lyrion player of its own,
named after the phone, at home and away — Opus 256 kbps at 24-bit/48 kHz or bit-perfect, gapless, volume levelling on
the phone), **going away and coming home** (Mallard follows from Wi-Fi to mobile data and back on its own), **tracks kept
ahead** on the phone (your own music files, from the music folder mounted into the container), **a USB DAC** on the
phone, and **Tailscale built in** to the server and Mallard. Also new: Now playing shows the quality of what is playing
in every room, with the volume levelling applied; and a **diagnostic log**, off unless you switch it on (Settings →
System), with the server's, Mallard's and Lyrion's own logs in one file — attach it to any report. Plugins (Apps &
radio, installing plugins) are in beta. Known limits: a Qobuz or TIDAL track is held one ahead on the phone, as Lyrion
hands its players one track ahead; without the music folder mounted, tracks ahead come through Lyrion's download, which
some servers never answer.

### Changes

- Changed - The README and the [website](https://meltface-80.github.io/MusicD-LMS-Remote/) are new, written for this release: the site in Mandarin's style — a contents page and a page per topic (downloads, install with the Docker configurator, the apps, configuration, features, This phone and away from home, plugins, how it works, logs, troubleshooting) — with a Buy Me a Coffee button on the README and every page, as Mandarin's.
- Added - Diagnostic logging (owner request: "a full sweep covering everything … capture all Lyrion logs also … off by default, a user turns it on if they feel they are having trouble"), as Mandarin's, adapted to Lyrion. Settings → System → Diagnostic logging, in both apps, one switch, off unless switched on. On, the server logs in detail and writes a snapshot of what it holds every five minutes; Mallard sends it its own lines (screens, taps, every request with its time, playback, errors and crashes) under the phone's name, and the web app its page errors. Log → Download gives one text file: a header (versions, Lyrion, the players, when Lyrion last stopped answering), the server's log, Lyrion's own server.log and scanner.log, and on Mallard the phone's recent lines — saved to Downloads/Mallard on the phone (Android 8 and 9 ask where), and through the browser from the web app. Every line leaves out passwords, keys, emails, and internet and Tailscale addresses (lib/scrub.js, the twin of Mallard's LogRedact).
- Added - Now playing shows the quality of what is playing, in every room and on This phone (owner request), in both apps: Mandarin's line under the album — the track's own format ("FLAC 24/96", "ALAC 16/44.1", "MP3 320 kbps", "DSD 2.8 MHz"; a lossy file never claims a depth), This phone away with Opus "Opus 256 kbps · 24/48" and bit-perfect the file's own quality, and " · ReplayGain −6.2 dB" while the player's volume levelling applies a gain (the track's or the album's, as its mode says; on This phone the gain Lyrion sent with the track). The mini player's short form is the format alone ("FLAC 24/96", "Opus 256").
- Changed - Plugins are marked Beta (owner: they are a work in progress): a small brass Beta pill beside Apps & radio (Mallard: Apps and Radio) in the side menu and Settings → LMS server → Plugins, and a line at the top of their screens saying they are still being worked on, in both apps.
- Changed - This phone goes by the phone's own name (owner request): the name given it in Android's settings (About phone → Device name), else its maker and model — in the zone pickers, on Now playing, in Audio Devices and in Lyrion — rather than "This phone", which is left only for a phone the server hasn't heard from since it started.
- Changed - The web app's Settings → Playback and → Player settings are one page, Audio Devices, as Mallard's and Mandarin's (owner: the two apps are copies). At the top the zone the screens play in; under it every Lyrion player as a card — its icon, name, model and Playing / Paused / Idle / Off / Offline — and a tap opens its own page: On, random album radio, its name (renamed in Lyrion), About, then Lyrion's settings for it (shuffle, repeat, Don't Stop The Music, crossfade, volume levelling, volume control, on power on, sync).
- Fixed - This phone's tracks kept ahead hung on Lyrion's download, which on the owner's server never answers (`curl` to `/music/<id>/download`: no status, no byte in 30 s), and each try could leave an Opus encode waiting for ever. The server now reads them from the music folder mounted into the container (`MUSIC_DIR`, read-only, the mount the label scan already uses), finding each track by the tail of the path Lyrion has for it; without a mount it still asks Lyrion's download, but gives it 6 s to answer and, when it doesn't, stops asking for 10 minutes and says so at once. An Opus made from Lyrion's address gives up when its input goes quiet. A track from a streaming service's album in the library (Qobuz's online library: an ordinary id, a `qobuz://` address) is never fetched by id or kept ahead — there is no file, and Lyrion's download never answers for one; it plays as the stream Lyrion sends the phone's player, the playing track and the next one.
- Fixed - This phone stayed silent, buffering, with each track's fetch ending after 15 s (owner report, both qualities): it fetched each track by its id through Lyrion's download, which never delivered, while the same track had reached the phone's player in a second. The phone now plays the bytes Lyrion sends its player (or their Opus), and plays a track by its id only when it already holds the whole track in its cache. The server's log says how many bytes Lyrion sent for each fetch. The phone's player takes Mandarin's settings for it: an 8 s read timeout, the playing track held whole ahead (up to 5 minutes or 48 MB), and 40 quick retries of a fetch that fails.
- Fixed - This phone played nothing, at home or away (owner report: "reaches 2 seconds, restarts, no audio"): the server's compression held back the phone's command channel, because Android asks for gzip by itself, so the phone never heard which track to play while Lyrion went on as though it did. The channel and the phone's tracks are no longer compressed.
- Changed - Mallard: this phone's own settings — Stream away as, the tracks cached ahead on Wi-Fi and on mobile data, the cache's size, what it holds and Clear — are on its own page, Settings → Audio Devices → This phone (owner request), not in Away from home, which now says where they went. They were and are kept on the phone, each phone its own. The page no longer says Lyrion knows it as “” when Lyrion has no name for it (its player runs only while chosen): it says it is named after the phone.
- Added - This phone's playback is logged end to end (owner report: "reaches 2 seconds, restarts, no audio", with nothing in the log to say why): what Lyrion tells the phone's player and what it answers, each track handed to the phone and how (by its id or as the player's bytes), each track the phone fetches with its status and time, and what the phone's own player does — buffering, playing with the format, gain and volume, ended, its errors and the fallback — sent by Mallard into the server's log (`docker logs`).
- Fixed - `/api/lms/outages` saw nothing (owner report: `"recent":[]`): the LMS client copied a fixed list of settings and left the watch out, so no command ever reached it and no outage could have been logged. It now sees every command.
- Fixed - This phone played nothing (owner report). Since the tracks became cacheable, away with Opus the server encoded a track's WHOLE Opus before sending the phone a byte, and on a small server that takes longer than the 15 s the phone waits, so every track failed and was skipped. The Opus is sent as it is made again (its first bytes at once), and kept once made. A track that won't play by its id, for any reason, now plays as the player's own stream instead of being skipped, and the reason is logged. A track kept on the phone at home no longer asks the home address for its rest away.
- Changed - Mallard: Settings → Playback and → Player settings are one page, Audio Devices, as Mandarin's (owner request). At the top the zone the screens play in; under it every Lyrion player as Mandarin's cards — its kind's icon, its name, its model, Playing / Paused / Idle / Off / Offline — and a tap opens the player's own page: On (Lyrion's power), random album radio, its name (renamed in Lyrion), About, then Lyrion's settings for it (shuffle, repeat, Don't Stop The Music, crossfade, volume levelling, volume control, on power on, sync). `/api/zones` now carries each player's model, power and connection for the cards.
- Added - When Lyrion stops answering and comes back (owner report: "Lyrion keeps restarting/crashing"), the server logs how long it was gone and what it was asking of Lyrion at the time — the commands in flight and the last ones before — and keeps the last 20 at `GET /api/lms/outages`; an answer slower than 5 s is logged too. The background read of the whole track table (dates, formats, genres) now asks one page of 500 at a time instead of three of 1,000 at once, so Lyrion, which does one thing at a time, is never held up by it.
- Added - This phone keeps the next tracks of its queue on the phone ahead of time, as Mandarin does (owner request: "add caching like Mandarin has"): 20 on Wi-Fi and 10 on mobile data unless chosen, in a cache of 2 GB unless chosen (Settings → Away from home → This phone, with what it holds now and Clear), so they play without the network — through a dead spot, or on mobile data without using any — and a track played again is already there. Each is kept in the form the phone plays where it is (the file, or away its Opus); the playing track comes first, the ones ahead wait while it is short. The server makes each track's Opus once and keeps it (2 GB, least recently used first). A streaming service's track, or one started part-way, plays as before, uncached.
- Fixed - Going away from home is smooth, as Mandarin's (owner report: on mobile data Now playing stayed on the WiiM Pro Plus, and "Can't reach MusicD LMS Remote" showed). Away, whatever room a screen was opened on, what it asks and sends goes to This phone (Mandarin's AwayRoom), so Now playing, the mini player and every button follow the phone at once with nothing chosen by hand; Now playing names it "This phone". The reach banner no longer shows while the way is changing to away, nor on one missed look (two in a row, Mandarin's rule), and says "Can't reach the Mallard server", with advice for home or away. At home the phone's Tailscale stays joined while Mallard is on screen or This phone plays, so the switch to away is at once; a Wi-Fi lost is looked at within a third of a second even when the mobile data arrive at the same moment.
- Changed - This phone works as Mandarin's phone zone (owner: "look at Mandarin and how it does it"). The phone gets ONE FILE PER TRACK, queued on its own player, never a continuous stream: the server is the phone's own Lyrion player for every choice, Lyrion sends it each track as the file, and the phone plays the file itself — at home always, and away with Bit-perfect chosen — or, away with Opus chosen (the default), Opus 256 kbps made per track from that file with Mandarin's settings (soxr to 48 kHz, from float), played at 24-bit/48 kHz. The "Lossless (FLAC 24-bit/48 kHz)" stream is gone (owner: "lossless 24/48 isn't lossless if the server downsamples from 24/192"), and with it squeezelite (no longer in the Docker image): Stream away as offers Opus 256 kbps · 24-bit/48 kHz and Bit-perfect (untouched). Lyrion's volume levelling (ReplayGain) comes with each track and is applied on the phone, as Mandarin's; with none, the samples are untouched.
- Changed - This phone's volume is the phone's own (owner: "as per Mandarin, the this phone zone is to be set fixed 100% in LMS … and volume changes take place with the phone's volume control"). The server sets every phone's player to LMS's "output level fixed at 100%" (digital volume off, level 100) in all three modes, and in Mallard every volume control on This phone — the volume buttons, the lock screen, the slider and its − / +, the Shelf's — moves the phone: Android's media volume, or the USB DAC's level under USB direct (its own hardware control in Untouched, so it stays bit-perfect). They used to go to LMS, which ignores them at fixed volume, so the buttons did nothing. Untouched no longer passes LMS's volume to the DAC.
- Added - This phone at home too (owner: "this phone zone should also be available on the same subnet as Lyrion, as Mandarin"). Mallard names itself to the server (X-Mallard-Device), which lists its own player as "This phone" among the rooms, running or not; choosing it starts the phone's player and plays here (Stream away as applies), and choosing a room stops it again.
- Fixed - Away from home, the room kept for home was overwritten with the phone's own player by the notification's service, so home again the screens came back to This phone instead of your room.
- Changed - Away from home, Opus 256 kbps is 24/48 end to end (owner: "confirm the transcoding to Opus 256kbps is 24/48"). The server already encoded from 32-bit float at 48 kHz (now pinned: `-sample_fmt flt`), but Mallard decoded with Android's own Opus decoder, which gives 16-bit. Mallard now carries Mandarin's: Media3's Opus decoder over its own libopus 1.5.2 (SHA-pinned, built with the app), which decodes to float — so the phone, and a USB DAC through USB direct, get Opus at 24-bit precision and 48 kHz.
- Added - Away from home, Untouched: bit-perfect to the phone, for a USB DAC (owner request: "it sends the stream untouched … and passes it on untouched to Mallard"). Settings → Away from home → This phone → Stream away as → Untouched. The phone's LMS player is then the server's own Slimproto player (in place of squeezelite, same player in LMS, same queue): LMS sends it each track as the file's own bytes — FLAC, WAV, ALAC, Ogg, Opus and MP3 each as themselves, at their own rate and depth up to what the DAC takes — and it hands each one to Mallard untouched, which plays them as a gapless playlist through the USB DAC and reports where it is, so LMS's progress, track changes, pause, skip and seek behave as with any player. Nothing is done to the samples (so no volume levelling in this mode). Routes: `GET /api/phone/events`, `POST /api/phone/report`, `GET /api/phone/track`; `SLIMPROTO_PORT` for an LMS off 3483.
- Added - Mallard: a USB DAC away from home (owner request: "support for lossless/bitperfect playback via usb dacs, like Mandarin"). Mandarin's own USB Audio Class driver, ported: with USB direct on (Settings → Away from home → USB DAC) the phone's stream goes to the DAC through it — UAC1 and UAC2, at the stream's own rate and the DAC's deepest depth, paced by the DAC's feedback — with Android's mixer out of the way. Allow (Android asks once), what the DAC says it takes, Fixed volume (the DAC at full), the DAC's level and its limit (the phone's volume buttons step it too), what it is fed now, and Copy diagnostics. The DAC pulled out mid-song stops the sound rather than move it to the loudspeaker. The untouched (bit-perfect) stream from the server follows; until then the lossless stream is FLAC 24-bit/48 kHz.
- Changed - Web: the search bar no longer shows permanently on a phone or a tablet (owner: "that's what the magnifying glass is for"). The bottom bar's glass opens it with the cursor in it; its ✕ clears the words, and tapped again with none closes it; a tap elsewhere on the screen closes it while it is empty. Home then has no top bar but the status bar's strip, as Mandarin's page. A desktop keeps its field in the bar.
- Added - Mallard away from home plays to the phone itself (Mallard's half of the phone's own player; owner request, as Mandarin): the moment it goes away through its own Tailscale it says hello, the server starts this phone's LMS player, and every screen shows and plays in that player alone ("This phone") — the home rooms leave the picker, and the lock screen follows it. Its sound plays from the server's stream (a background media player, PhoneStreamService, with its own notification and Stop). Home again: goodbye, the stream stops, and the screens are back in the room kept for home, which going away never overwrote. Settings → Away from home → This phone: Stream away as Opus 256 kbps or Lossless (FLAC 24-bit/48 kHz).
- Added - A phone away from home gets an LMS player of its own (server half; Mallard's half follows). On a phone's hello the server runs squeezelite for it — a real LMS player named after the phone, its MAC fixed per phone so LMS keeps its settings — so LMS plays to it losslessly and every LMS player setting applies: volume, ReplayGain levelling, crossfade, Don't Stop The Music. Its sound (to stdout, resampled to 48 kHz) is read at real time and made into one continuous Ogg stream for the phone: Opus 256 kbps, or lossless FLAC 24-bit/48 kHz. Over the tailnet, from the phone that said hello, the zone list is that player alone, as "This phone". The Docker image now installs squeezelite and ffmpeg. Routes: `POST /api/phone/hello`, `GET /api/phone/stream`, `POST /api/phone/bye`.
- Added - Mallard: Qobuz, as the web app's Browse Qobuz — a side-menu row under the plugin's own name while the server's Qobuz plugin is signed in (`/api/services`), walking its menus a level at a time (categories as rows, albums as tiles with the account favourite's ＋ / ✓), and an album's page: Play Now, Add to queue, ＋ Add to Qobuz / ✓ In Qobuz, its tracks (a tap plays that one). Search's Qobuz albums now read this server's answer (they came back with no artist or cover) and open there; their ＋ adds them to the account, where both used to say "open it from the page".
- Added - Mallard: Labels, as the web app has it — a side-menu row (while Record labels is on) to every label as a tile, its logo or its name in words, with its album count and "N merged". A tap opens its albums with Set logo (Discogs' logos, or a pasted address); a long press picks labels to merge ("Merge N into …"), and "N merged" undoes one. While the scan runs it says how far it has got; with none found, Rescan now. Settings → Labels gains the web's Label album order, Minimum albums per label and Force rescan.
- Added - Mallard: save the Library's view as a Dynamic Playlist, and edit one's rules, as the web app does. The Focus sheet's foot is Clear all · Save as Dynamic Playlist · Show albums; Save asks for a name (suggested from the rules on, as the page's) and says what it plays. A Dynamic Playlist's page gains Edit rules: its rules open in the Library's Focus with its Order and Playlist size first, and Save changes writes them back; dismissing the sheet puts your own view back. Unlike the web's Edit, it keeps the playlist's size and order rather than resetting them to 100 / Album order.
- Added - Mallard: Edit album, as the web app has it — the pencil left of Share at an album page's top right opens the same editor: Title, Artist, Year; Artwork (Find artwork lists the covers found, a tap picks one, or paste an address); Remove edits (when it carries some), Cancel, Save. Kept in the app's database; files and LMS never touched. What is saved shows at once on the page and on the walls. `/api/album` now says `edited`, so both apps know when to offer Remove edits.
- Added - Mallard: Add to playlist, as the web app has it — from the albums' multi-select (every track of the picked albums), the tracks' multi-select on an album's page, and (new in both senses) an album's ⋯. The same sheet: what is being added, "+ New playlist…", then Existing; the same toasts ("Added 12 tracks to new playlist “Road”", "existing …" when the name was taken, "(2 skipped)"), and the selection let go whatever came of it.
- Changed - The web page has Mallard's bottom bar (owner: the two apps are exact copies): Menu, Home, Library, Shelf while it is on, and Search, evenly across the foot of the screen on a phone or a tablet (never with a mouse), with the mini player lifted above it and the top bar's menu button moved into it. It steps aside for an album's page and Now playing, and while the side menu is open, as the mini player does. Geometry: the mini player's lift is a variable inside its one `bottom`, so the home-indicator inset is still applied once (`lib/safearea.test.js`); nothing here touches a top inset.
- Added - Mallard has its own Tailscale (owner request: "No Mallard android app tailscale login yet"), as Mandarin's phone does: Settings → Away from home → This phone signs the phone in to Tailscale (the same engine as the server's, `musicdnet/`, built into the APK for 64-bit ARM by `mallard.yml`). Away from home — the saved address not answering over the Wi-Fi, or no Wi-Fi — Mallard then reaches the server through it by itself, at the server's tailnet address, which the server says in `/api/status` and Mallard remembers; at home the engine is stopped. It uses its own local port (34390), not Mandarin's, so both apps can be away on one phone. The server answers `/api/ping`, the engine's probe.
- Changed - The Shelf's switch lives in Settings → Wall display in both apps (owner: "Shelf isn't in wall display"); its own Settings row is gone, which saves a row. In Mallard, switching it on also puts Shelf in the bottom bar between Library and Search, as Mandarin's row does (`NavShelf`), as well as in the menu. The web app has no bottom bar, so there it is in the menu.
- Removed - Away from home is no longer in the web app's Settings (owner decision): the server's built-in Tailscale is managed from Mallard. The server side is unchanged.
- Added - Plugin repositories (owner request: a developer's own plugins to try). Settings → LMS server → Plugins has a third tab, Repositories, in both apps: LMS's extra repository addresses, each with Remove, and a box to paste a new one's .xml address. The server saves LMS's own plugin page with the list changed (LMS keeps only `http(s)://….xml`, the same rule both apps check before sending), LMS reads the repository, and its plugins appear under Available under the repository's name, ready to install.
- Fixed - Gentler on LMS (owner report: Lyrion stuttering and restarting). While LMS scans — an online-library import is the heaviest thing it does — this server no longer rebuilds its index on every album-count change (each rebuild re-read the whole track table, every 5 minutes for the length of the import); it rebuilds once when the scan ends. The Qobuz label lookup through LMS's album info now asks one album at a time, 1.5 s apart, never while LMS scans, stops after five failures in a row, and remembers the albums LMS had no label for (asked again after 30 days) instead of re-asking them all on every rebuild.
- Changed - LMS's own settings pages — a plugin's Settings, and Lyrion's classic settings — open in Mallard's look in both apps: the dark ground, Manrope, each setting's name and note as Mallard's rows, Mallard's input boxes, brass radio buttons and a brass Save Settings. Material's pages keep their own look
- Changed - Mallard's Settings has one row fewer: the server's address (and Change) is now at the top of Settings → System, and the separate Mallard row is gone (its version line was already in System)
- Fixed - Genres were missing everywhere (the Shelf's Genres tab, the Library's genre filter): LMS's album list carries no genre, so each album's genre is now its first track's, read in the background sweep that already reads dates and formats
- Added - Record labels for Qobuz albums come straight from LMS's own album info (the Qobuz plugin's "Music Label", as Material shows it), so Labels and the Shelf's Labels tab fill in minutes rather than after hours of web lookups
- Changed - The web app's Home starts as Mallard's: the date and "Good evening", then Random Album beside the Album of the Day, then Not played in 6 months with its albums only. In the Mallard theme every Home row is a single row on tablets too
- Fixed - Artist biographies (and reviews) from LMS's Music & Artist Information plugin broke mid-sentence at every line of the source text, in both apps; their lines are joined back into paragraphs
- Added - Away from home, built in: Tailscale is part of the server's Docker image. Settings → Away from home (web app and Mallard) signs it in once (or set `TS_AUTHKEY`), and the server is on your tailnet by itself — nothing to install on the machine, no ports opened, ordinary bridge networking. Only your own devices on the tailnet are let in. `TS_HOSTNAME` names it, `TAILSCALE=off` leaves it out
- Changed - The Shelf's switch has its own row, Settings → Shelf, in both the web app and Mallard (as Mandarin's), instead of sitting inside Wall display, and Mallard can now switch it on
- Fixed - Mallard's Server settings showed Material's "Basic Settings" with nothing under it: Material's pages only lay out inside Material's own app, so Mallard now opens Material's settings the way Material does (its app with the server-settings dialog open)
- Fixed - The LMS proxy dropped the body of JSON requests (Material's live updates and JSON-RPC calls arrived empty), because the server had already read them
- Changed - Mallard opens LMS's settings pages inside the app (Settings → LMS server → Server settings, and a plugin's Settings), with Back stepping back through the pages, instead of in the phone's browser. The web app is unchanged
- Added - Mallard's Shelf has the web Shelf's Labels: a Labels tab (each label with its covers and count) and the "By label and catalogue №" order, with the label on the case's line
- Changed - The Shelf's Types tab shows only when something says what kind of release an album is, which LMS never does, in both apps
- Added - Mallard's side menu has the web app's collections: Merged albums (with Unmerge), Smart Picks, Dynamic Playlists (each playlist's albums, Play now, Add to queue, Delete), Playlists (tracks with covers, Play now, Add to queue, play from a track, Delete for your own playlist files) and Import a playlist (paste a share, see what matched and what's missing, save it). The rows and their icons are the web menu's, and Shelf and Smart Picks follow the server's switches as the web menu does
- Changed - The web app's Settings is drawn as Mallard's: full screen, the brass close or back disc before the title, a flat list with Mallard's own icons and words, compact buttons in the panes, and "MusicD LMS Remote v…" with View on GitHub at the foot
- Fixed - The web app's side menu head is solid, as Mallard's is, so the rows no longer show through it when the menu scrolls
- Added - Mallard installs LMS plugins too: Settings → LMS server → Plugins, the same list, buttons, warning and Restart LMS as the web app
- Added - Install LMS plugins from the web app: Settings → LMS server → Plugins lists what is installed and what LMS's plugin repositories offer, with Install, Update, Remove, Enable / Disable, each plugin's own settings, and Restart LMS to apply. It works through LMS's own plugin page, so LMS downloads and checks every plugin itself, and asks once (as LMS does) that you accept plugins are third-party software
- Changed - The LMS settings-page lookup (`/api/lms/settings-info`) moved into `lib/lms-settings-routes.js`, and now sends LMS's login when it checks for Material
- Added - The web app browses every LMS plugin, as Mallard does: Apps & radio in the side menu — each plugin's menus, search in its own words, play now, play next or add to the queue on the chosen player, settings choices, links. A plugin that doesn't answer says so
- Added - Away from home, first step: the README and the Pages site say how to use Mallard and the web app anywhere with Tailscale, no ports opened
- Changed - The web app looks as the Mallard app does: a new default theme, Mallard — graphite and brass, Manrope with titles in Young Serif, brass buttons and icons, Home's rows titled in small brass capitals, the mini player's progress as a level meter, and Mallard's mark and name at the head of the menu. The other four themes stay in Settings → Appearance
- Added - Mallard has the Shelf too: Shelf in its side menu while the Shelf is switched on in Settings, the same racks, choices and orders as the web page, turning a case over into Mallard's own album screen
- Fixed - Mallard's Settings → LMS server → Server settings opens Lyrion's own settings pages (Material's when installed), not the web app's Home
- Fixed - Google Play Protect still blocked Mallard as harmful once signed with the private key. Mallard no longer installs its updates itself: Update opens the new APK in your browser, which downloads and installs it, so Mallard needs no permission to install apps
- Added - Shelf: the whole library as a record shop's racks, full screen at /shelf — flick through the spines, narrow by genre, artist, decade, label, format or favourites, file it by artist, label, year or at random, turn a case over to see its tracks and play it on any player. Off by default: Settings → Wall display → Shelf, then it is in the side menu (Mallard's Shelf follows)
- Changed - Mallard's update offer lists only what changed in Mallard, whole lines, never cut off mid-sentence
- Fixed - Google Play Protect blocked Mallard 0.2.0-t32 as harmful: it was signed with the public test key while asking to install its own updates. Every published Mallard is now signed with the owner's private key, as Mandarin is (one-time: uninstall the old Mallard, then install the new one)
- Added - Mallard updates itself, as Mandarin's app does: Home offers a newer build (Update / Later) and Settings → System has a Mallard row beside the server's. Test builds are offered each new test build; the download is checked against its SHA-256 before Android installs it over the top
- Changed - Mallard has its own mark, on the Android app, the web app (installed or not), the share card and the Pages site: half the MusicD duck in Mandarin's brass beside half of Lyrion's waveform in its green
- Added - Mallard has the Share card: Share on the album screen and on Now playing, with Copy image and Download (to Pictures/Mallard)
- Changed - The web app's Share card is redrawn to match Mallard's, the two now being one design (Mandarin's): the cover softened as the ground under a glass pane, a larger cover, the release, title and artist, the album's review across the card with whose words they are, Pitchfork's score and Best New Music, and the MusicD duck in the corner. The card appears at once and fills in the year and review as they arrive
- Added - Test builds from `dev`: the server image `ghcr.io/meltface-80/musicd-lms-remote:dev` (named, e.g., 1.0.87-t1) and Mallard's `mallard-test.apk` (0.2.0-tN), each published once CI passes. A test build says so in Settings → System and is updated by pulling `:dev` again, never by the in-app updater
- Changed - Releases are cut only when asked for (a `v*.*.*` tag on main, or Run workflow), never by a merge
- Changed - Quality gates from Mandarin: a file-length ratchet, `@ts-check` + `tsc`, and ESLint against a shrink-only baseline, run by a pre-commit hook and by CI on every push and pull request
- Changed - The online-library explanation (`/api/library/online`) and the build stamp moved into modules of their own (`lib/onlinelib.js`, `lib/build.js`)

## Mallard v0.2.0

- Added - Mallard v0.2.0, the first release of the Android app for MusicD LMS Remote: every screen of the web app, controls on the lock screen and in the notification, and a home-screen widget.
- Added - This phone: Mallard as a Lyrion player of its own, at home and away from home — Opus 256 kbps at 24-bit/48 kHz or bit-perfect, gapless, Lyrion's volume levelling on the phone, the phone's own volume, and the next tracks kept on the phone.
- Added - Away from home over Tailscale, built into the app: no Tailscale app needed, and Mallard follows from Wi-Fi to mobile data and back on its own.
- Added - A USB DAC on the phone, bit-perfect through Mallard's own USB audio driver.
- Added - Now playing shows what is playing and how ("FLAC 24/96", "Opus 256 kbps · 24/48"), with the volume levelling applied; This phone goes by the phone's own name.
- Added - A diagnostic log, off unless switched on (Settings → System), saved to Downloads/Mallard: the server's, the app's and Lyrion's own logs in one file.
- Added - Audio Devices, the Shelf, Apps & radio, installing Lyrion plugins, Share cards, and updates offered on Home and in Settings → System.

## v1.0.86

- Added - Settings → LMS server says how many Qobuz / TIDAL albums are in the library and, when there are none, why (LMS's Online Music Library off, or its per-service import switched off), with Import now
- Fixed - Albums LMS imports from a streaming service in the background now appear without a rescan (the album count is watched)
- Added - Mallard, the native Android remote (`android/`), with Apps and Radio browsing every LMS plugin
