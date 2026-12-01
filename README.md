# Mallard, for Lyrion Music Server

**A different face for Lyrion Music Server, with more it can do — on your phone, your browser and your wall.**

[Website & docs](https://meltface-80.github.io/MusicD-LMS-Remote/) ·
[Install](https://meltface-80.github.io/MusicD-LMS-Remote/install.html) ·
[Downloads](https://meltface-80.github.io/MusicD-LMS-Remote/downloads.html) ·
[What's new in v1.5.0](https://meltface-80.github.io/MusicD-LMS-Remote/whats-new.html)

<a href="https://buymeacoffee.com/musicd_projects"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="48"></a>

| | |
|---|---|
| **Lyrion's plugin repository** | `https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml` |
| **Mallard App (Android)** | [mallard.apk](https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-latest/mallard.apk) |

Mallard is a new way to use [Lyrion Music Server](https://lyrion.org): its own interface, with features Lyrion doesn't
have — album of the day, label of the week, Smart Picks, a record-shop Shelf, merged box sets, dynamic playlists — and
your phone as a Lyrion player of its own. It is a Lyrion plugin: Lyrion installs it, runs it and keeps it up to date,
and it puts Lyrion everywhere:

- **Mallard App** — every screen, lock-screen and notification controls, a widget, your phone as a
  Lyrion player of its own, music on the phone itself, and Android Auto.
- **The web app**, in any browser, at `http://<your Lyrion>:9000/mallard/`; added to an iPhone's home screen it looks
  and works as the Android app does.
- **The wall display**, a TV or tablet as a now-playing screen, at `http://<your Lyrion>:9000/display`.

Away from home, the Android app plays on the phone itself — Opus 256 kbps at 24-bit/48 kHz or bit-perfect, with a USB DAC
if you like — over Tailscale, which Mallard fetches for Lyrion's own system when you switch it on. Your music files are
never written to.

> **This release is meant to be tried.** The newest parts — Mallard inside Lyrion, This phone, going away and coming
> home, tracks kept ahead and a USB DAC — are the least tested. If something doesn't work, switch on Settings → System →
> Diagnostic logging, let it happen again, then download the log and attach it to an
> [issue](https://github.com/meltface-80/MusicD-LMS-Remote/issues)
> ([how](https://meltface-80.github.io/MusicD-LMS-Remote/logs.html)).

## Install

Lyrion 9 or later, on any system it runs on: Linux (PC, Raspberry Pi and other ARM boards), Windows or macOS.

1. In Lyrion's web page, **Settings → Plugins → Additional repositories**: paste
   `https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml` and press Apply.
2. Tick **Mallard** (by MusicD Projects) in the plugin list, press Apply, and let Lyrion restart.
3. Open `http://<your Lyrion>:9000/mallard/`, or install
   [the Mallard App](https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-latest/mallard.apk)
   (a 64-bit phone, Android 8.0 or later), which finds Lyrion on your Wi-Fi by itself.

Lyrion offers each new version in its plugin list, and Settings → System → Mallard in Lyrion updates it in one tap.
The Mallard App offers its own updates.

### Moving from the Mallard server (Docker)

Until v1.0.90 Mallard ran in its own Docker container. Add the repository and install Mallard in Lyrion as above (the
server's Settings → System → Move to Lyrion → **Add to Lyrion** adds the repository for you), then update the server to
v1.0.90: once Lyrion runs Mallard it **moves** you — settings, favourites, edits and merges, Dynamic Playlists, play
history, covers and your Tailscale connection — and retires. The apps follow to Lyrion by themselves, and Home shows the
command to remove the old container. The [install page](https://meltface-80.github.io/MusicD-LMS-Remote/install.html#move)
has every step.

## What it does

- **Discovery** — a Home that changes every day: Random Album, Album of the Day, Label of the Week, albums not played in
  six months, recently played, new releases; Smart Picks (six albums a day by artists you don't own, found on Qobuz or
  TIDAL, each with its reason, tuned as you like); random album radio, whole albums when a queue runs out (when Lyrion's own Don't Stop The Music is
  switched off).
- **The Library** — the whole collection, sorted every way and narrowed by genre, decade, label, format, sample rate,
  bit depth or listening history; saved as Dynamic Playlists that keep themselves up to date.
- **The Shelf** — the library as a record shop's racks, in both apps and on the wall.
- **Albums and artists** — large artwork, full credits, reviews and biographies from Lyrion's Music & Artist Information
  plugin, Pitchfork scores, an album's other versions and an artist's albums on Qobuz and TIDAL; merge a box set into one
  album; edit an album or rescue its artwork, kept by Mallard, never in your files.
- **One search for everything** — your library and every app in Lyrion, Qobuz and TIDAL included.
- **Now playing** — the track's own quality in every room ("FLAC 24/96", "Opus 256 kbps · 24/48" on the phone away),
  and the volume levelling applied when it is on.
- **This phone** — each phone a Lyrion player of its own: Mallard fetches each track (your file, or Qobuz's or TIDAL's),
  makes it Opus or keeps it bit-perfect, sends it to the phone and keeps the next ones ready.
- **Audio Devices** — every Lyrion player, its power, name and Lyrion's settings for it (and random album radio,
  without Don't Stop The Music).
- **Plugins** *(beta, still being worked on)* — every Lyrion plugin's menus in the app (Apps & radio), Listen Later,
  Listening History, Pitchfork Reviews and ListenBrainz Fresh Releases as the app's own screens, and installing,
  updating and removing plugins.
- **Your Qobuz and TIDAL albums** beside your own files, through Lyrion's Online Music Library, and added to or removed
  from each service's library on the album page.
- **Playlists, favourites, share cards**, and four more themes.
- **Backup and restore** of everything Mallard keeps, by hand or on a schedule.
- **A diagnostic log**, off unless you switch it on: Mallard's, the Android app's and Lyrion's own logs in one file,
  without your passwords, keys or addresses.

The [features page](https://meltface-80.github.io/MusicD-LMS-Remote/features.html) has the detail, and
[This phone and away from home](https://meltface-80.github.io/MusicD-LMS-Remote/this-phone.html) how the phone plays.

## Test builds

Every change merged into `dev` is published once its tests pass: the Mallard App as
[mallard-test.apk](https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-test/mallard-test.apk),
and Mallard in Lyrion on its own test repository,
`https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-helper-test/repo.xml` — add it in Lyrion
(or Mallard's Plugins → Repositories) instead of the one above and each test build is offered as an update. Test builds
are never offered to anyone on a release.

## For developers

```
lms-plugin/         Mallard, the Lyrion plugin (Perl): the API, the library index, the phones' players, Tailscale
lms-plugin/test/    its tests (helper.t, opus.t, engine.t, parity.pl)
public/             the web app, the Shelf and the wall display — no build step; the plugin serves it as web/
android/            Mallard App: :core (pure Kotlin, tested on the JVM) and :app (Compose)
musicdnet/          the Tailscale engine (Go, tsnet), built per platform by musicdnet-lyrion.yml
index.js, lib/      the Mallard server (Node), the plugin's reference and the Docker server until v1.0.90
docs/               the website (GitHub Pages), with the plugin's repository in docs/helper/
```

`npm install && npm run tools`, then `npm run check` runs the quality gates (file length, `@ts-check` + `tsc`, ESLint)
and every test. [CLAUDE.md](CLAUDE.md) has the working rules, and [CHANGELOG.md](CHANGELOG.md) what each version
changed.

## Licence

MIT. Lyrion Music Server is a separate project; Qobuz, TIDAL and Tailscale are trademarks of their owners. This is an
independent project, affiliated with none of them.
