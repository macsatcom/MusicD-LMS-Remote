package com.musicd.mallard

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaDescription
import android.media.browse.MediaBrowser
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.media.MediaBrowserService
import com.musicd.mallard.client.CarItem
import com.musicd.mallard.client.CarShelf
import com.musicd.mallard.client.LibraryClient
import com.musicd.mallard.client.ServerClient
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Android Auto (owner, bug-list item 36: "as Mandarin's and Rouen's; minimal for safety — Smart Picks, Random albums and
 * Downloads"). The car browses two lists — Random albums (the server's set of the day, /api/random-albums) and Smart
 * Picks — and a tap plays the album ON THIS PHONE, as Mandarin's car does: This phone becomes the room (PhoneZone.here
 * at home; away it already is), then the server plays it there, and the phone's own player sounds in the car. The
 * controls are NowPlayingService's media session (it follows this phone's player while it runs), held while the car is
 * connected ([CarPlay.held]). The third list, On this phone, is Music on device's (item 47), played on the phone itself.
 * Covers go to the car as pictures, not addresses: the car can't reach the server.
 */
class CarService : MediaBrowserService() {
    private val main = Handler(Looper.getMainLooper())
    private val work = Executors.newFixedThreadPool(2)
    private var tokened = false

    override fun onCreate() {
        super.onCreate()
        CarPlay.held = true
        NowPlayingService.start(this)
        token()
    }

    /** The session's token once NowPlayingService has made it (asked again shortly until then). */
    private fun token() {
        if (tokened) return
        val t = NowPlayingService.token
        if (t != null) { sessionToken = t; tokened = true } else main.postDelayed(::token, 300)
    }

    override fun onDestroy() {
        CarPlay.held = false
        main.removeCallbacksAndMessages(null)
        work.shutdownNow()
        super.onDestroy()
    }

    override fun onGetRoot(clientPackageName: String, clientUid: Int, rootHints: Bundle?): BrowserRoot = BrowserRoot(CarShelf.ROOT, null)

    override fun onLoadChildren(parentId: String, result: Result<MutableList<MediaBrowser.MediaItem>>) {
        if (parentId == CarShelf.ROOT) {
            result.sendResult(CarShelf.TOP.map { (id, title) -> folder(id, title) }.toMutableList())
            return
        }
        result.detach()
        val app = applicationContext
        if (parentId == CarShelf.PHONE) {   // Music on device's (item 47): from the phone, no server needed
            work.execute {
                LocalMusic.load(app)
                result.sendResult(CarShelf.phone(LocalMusic.albums.map(LocalMusic::phone)).map { localAlbum(it) }.toMutableList())
            }
            return
        }
        work.execute {
            val c = Store.client(app)
            // A list that doesn't come (away, the phone's connection busy fetching the next track: item 45) leaves the car
            // what it showed last, never an empty list; one that comes is kept for that.
            val items = if (c == null) CarPlay.lists[parentId].orEmpty() else runCatching { list(c, parentId) }.fold(
                { CarPlay.lists[parentId] = it; it },
                { AppLog.line("CAR", "the list didn't come: ${it.message}" + (if (CarPlay.lists[parentId] != null) "; the last one shown" else ""), anomaly = true); CarPlay.lists[parentId].orEmpty() })
            result.sendResult(items.toMutableList())
        }
    }

    private fun list(c: ServerClient, parentId: String): List<MediaBrowser.MediaItem> {
        val lib = LibraryClient { c.getJson(it, CAR_LIST_MS) }
        val items = when (parentId) {
            CarShelf.RANDOM -> CarShelf.random(lib.randomAlbums(CarShelf.COUNT))
            CarShelf.PICKS -> CarShelf.picks(lib.smartPicks())
            else -> emptyList()
        }
        return items.map { album(it, c) }
    }

    private fun folder(id: String, title: String) = MediaBrowser.MediaItem(MediaDescription.Builder().setMediaId(id).setTitle(title).build(), MediaBrowser.MediaItem.FLAG_BROWSABLE)

    private fun album(a: CarItem, c: ServerClient): MediaBrowser.MediaItem {
        val d = MediaDescription.Builder().setMediaId(a.id).setTitle(a.title).setSubtitle(a.subtitle)
        cover(c, a.imageKey, a.image)?.let { d.setIconBitmap(it) }
        return MediaBrowser.MediaItem(d.build(), MediaBrowser.MediaItem.FLAG_PLAYABLE)
    }

    /** One of the phone's albums: its cover read from the phone. */
    private fun localAlbum(a: CarItem): MediaBrowser.MediaItem {
        val d = MediaDescription.Builder().setMediaId(a.id).setTitle(a.title).setSubtitle(a.subtitle)
        a.imageKey?.let { k -> LocalMusic.art(applicationContext, k.removePrefix("phone-"))?.let { f -> runCatching { BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inSampleSize = 2 }) }.getOrNull()?.let { d.setIconBitmap(it) } } }
        return MediaBrowser.MediaItem(d.build(), MediaBrowser.MediaItem.FLAG_PLAYABLE)
    }

    /** A cover as a picture, 300 square, kept for the car's next look. */
    private fun cover(c: ServerClient, key: String?, image: String?): Bitmap? {
        val url = key?.let { c.imageUrl(it, 300) } ?: image?.let { c.absoluteUrl(com.musicd.mallard.client.LyrionIcon.path(it)) } ?: return null
        CarPlay.covers[url]?.let { return it }
        return runCatching { c.bytes(url).let { BitmapFactory.decodeByteArray(it, 0, it.size) } }.getOrNull()?.also { if (CarPlay.covers.size < 200) CarPlay.covers[url] = it }
    }
}

/** What the car's taps play, on this phone (its media session's onPlayFromMediaId, NowPlayingService). */
/** How long a car list may take: away, on mobile data, the phone's link is shared with the track being fetched (item 45:
 *  the server answered in 3 ms and the default 8 s still ran out). */
private const val CAR_LIST_MS = 20_000

internal object CarPlay {
    /** The car is connected: the session stays up however long nothing plays. */
    @Volatile var held = false
    val covers = ConcurrentHashMap<String, Bitmap>()
    /** Each list as the car last got it: shown again when the next doesn't come (item 45). */
    val lists = ConcurrentHashMap<String, List<MediaBrowser.MediaItem>>()
    private val work = Executors.newSingleThreadExecutor { r -> Thread(r, "car").apply { isDaemon = true } }

    /** [mediaId] played on this phone: This phone made the room first (at home), then the album played there. */
    fun play(context: android.content.Context, mediaId: String) {
        val app = context.applicationContext
        work.execute {
            CarShelf.phoneKeyOf(mediaId)?.let { key -> PhoneStreamService.playPhone(app, key, -1, "play_now"); return@execute }   // on the phone itself
            val c = Store.client(app) ?: return@execute
            if (PhoneZone.id == null) PhoneZone.here(app)
            var waited = 0
            while (PhoneZone.id == null && waited < 15_000) { Thread.sleep(250); waited += 250 }
            val room = PhoneZone.id ?: run { AppLog.line("CAR", "this phone's player didn't start", anomaly = true); return@execute }
            // A Smart Pick the library hasn't plays from the pick its id carries (item 189); a tap that names nothing says so.
            val offset = CarShelf.offsetOf(mediaId)
            val pick = CarShelf.pickOf(mediaId)
            runCatching {
                when {
                    offset != null -> c.playAlbum(offset, room, "play_now")
                    pick != null -> c.playSmartPick(pick, room, "play_now")
                    else -> AppLog.line("CAR", "nothing to play for $mediaId (a list from before Mallard restarted?)", anomaly = true)
                }
            }.onFailure { AppLog.line("CAR", "couldn't play ${pick?.let { "${it.artist} – ${it.album}" } ?: mediaId}: ${it.message}", anomaly = true) }
            NowPlayingService.start(app)
        }
    }
}
