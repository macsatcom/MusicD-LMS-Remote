# Mallard, for Lyrion Music Server

<p align="center"><img width="640" alt="Mallard, for Lyrion Music Server" src="docs/mallard-banner.png" /></p>

**A new interface for Lyrion Music Server — on your phone, in your browser and on your wall.**

[Website & docs](https://meltface-80.github.io/MusicD-LMS-Remote/) ·
[Install](https://meltface-80.github.io/MusicD-LMS-Remote/install.html) ·
[Downloads](https://meltface-80.github.io/MusicD-LMS-Remote/downloads.html) ·
[What's new](https://meltface-80.github.io/MusicD-LMS-Remote/whats-new.html)

[![Mallard plugin](https://img.shields.io/github/v/release/meltface-80/MusicD-LMS-Remote?label=Mallard%20plugin&color=b08d57)](https://github.com/meltface-80/MusicD-LMS-Remote/releases/latest)
[![Mallard App](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fgithub.com%2Fmeltface-80%2FMusicD-LMS-Remote%2Freleases%2Fdownload%2Fmallard-latest%2Fmallard.json&query=%24.version&prefix=v&label=Mallard%20App&color=b08d57)](https://github.com/meltface-80/MusicD-LMS-Remote/releases/tag/mallard-latest)

<a href="https://buymeacoffee.com/musicd_projects"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="48"></a>

| | |
|---|---|
| **Lyrion's plugin repository** | `https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml` |
| **Mallard App (Android)** | [mallard.apk](https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-latest/mallard.apk) |

Mallard is a new interface for [Lyrion Music Server](https://lyrion.org). It adds what Lyrion doesn't have: Album of
the Day, Label of the Week, Smart Picks, a record-shop Shelf, tags, merged box sets, Dynamic Playlists, and your phone
as a Lyrion player at home and away. It is a Lyrion plugin: Lyrion installs it, runs it and
keeps it up to date. You use it in three places:

- **Mallard App** — every screen, lock-screen and notification controls, a widget, your phone as a
  Lyrion player of its own, music on the phone itself, and Android Auto.
- **The web app**, in any browser, at `http://<your Lyrion>:9000/mallard`. On a phone or tablet it looks and works as
  the Android app does (on an iPhone, add it to the Home Screen).
- **The wall display**, a TV or tablet as a now-playing screen, at `http://<your Lyrion>:9000/display`.

Away from home, the Android app plays on the phone itself — Opus at 24-bit/48 kHz (256, 128 or 96 kbps) or bit-perfect, with a USB DAC
if you like — over Tailscale, which Mallard fetches for Lyrion's own system when you switch it on. Your music files are
never written to.

> **Something not working?** Switch on Settings → System → Diagnostic logging, let it happen again, then download the
> log and attach it to an [issue](https://github.com/meltface-80/MusicD-LMS-Remote/issues)
> ([how](https://meltface-80.github.io/MusicD-LMS-Remote/logs.html)).

## Install

Lyrion 9 or later, on any system it runs on: Linux (PC, Raspberry Pi and other ARM boards), Windows or macOS.

1. In Lyrion's web page, **Settings → Plugins → Additional repositories**: paste
   `https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml` and press Apply.
2. Tick **Mallard** (by MusicD Projects) in the plugin list, press Apply, and let Lyrion restart.
3. Open `http://<your Lyrion>:9000/mallard`, or install
   [the Mallard App](https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-latest/mallard.apk)
   (Android 8.0 or later, or a Fire TV on Fire OS 7 or later), which finds Lyrion on your Wi-Fi by itself.

Lyrion offers each new version in its plugin list, and Settings → System → Mallard Plugin updates it in one tap.
The Mallard App offers its own updates.

### Moving from the Mallard server (Docker)

Until v1.0.90 Mallard ran in its own Docker container. Add the repository and install Mallard in Lyrion as above (the
server's Settings → System → Move to Lyrion → **Add to Lyrion** adds the repository for you), then update the server to
v1.0.90, its last version: once Lyrion runs Mallard it **moves** you — settings, favourites, edits and merges, Dynamic Playlists, play
history, covers and your Tailscale connection — and retires. The apps follow to Lyrion by themselves, and Home shows the
command to remove the old container. The [install page](https://meltface-80.github.io/MusicD-LMS-Remote/install.html#move)
has every step.

## What it does

- **Discovery** — a Home that changes every day: Random Album, Album of the Day, Label of the Week, albums not played in
  six months, recently played, new releases. Smart Picks: six albums a day by artists you don't own, each with its
  reason. Random album radio: whole albums when a queue runs out (hidden while Lyrion's Don't Stop The Music is on).
- **The Library** — the whole collection, sorted by release date, year, date added, plays and more, and narrowed by
  genre (every genre an album has), your own tags, decade, label, format, sample rate, bit depth, channels or listening
  history. Save a view as a bookmark, or as a Dynamic Playlist that keeps itself up to date.
- **The Shelf** — the library as a record shop's racks, in both apps and on the wall.
- **Albums and artists** — large artwork, full credits, reviews and biographies from Lyrion's Music & Artist Information
  plugin, Pitchfork scores, an album's other versions and an artist's albums on Qobuz and TIDAL; a Discs tab for a set of
  discs, and sets Lyrion lists one disc at a time merged by themselves; edit an album or rescue its artwork, kept by
  Mallard, never in your files.
- **One search for everything** — your library and every app in Lyrion, Qobuz and TIDAL included.
- **Now playing** — the track's own quality in every room ("FLAC 24/96", "Opus 256 kbps · 24/48 · from FLAC 16/44.1" on the phone away),
  and the volume levelling applied when it is on.
- **This phone** — each phone a Lyrion player of its own: Mallard fetches each track (your file, or Qobuz's or TIDAL's),
  makes it Opus or keeps it bit-perfect, sends it to the phone and keeps the next ones ready. Leaving home, the phone
  plays on from the room's track; coming home, the room gets the phone's list, ready to play.
- **Audio Devices** — every Lyrion player, its power, name and Lyrion's settings for it (and random album radio,
  hidden while Lyrion's Don't Stop The Music is on).
- **Plugins** — every Lyrion plugin's menus in the app (the side menu's Apps), Listen Later,
  Listening History, Pitchfork Reviews and ListenBrainz Fresh Releases as the app's own screens, and installing,
  updating and removing plugins. Listen Later is built into the Mallard Plugin, with a cover for every saved album.
- **Your Qobuz and TIDAL albums** beside your own files, through Lyrion's Online Music Library, and added to or removed
  from each service's library on the album page.
- **Tags**, as Roon has them — on albums, artists and tracks, read from your files' Roon tags too, shown as pills on
  album and artist pages, and in Lyrion as its own library views.
- **Artists** — every artist in your library from the bottom bar, sorted, found, tagged and chosen.
- **Playlists, favourites, bookmarks, share cards**, and five themes.
- **Backup and restore** of everything Mallard keeps, by hand or on a schedule.
- **A diagnostic log**, off unless you switch it on: Mallard's, the Android app's and Lyrion's own logs in one file,
  without your passwords, keys or addresses.

The [features page](https://meltface-80.github.io/MusicD-LMS-Remote/features.html) has the detail, and
[This phone and away from home](https://meltface-80.github.io/MusicD-LMS-Remote/this-phone.html) how the phone plays.

## For developers

```
lms-plugin/         Mallard, the Lyrion plugin (Perl): the API, the library index, the phones' players, Tailscale
lms-plugin/test/    its tests (Perl, run by npm test)
public/             the web app, the Shelf and the wall display — no build step; the plugin serves it as web/
android/            Mallard App: :core (pure Kotlin, tested on the JVM) and :app (Compose)
musicdnet/          the Tailscale engine (Go, tsnet), built per platform by musicdnet-lyrion.yml
index.js, lib/      the Mallard server (Node): the plugin's reference, and the Docker server until v1.0.90
docs/               the website (GitHub Pages), with the plugin's repository in docs/helper/
```

`npm install && npm run tools`, then `npm run check` runs the quality gates (file length, `@ts-check` + `tsc`, ESLint)
and every test. [CLAUDE.md](CLAUDE.md) has the working rules, and [CHANGELOG.md](CHANGELOG.md) what each version
changed.

## Licence

MIT. The Mallard Plugin carries a copy of [Listen Later](https://github.com/SimonArnold002/LMS-Listen-to-Later)
(MIT, Copyright (c) 2026 CrystalGipsy), with its licence in `lms-plugin/MallardHelper/ListenLater/LICENSE`.
Lyrion Music Server is a separate project; Qobuz, TIDAL and Tailscale are trademarks of their owners. This is an
independent project, affiliated with none of them.
