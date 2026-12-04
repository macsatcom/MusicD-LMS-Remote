package com.musicd.mallard

import android.content.Context
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.CacheWriter
import androidx.media3.exoplayer.ExoPlayer
import com.musicd.mallard.client.CachePlan
import com.musicd.mallard.client.PhoneStream
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.AheadTrack
import com.musicd.mallard.client.OfflineQueue
import com.musicd.mallard.client.phoneAheadTracks
import java.util.concurrent.Executors

/**
 * This phone's tracks kept ahead (Mandarin's fetchAhead, owner request "add caching like Mandarin has"): the next tracks
 * of its queue — 20 on Wi-Fi, 10 on mobile data unless chosen — fetched into the phone's cache (StreamCache) by their LMS
 * id, in the form the phone plays them where it is now (the file, or away its Opus), so they play without the network:
 * through a dead spot, or on mobile data without using any. LMS hands its player only one track ahead, so the queue
 * ahead is asked of the server (/api/phone/ahead). The playing track first (Mandarin's v0.8.17): the tracks ahead wait
 * while the player is short of what it plays ([CachePlan.aheadWaits]).
 */
@OptIn(UnstableApi::class)
internal class PhoneAhead(
    private val c: Context, private val player: ExoPlayer, private val cache: CacheDataSource.Factory,
    private val client: () -> ServerClient?, private val playerId: String, private val opus: () -> String?,
    /** The phone's own list away (item 143, OwnList): the tracks ahead are its own, kept made by the plugin; null: Lyrion's queue. */
    private val upcoming: (() -> List<AheadTrack>)? = null
) {
    private val main = Handler(Looper.getMainLooper())
    private val fetcher = Executors.newSingleThreadExecutor { r -> Thread(r, "ahead").apply { isDaemon = true } }
    @Volatile private var gen = 0
    @Volatile private var writer: CacheWriter? = null
    @Volatile private var waits = true
    @Volatile private var running = true

    /** The player's state, looked at on the main thread each second while fetching: whether the tracks ahead wait. */
    private val watch = object : Runnable {
        override fun run() {
            if (!running) return
            waits = CachePlan.aheadWaits(waits, player.playbackState == Player.STATE_BUFFERING, player.isLoading, player.totalBufferedDuration)
            main.postDelayed(this, 1000)
        }
    }

    /** The track playing, by its id (PhoneRelay): where Lyrion's queue ahead was asked from (item 107). */
    var current: () -> String? = { null }
    /** Lyrion's queue after [askedAt] as last asked, with each track's names: what the phone plays on with offline (item 107). */
    @Volatile var order: List<AheadTrack> = emptyList()
        private set
    @Volatile private var askedAt: String? = null

    /** The track to play after [cur] while Lyrion can't be reached: the next of its queue, only when held whole (OfflineQueue). */
    fun nextOffline(cur: String): String? = OfflineQueue.next(order.map { it.id }, askedAt, cur) { StreamCache.complete(c, CachePlan.key(it, opus())) }

    /** What Now playing says of track [id] while the phone plays it on its own. */
    fun track(id: String?): AheadTrack? = id?.let { i -> order.firstOrNull { it.id == i } ?: AheadTrack(i) }

    /** The queue moved on, or a track was added: looked at again in a moment (once, however often asked). */
    fun soon() { if (running) { main.removeCallbacks(go); main.postDelayed(go, 2_000) } }

    fun stop() { running = false; gen++; writer?.cancel(); main.removeCallbacks(go); main.removeCallbacks(watch); fetcher.shutdownNow() }

    private fun metered() = runCatching { c.getSystemService(ConnectivityManager::class.java).isActiveNetworkMetered }.getOrDefault(true)

    private val go = Runnable {
        if (!running) return@Runnable
        val g = ++gen
        writer?.cancel()
        val asOpus = opus()
        val count = CachePlan.count(metered(), Store.cacheWifi(c), Store.cacheMobile(c))
        val at = current()
        val given = upcoming?.invoke()?.take(count)
        main.removeCallbacks(watch); watch.run()
        fetcher.execute {
            if (given != null) runCatching {   // the plugin keeps the phone's own next tracks made, in the form they're fetched in
                client()?.post("/api/phone/keep", org.json.JSONObject().put("device_id", com.musicd.mallard.client.ThisPhone.deviceId)
                    .put("ids", org.json.JSONArray(given.map { it.id })).put("opus", asOpus != null)
                    .put("kbps", asOpus?.removePrefix("opus")?.toIntOrNull() ?: 256))
            }
            val tracks = given ?: runCatching { client()?.phoneAheadTracks(playerId, count, asOpus) ?: emptyList() }.getOrElse { AppLog.line("CACHE", "the queue ahead didn't come: ${it.message}"); return@execute }
            if (g == gen && at != null) { order = tracks; askedAt = at }   // kept only as answered: offline, the last good one stands
            val ids = tracks.map { it.id }
            val todo = CachePlan.toFetch(ids.map { CachePlan.key(it, asOpus) }, count) { StreamCache.complete(c, it) }
            var done = 0
            var missed = 0
            for (key in todo) {
                val id = key.removePrefix("t").substringBefore(':')
                while (waits) { if (g != gen || !running) return@execute; try { Thread.sleep(500) } catch (e: InterruptedException) { return@execute } }
                if (g != gen || !running) return@execute
                val w = CacheWriter(cache.createDataSource(), DataSpec.Builder().setUri(Uri.parse(PhoneStream.filePath(id, asOpus))).setKey(key).build(), null, null)
                writer = w
                // One track that won't come (its making failed in Lyrion) doesn't hold back the ones after it: each is tried,
                // and the missed ones again in 30 s. A partial fetch is never kept as whole (CacheWriter keeps only what came).
                try { w.cache(); done++ } catch (e: Exception) {
                    if (g != gen || !running) return@execute
                    missed++
                    AppLog.line("CACHE", "couldn't fetch track $id ahead: ${e.message}")
                } finally { if (writer === w) writer = null }
            }
            if (missed > 0 && g == gen) main.postDelayed({ if (g == gen) soon() }, 30_000)
            if (done > 0) AppLog.line("CACHE", "kept $done track(s) ahead on the phone" + (asOpus?.let { " as $it" } ?: "") + (if (missed > 0) ", $missed to try again" else ""))
            last = Status(ids.size, ids.count { StreamCache.complete(c, CachePlan.key(it, asOpus)) }, metered())
        }
    }

    /** What the cache holds of the queue ahead, for Settings: wanted, on the phone, on mobile data. */
    data class Status(val wanted: Int, val have: Int, val metered: Boolean)

    companion object { @Volatile var last: Status? = null }
}
