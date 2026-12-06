# Changelog

What each version of Mallard changed: Mallard in Lyrion (the plugin, its web app and the wall display; numbered as the
plugin from v1.5.26, the Docker server's last version was v1.0.90) and the Mallard App (Android). Work merged into `dev` goes under `## Unreleased` until the owner says to cut a version; then that heading is
renamed to the version and the Release workflow's notes are taken from it. Lines start Added / Changed / Fixed /
Removed. Versions before v1.0.86 are described in their GitHub releases.

## Unreleased

- New - Albums imported into Lyrion’s library from Spotify (Spotty) and YouSee/Telmore Musik wear their service’s mark and say "from Spotify", "from YouSee" or "from Telmore" instead of looking like your own files, and the Library’s Source filter and the online library’s counts list them (both apps).
- Fixed - Mallard's volume for another phone's room (slider, − and +) stays where it is set instead of springing back to the old level, and − and + move a phone whose volume has coarse steps.
- Changed - A phone's page in Settings → Audio Devices says its volume is the phone's own instead of offering Lyrion's Fixed/Variable choice, which never changed its sound and went back to Fixed after each update. In both apps.
- Changed - Split screen on a tablet held sideways shares the screen half and half, as on an opened fold, in both apps (the left side was a phone's width).
- Fixed - The Shelf's album view on the web page has only the brass back button at its top left, as the Android app has, on every screen: no × at the top right on tablets and computers, and no "Remote" button under it in split screen.
- Changed - Every mini player and the Shelf's bar keep the zone's volume at the foot of the zone menu, with no volume button of their own, on every screen in both apps; its − and + sit a little further apart and higher above the slider. Now playing keeps its own volume button, and on the web page its volume sheet is the Android app's. Fixed - the web page's volume slider dot sat above the line on iPads.
- Changed - Held landscape on a tablet or a computer, the bottom row and the mini player sit side by side at the foot of the screen (half and half on a tablet, a quarter and three quarters on a computer), 15% taller, and the mini player has previous, play/pause and next, as Now playing. In both apps.
- Changed - The mini player's zone menu ends with the zone's volume (when it isn't fixed at 100%), in both apps and on every screen. On a phone the mini player is play/pause, next, the track and the zone, with no volume button.
- Changed - On a tablet held upright, the web page's Shelf is the scrolling list of albums, as on a phone. A fold opened out, landscape and computers keep the flicking shelf.
- Fixed - The volume of a phone playing as one of Lyrion's players (This phone) can be set from another device: its slider shows the phone's own level and moves it, including a USB DAC Mallard drives (both apps and the web page).
- Fixed - Resuming a paused track on a phone playing as one of Lyrion's players (This phone) carries on where it paused. Lyrion used to restart the track, and a Qobuz track that failed to reopen skipped to the next one.
- New - Tap a track still to come in the queue for Play from here, Play next, Move to end or Remove, in the same style as a played track's options (both apps).
- New - The queue keeps the tracks already played, above Now playing under "N played earlier" (both apps). Tap one for Play next, Play from here or Add to queue, in the zone chooser's style; long press, or the ⋯'s Select played tracks, to choose several and put them back in together.
- Changed - On tablets and desktops (the web page, and Mallard in landscape) the Shelf starts just below the Remote and Wall Display buttons, with no empty strip above the spines.
- New - On a phone held upright (Mallard and the web page) and in split screen's Shelf, the Shelf is a list you scroll up and down: each album a row with its cover, artist and album, and at the right its genre over its quality and year. A tap opens the album; Spin turns the list and marks the album it lands on.
- New - Tapping the wall display now also shows a Shelf button at the top left (while the Shelf is on) and a Remote button at the top right, in the Shelf's button style.
- Changed - The wall display's track, artist and album are in Now playing's type (the serif title, the artist in brass, the album under it), and its progress is Now playing's level meter with the times under it.
- New - The wall display's controls bar has a zone chooser: pick the zone the display shows, or Follow the music. It changes nothing that plays. The bar is now in the Mallard look.
- Changed - In split screen, the Shelf beside the remote shows only its own row and Spin: the transport, zone and volume are on the other side already, and the Wall Display button is gone there. Web tablets and computers, and Mallard on tablets.
- Changed - The Shelf's zone menu and volume are now the mini player's, on the web page and in Mallard: All zones, Play on, Group zones and Device power, the same volume panel, and the zone and volume buttons in brass.
- Changed - The plugin reads the library for its index in a separate helper program instead of on Lyrion's own thread, so Lyrion stays quick after a scan. If the program can't run, the library is read as before.
- Changed - Test builds now lead to plugin v1.6.67 and Mallard app v0.7.6.
- New - The web page's zone picker, on Now playing and the mini player, now has Group zones and Device power.
- Changed - In both apps, Group zones and Device power open inside the zone picker, in the same place, with Back. The picker is darker and its buttons are in the Mallard style.
- Fixed - Grouping players from Mallard grouped them the wrong way round with the plugin, stopping the room you were in.
- Changed - Settings → Wall display is now Wall Display & Shelf in both apps, with a note that says what it holds.
- New - The Shelf's spines show the album's genre at the foot, with the quality and year, in both apps; the foot sits a little higher off the shelf.
- Changed - On a tablet or computer in landscape, the web page's Now playing shows the cover on the left and the details, progress and controls on the right.
- Fixed - Leaving home no longer starts the music on your phone: the queue comes over ready, and waits for you to press Play.
- New - Settings → Audio Devices has the queue's handover, in both apps: Transfer Queue (last playing zone), Stop Transfer Zone Playing, Away from Home Transfer Queue and the Default Home Zone. Leaving home takes the queue of the zone that played last, playing or not; coming home gives the phone's queue to the default home zone, which waits for Play.
- New - Split Screen Mode, in Settings → Appearance in both apps: on a tablet held sideways, an opened fold or a computer, the page as on a phone sits on the left and Now playing with its Queue on the right, so you can search and build the queue at once. On a computer the line between them can be dragged.
- Changed - Audio Devices fits on one phone screen: each handover switch's note is one line.
- Fixed - Another device running Mallard at home (a FiiO R7, say) now counts as a zone for the queue's handover: it can be the last zone that played and the Default Home Zone. A phone never hands a queue to itself.
- Fixed - Coming home, the queue from your trip becomes This phone's queue, instead of the one it had before you left. If the home zone is already playing, it is left alone and Mallard says so.
- Changed - Split Screen Mode works in landscape only, in both apps: turn a tablet, fold or window upright and the ordinary single screen comes back by itself.
- Fixed - With thousands of tags, Lyrion no longer freezes for a minute after starting or after a scan. Mallard brings its tag and bookmark views up to date in small steps, and only the views whose tracks changed. Tags in Cyrillic and other scripts now appear in Lyrion as views too.
- Fixed - Mallard's background work in Lyrion (play counts, radio, the library index, backups and the rest) now waits while Lyrion is busy with its own, instead of running in the middle of it, which could make Lyrion report a locked database or stop answering for a moment.
- Fixed - A change made while Mallard was rebuilding its library list in Lyrion (renaming, merging, Reindex) could come back showing the library as it was before. One album Lyrion sent badly could also leave Mallard waiting for a rebuild that never finished, until Lyrion restarted.
- Fixed - Random album radio no longer queues several albums at once when the queue runs out while Mallard is still rebuilding its library list (after a scan or a restart).
- Fixed - Away from home, skipping through the queue no longer leaves Lyrion preparing tracks for your phone that are no longer coming up, several at a time. Only the tracks ahead now are prepared.
- Fixed - Away from home, when Lyrion sent nothing for a track, your phone was kept waiting up to a minute before it moved on. It now hears at once. A second fetch of the same track could also be left waiting for good.
- Fixed - Away from home, a Qobuz or TIDAL track that Lyrion had to fetch a second time could arrive on your phone cut short.
- Fixed - Each time Away from home's Tailscale restarted inside Lyrion, Lyrion added another round of status checks, so the checks multiplied. There is now always one.
- Fixed - An album added while Mallard in Lyrion was still looking for covers had to wait for the next library change for its own cover. It is now looked for straight after.
- Fixed - Mallard in Lyrion's label search could forget which albums it had already looked up, and look them all up again.
- Fixed - After a rescan or a new Qobuz/TIDAL favourite, an album page that was already open could play, tag or edit the album next to it. Each album now keeps its own number for good.
- Fixed - On the web page, just after choosing another zone, the previous zone's track could come back on screen and a tap on Play/Pause could control the zone you had just left.
- Fixed - The web page could check on the player several times over after being hidden and shown quickly, loading Lyrion for nothing. It now checks once.
- Fixed - The web page's queue could show every track twice when it was reloaded quickly.
- Fixed - In Mallard at home, choosing This phone and then a room straight away could leave the phone playing anyway.
- Fixed - On the web page and the Shelf, the play/pause button could flip back for a moment just after a tap, and each tap checked on the player twice.
- Fixed - Mallard could say it couldn't reach the server just after changing network, because of a late answer from the network it had left.
- Fixed - Finding record labels for Qobuz albums no longer makes Lyrion build each album's info menu up to four times; the label is read from the Qobuz plugin directly.
- Fixed - Mallard coming back on screen asked the server for the same things several times over at once; each is now asked once.
- Fixed - After Lyrion restarts, Mallard's library answers at once instead of waiting about 15 seconds for the plugin to read the library again, which could make the apps say they were offline.

## v1.6.66

Mallard plugin **v1.6.66**

Mallard app **v0.7.5**

Update the plugin from Settings → System (or Lyrion's plugin list), and the app from its update banner on Home.

### What's new

- **Edit the Queue.** ⋯ → Select tracks lets you play, move or remove several tracks at once. Drag a track by its grab pad (⠿) to move it.
- **Genres on the share card.** Switch them on in Settings → Appearance. Up to four genres sit under the artist's name.
- **The playing track is marked everywhere.** A turning disc shows it on every album page and in the Queue.

### What's fixed

- The app installs on 32-bit devices such as Fire TV Sticks (Fire OS 7 or later). Tailscale away from home still needs a 64-bit phone.
- Clear under Streaming albums now removes a removed service's albums from Lyrion's library, including any an earlier Clear left behind.
- The app no longer goes offline in the background while the server can still be reached.
- Long press works with a mouse or trackpad on tablets and desktops.
- The Queue's track numbers line up in one column.
- Album of the Day shows its Qobuz or TIDAL logo.

### What's changed

- The Qobuz or TIDAL logo sits at the top right of the cover on album pages, Now playing, the mini player and the share card. Albums that are only on a service show it too.
- Reviews and biographies name their source, for example "(Source: Wikipedia)". The share card no longer shows the Pitchfork score.
- Home's Bookmarks row shows each bookmark as a 2 × 2 of its first four albums, and Smart Picks tiles are the same size as the other rows'.
- A ListenBrainz Fresh Release you don't own opens on your streaming service as Mallard's own album page.
- The web page's Settings → Appearance matches the app's, and the web page always uses the Mallard look.
- The zone picker looks the same in both apps.

## Mallard v0.7.5

- Added - Select tracks in the Queue to play, move or remove them, and drag a track by its grab pad.
- Added - Genres on the share card (Settings → Appearance).
- Added - A turning disc marks the playing track on streaming album pages and in the Queue.
- Fixed - Mallard installs on 32-bit devices such as Fire TV Sticks.
- Fixed - Mallard no longer goes offline in the background while the server can still be reached.
- Fixed - The Queue's track numbers line up in one column.
- Changed - The Qobuz or TIDAL logo sits at the top right of the cover on album pages, Now playing, the mini player and the share card.
- Changed - Reviews and biographies name their source. The share card no longer shows the Pitchfork score.
- Changed - Home's Bookmarks row shows a 2 × 2 of each bookmark's first four albums.
- Changed - The Play on menu matches the web page's.

## v1.6.46

Mallard plugin **v1.6.46**

Mallard app **v0.7.4**

Update the plugin from Settings → System (or Lyrion's plugin list), and the app from its update banner on Home.

### What's new

- **Use less data away from home.** Stream Opus at 128 or 96 kbps (still 24-bit/48 kHz) as well as 256 kbps and bit-perfect.
- **See how each track reaches you.** Away from home, Now playing shows it, for example "Opus 96 kbps · 24/48 · from FLAC 16/44.1 ✓". Tap it for each step. The ✓ means the phone confirmed what it played.
- **A Bookmarks row on Home.** Each bookmark shows its first album's cover. Tap one to open the Library as you saved it.

### What's fixed

- Opus made away from home no longer clips loud peaks. It is made in 64-bit float with 3 dB of headroom, at the same level.
- Away from home, Mallard no longer goes into Offline Mode by itself while it sits in the background.
- Date added now uses the date each album first came into Lyrion, so "Clear library and rescan everything" no longer resets it.
- An album added in the Qobuz or TIDAL app now shows on Mallard's Qobuz and TIDAL pages when you come back to Mallard, without closing it.
- Copying a share card works for albums with long names. Cards are now named by when they were made, for example SC_14-05-09_2026-12-04.png.
- Android Auto: tapping a Smart Pick plays it again.

### What's changed

- Albums you add to your favourites in the Qobuz or TIDAL app reach the Library in about 10 minutes, instead of up to an hour.
- The plugin-update notice offers Install, and Review to see what's in each update first.
- The web page is now at `http://<your Lyrion>:9000/mallard`.

## Mallard v0.7.4

- Added - Opus at 128 or 96 kbps away from home, as well as 256 kbps and bit-perfect.
- Added - Now playing shows how each track reaches you away from home. Tap it for each step.
- Added - A Bookmarks row on Home.
- Fixed - Mallard no longer goes into Offline Mode by itself while it sits in the background away from home.
- Fixed - Qobuz and TIDAL pages show albums added in their own apps when you come back to Mallard.
- Fixed - Share cards are named by when they were made, so copying one works for any album.
- Fixed - Android Auto: tapping a Smart Pick plays it again.
- Changed - The plugin-update notice offers Install and Review.

## v1.6.36

Mallard plugin **v1.6.36**

Mallard app **v0.7.3**

Update the plugin from Settings → System (or Lyrion's plugin list), and the app from its update banner on Home.

### What's new

- **Your music, in your pocket.** Music on Phone is now a first-class part of Mallard. Its albums look and play exactly like your Lyrion library: the same album page with its sleeve, Play Now, Queue, Tracks, Discs and About, and three columns on a tablet. Now playing, the queue, shuffle, repeat and the lock-screen controls all work, and all of it plays on the phone itself. Choose the folder in the new Settings → Downloads & Local, and put the Music on Phone row anywhere on Home.
- **Download any album from your library.** Tap ⋯ → Download on an album page and it's on your phone to take anywhere. Choose the original files, bit for bit, or Opus 256 kbps at 24-bit/48 kHz to fit far more in less space. Downloaded albums get their own Downloads row on Home and look just like the albums on your server. They play with no server, no Wi-Fi and no signal: on a plane, underground, or anywhere off the map. Only your own files are downloaded, never Qobuz or TIDAL.
- **Offline Mode.** A new switch at the top of the side menu. Switch it on and Mallard stops talking to Lyrion:
  - Home shows just your Music on Phone and Downloads.
  - A red line runs across the top of the screen, so you always know.
  - Anything that needs Lyrion says "Offline". Qobuz, TIDAL, Radio and Apps show a brass Offline note.
  - Everything else stays where it is, and share cards still work.
  - Switch it off and it all comes back.
- **When the connection drops.** You don't have to do anything:
  - Lose Lyrion for 30 seconds and Mallard goes offline by itself, with the red line and your phone's music on Home. The switch stays off.
  - It looks for Lyrion again every 30 seconds, and as soon as the phone's network comes back. The moment Lyrion answers, everything comes back.
  - Still nothing three minutes later? Mallard turns Offline Mode on and stops looking until you switch it off, saving battery and data.
- **A diagnostic log that tells the whole story.** It now records Lyrion's memory and CPU, its delays, its other plugins and how long Mallard's own jobs took, so a slow day can be explained.

## Mallard v0.7.3

- Added - Your music, in your pocket: Music on Phone looks and plays like your library: the same album page, Now playing, queue, shuffle and repeat. Choose its folder in Settings → Downloads & Local.
- Added - Download any library album from its ⋯, as the original files bit for bit or Opus 256 kbps 24-bit/48 kHz. Downloads get a Home row of their own and play with no server, no Wi-Fi and no signal.
- Added - Offline Mode, a switch at the top of the side menu. Home shows your phone's music, a red line runs across the top, and anything that needs Lyrion says Offline.
- Added - Lose Lyrion for 30 seconds and Mallard goes offline by itself. It looks again every 30 seconds, comes back the moment Lyrion answers, and turns Offline Mode on after three more minutes.

## Mallard v0.7.2

- Fixed - Artist screen rendering and sort order glitch.

## v1.6.34

Mallard plugin **v1.6.34**

Mallard app **v0.7.1** (unchanged)

Update the plugin from Settings → System (or Lyrion's plugin list).

### What's fixed

- Moving what plays to another room works again: the new room plays on from the same track and place, and the old room stops.

## v1.6.33

Mallard plugin **v1.6.33**

Mallard app **v0.7.1**

Update the plugin from Settings → System (or Lyrion's plugin list), and the app from its update banner on Home.

### What's new

- **Tags, as Roon has them**: tag albums, artists and tracks. Each tag has its own page (Albums, Artists, Tracks) and shows as a brass pill on album and artist pages.
- **Tags from your music files**: ROONALBUMTAG, ROONTRACKTAG, STYLE, MOOD, GROUPING and TAGS become tags. Nothing is written to your files.
- **Tags and bookmarks in Lyrion**: each one is a Lyrion library view, so Material and Squeezebox players can use it too.
- **Artists in the bottom bar**: every artist in your library, sorted A–Z, Z–A, by number of albums or at random, with find, ⋯ and select.
- **The music goes with the phone**: when you leave home, the phone plays on from the room's track and place. When you come home, the room gets the phone's list, ready to play.
- **⋯ on every album screen**: play, queue or tag everything shown, or select albums.
- **Classical works**: an album page sets out works and movements, for library and Qobuz albums.
- **Types and single years** in the Library's Focus.
- **Listen Later built in**: remove the Listen Later plugin and restart Lyrion. Your list carries over, and saved albums get covers.
- **Qobuz and TIDAL changes reach Lyrion's library** within minutes. Lyrion also checks for new favourites 3 times a day.

### What's changed

- Away from home, the app plays its own queue. Skip, pause, seek, shuffle and repeat work at once, even with no signal, and plays count in Lyrion.
- A Qobuz or TIDAL album page shows what a library album page shows: release date, format, length, genre and Versions.
- Bookmarks and Tags are full screens, each row with the covers of its first four albums.
- Backup & restore has its own Settings page, under Appearance.
- Rescan library is back in the side menu, just above Settings. Lyrion scans first, then Mallard's library is rebuilt.
- Settings → LMS server offers to clear the albums of a removed Qobuz or TIDAL plugin.
- Random albums on a tablet fill the screen.
- Settings → System names the two parts "Mallard Plugin" and "Mallard App".

### What's fixed

- "Clear library and rescan everything" now clears Lyrion's library before scanning.
- Versions show − as soon as a Qobuz or TIDAL album is added, and an added Smart Pick stays Added.
- Now playing and the share card show a streamed Qobuz album's release date.
- Tapping a streamed album's name on Now playing finds it, even for an artist with many albums.
- Listen Later finds covers for Hi-Res, [E] and remastered titles.
- App: an album grid or Recently played no longer stops the app; Play next keeps chosen tracks in order; album tabs and Focus counts show in full.
- Web: the Library's Focus row no longer stays on other screens, and the Focus sheet's Save button shows its whole label.
- The update offer shows each note in full.

## Mallard v0.7.1

- Added - Tags on albums, artists and tracks, with tag pages and brass pills on album and artist pages.
- Added - Artists in the bottom bar, with sort, find, ⋯ and select; ⋯ on every album screen.
- Added - When you leave home the phone plays on from the room's track; when you come home the room gets the list, ready to play.
- Changed - Away from home, the app plays its own queue: skip, pause and seek work at once, even with no signal.
- Changed - Bookmarks, Tags and Backup & restore have screens of their own; Rescan library is back in the side menu.
- Fixed - An album grid or Recently played no longer stops the app; Play next keeps chosen tracks in order; album tabs show in full.

## v1.6.0

Mallard in Lyrion **v1.6.0**

Mallard App **v0.7.0**

Update Mallard in Lyrion from Settings → System (or Lyrion's plugin list), and the app from its update banner on Home.

### What's new

- **Plays on with no signal**: away from home, when Lyrion can't be reached, the phone plays on through the tracks it has cached, in Lyrion's order; back in touch, Lyrion carries on from where the phone is.
- **Listen Later and Wish List for any Qobuz or TIDAL album**: Add to Listen Later / Wish List in ⋯ on an album you don't have, from Search or its album page.
- **Home's Listen Later and Wish List rows** show saved albums that aren't in the library too, with their covers.
- **Mallard animation**: made smoother and can be disabled in Settings → Appearance.

### What's changed

- Search: each service's artists come first, then its albums, and results come sooner. A Qobuz or TIDAL artist opens Mallard's artist page.
- Versions: one artist's albums with the same name are one album whatever is in brackets; MusicBrainz's release group decides first where your files carry one. More copies join their album: formats, instrumentals, Japanese pressings, titles with no Latin letters. Disc sets join up to disc 240, however the disc is written.
- Now playing in the album page's type: the title in the serif, the artist in brass and a little bigger.
- Share card: title in the serif, artist in brass, long titles break at their phrases.
- Smart Picks: Queue on every card; two by two on a tablet or desktop.
- The opening animation is slower and smoother: Lyrion's name can be read before it turns into the duck.

### What's fixed

- Listen Later covers, for new saves and old ones.
- Away from home, a moment without signal no longer stops the music; the play button follows the phone's own player.
- ⊕ on a Qobuz album found by search adds it.
- A Qobuz album's details sit under About, not among its tracks.
- Web search no longer waits for Pitchfork.
- iPad: the three-column album view scrolls to its end, names no longer push the page sideways, Random albums is a grid (need to change grid count)
- Mallard could stop as it opened.

## Mallard v0.7.0

- Added - Plays on from its cache when Lyrion can't be reached away from home; Add to Listen Later / Wish List for
  albums you don't have.
- Changed - Search (services' artists first, sooner); Now playing's type; share card; Queue on every Smart Pick; a slower,
  smoother opening animation.
- Fixed - A start-up crash; a brief signal loss away stopping the music; the play button for this phone; search results
  start at the top; a Qobuz or TIDAL album from Search no longer shows the results through it.

## v1.5.26

Mallard in Lyrion **v1.5.26** and the Mallard App **v0.6.0**. Update Mallard in Lyrion from Settings → System (or
Lyrion's plugin list), and the app from its update banner on Home.

### What's new

- **Tags** on albums: from an album's ⋯ menu or a selection. The side menu's Tags lists them; a tap opens the Library on
  that tag. Focus has a Tags group, so Dynamic Playlists and bookmarks can use them.
- **Bookmarks**: save the Library's Focus and sort under a name and reopen it in one tap, from the Library or the side
  menu.
- **Sort by release date**: the day each album came out, from MusicBrainz, else Qobuz. The album page and share card
  show it.
- **Discs tab** on the album page of a multi-disc set.
- **Disc sets join up by themselves**: "Album (Disc 1)", "(Disc 2)"… become one album. Unmerge keeps them apart.
- **Channels** in the Library's Focus: Mono, Stereo, 5.1…
- **Under album tiles** (Settings → Appearance): artist; artist and year; or artist, year and sample rate.
- **An artist's albums in your order**: newest first, oldest first or A–Z.
- **ListenBrainz Created for You playlists** show their first four covers.
- **Opening animation** in the app, while it reconnects to Lyrion. Settings → Appearance turns it off.

### What's changed

- Side menu: Bookmarks and Tags sit under Smart Picks.
- The web page on phones and tablets matches the app: docked mini player, wall headings, Library buttons, search
  screen, artist page.
- An album counts under every genre its tracks carry; the album page shows the main one.
- Versions group more copies of an album: remixes, soundtracks, editions without brackets.
- Settings pages are laid out alike. Settings → Artwork & metadata is gone; its share-card review switch is in
  Appearance.
- Radio shows only while Lyrion lists radio stations. The Beta marks are gone.
- Away from home, Now playing says what the phone plays: "Opus 256 kbps · 24/48 · from FLAC 16/44.1".

### What's fixed

- Away from home, a track that failed to convert stalled playback. It is now made again, and an album's first track
  starts at once.
- App updates: Update Now opens Android's Downloads when the download is done; one tap installs.
- Plugin settings pages look as they did with the Docker server.
- Shuffle on an artist's page.
- Now playing's artwork no longer changes size with the track name.
- Versions list TIDAL's copies again.
- A plugin's album is shown as a library album only when the artist matches too.
- On a phone, the Library's buttons covered the selection menu.
- Settings' notes give Lyrion's own addresses for the wall display and the Shelf, not the old server's ports.

## Mallard v0.6.0

- Added - Tags, Bookmarks (both also in the side menu), the Discs tab, sort by release date, Channels in Focus, the line
  under album tiles, an artist's album order, the opening animation.
- Changed - Settings pages laid out alike; Artwork & metadata removed; Radio only while Lyrion lists radio; no Beta marks.
- Changed - Update Now downloads through Android's download service and opens Downloads when done.
- Fixed - Away from home, playback no longer stalls on a track that failed to convert; a bad cached track is dropped.
- Fixed - Now playing says Opus when the phone plays Opus; its artwork keeps its size; Shuffle on an artist's page.

## v1.0.90

**Mallard now runs inside Lyrion.** Mallard is a Lyrion plugin (Mallard v1.5.0), and this is the last release of the
Mallard server in Docker: updating it moves everything into Lyrion by itself.

### Moving from the Docker server, in this order

1. **Add Mallard's repository to Lyrion.** In Mallard or the web page, Settings → System → Move to Lyrion → **Add to
   Lyrion**; or in Lyrion's Settings → Plugins → Additional repositories, add
   `https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml`.
2. **Install Mallard in Lyrion.** Lyrion's Settings → Plugins: tick **Mallard** (MusicD Projects), Apply, and let Lyrion
   restart.
3. **Update the server** (Settings → System). This update doesn't update the server: once Lyrion runs Mallard it **moves
   you** — settings, favourites, edits and merges, Dynamic Playlists, Home, Smart Picks, play history, covers and your
   Tailscale connection go into Lyrion, and the server retires, saying only where Mallard went.
4. **Update Mallard on the phone** (v0.5.0). It follows the move by itself, to Lyrion's port 9000; the web page goes to
   `http://<your Lyrion>:9000/mallard/`.
5. **Remove the old container** once you're happy: Home shows the command, `docker rm -f <its id>` (or delete it in
   Portainer, Unraid or Synology's Container Manager, and take it out of your docker-compose file). Its data volume can
   go afterwards.

Lyrion's login and the Discogs, FanArt and YouTube keys stay behind: Lyrion has its own, and the plugin doesn't use the
others.

### What's new

- **Mallard is a Lyrion plugin**: the web app at `http://<your Lyrion>:9000/mallard/`, the Shelf, the wall display and
  every screen of the Android app, served by Lyrion itself. No Docker.
- **Away from home from Lyrion**: switch it on and Mallard fetches Tailscale for Lyrion's own system, checks it and joins
  your tailnet.
- **This phone, played by Mallard**: Mallard fetches each track itself — your file, or Qobuz's or TIDAL's — makes it Opus
  or keeps it bit-perfect, sends it straight to the phone as it is made, and keeps the next ones ready. It carries its
  own Opus encoder for every system Lyrion runs on.
- **The move**: the server's last update brings everything into Lyrion, and both apps follow.
- **Updates on Home**: when Lyrion has plugin updates — Mallard's own among them — Home says so, with Restart LMS (it
  installs them and restarts Lyrion) and Not Now (asked again in 24 hours). Mallard's own app update the same, with
  Update Now and Not Now.
- **Track numbers in the queue**, beside each title as on the album page.

### What's changed

- Settings → System's update row updates **Mallard in Lyrion** (Lyrion downloads it and restarts).
- The diagnostic log keeps the live file and ten older ones of 8 MB each.
- Lyrion lists the plugin as **Mallard**, by MusicD Projects, and offers its updates.
- Record labels have no logos; Lyrion's Qobuz information, MusicBrainz and iTunes name them.
- While Lyrion's own Don't Stop The Music is enabled, it is the one random-album picker: Mallard's Random album radio is
  hidden from every player's page and adds nothing.
- Away from home, Lyrion's own settings pages say they open at home (the tailnet lets in Mallard and nothing else).

### What's fixed

- Away from home, Play after Pause starts again where it stopped.
- The phone's own settings (Audio Devices) open away from home.
- The web page no longer comes up blank over a slower link, such as a VPN.
- Large screens arrive whole on every connection: the Shelf, a big Library page, the diagnostic log.
- Away from home, plugins' icons show (they were blank squares).
- A plugin's settings page fits the phone's width.
- The album page no longer slides its buttons under Back, Edit and Share as it scrolls.
- Albums by artists with an accented name find their Pitchfork score.

## Mallard v0.5.0

- Added - Follows the move to Lyrion by itself, and shows how to remove the old server.
- Added - Finds Mallard in Lyrion on the Wi-Fi (port 9000), and signs in to a Lyrion with a password.
- Added - Home offers Lyrion's plugin updates (Restart LMS / Not Now) and Mallard's own (Update Now / Not Now); Not Now
  asks again in 24 hours.
- Added - Track numbers in the queue.
- Changed - Away from home, every track comes from Mallard in Lyrion by its id, from the place Lyrion starts it.
- Changed - Settings → System updates Mallard in Lyrion when that is what it uses.
- Fixed - Play after Pause away from home; the phone's own settings away from home; plugins' icons away from home; a
  plugin's settings page fits the screen; the Shelf says Mallard, not Mandarin; the album page's buttons no longer slide
  under Back, Edit and Share.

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
