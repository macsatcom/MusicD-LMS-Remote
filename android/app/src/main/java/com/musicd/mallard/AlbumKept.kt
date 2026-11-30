package com.musicd.mallard

import com.musicd.mallard.client.Album
import com.musicd.mallard.client.AlbumExtras
import com.musicd.mallard.client.ServiceLibrary
import com.musicd.mallard.client.TimedCache

/**
 * The album pages last drawn, by offset (owner, bug-list item 56: "Lots of UI is refreshing repeatedly when returning to
 * screens that don't need to readily refresh"). Back to an album from its artist, Now playing or a list drew "Loading…"
 * and asked five things again; now the page is drawn at once from what it showed, the album, its heart and its service's
 * library asked again behind it (cheap, and what can change), and its About (the review, the artist's other albums) only
 * once ten minutes old. An offset names another album after a rescan, so the albums moving lets everything go
 * ([LibraryLive.moved]), never drawn as it was.
 */
internal object AlbumKept {
    class Page(val album: Album, val favourite: Boolean, val extras: AlbumExtras?, val more: AlbumMore?, val service: ServiceLibrary?)
    val kept = TimedCache<Long, Page>(capacity = 24, ttlMs = 10 * 60_000L)
}
