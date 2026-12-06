package com.musicd.mallard

import android.os.Handler
import android.os.Looper
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.MediaSource
import com.musicd.mallard.client.CachePlan
import com.musicd.mallard.client.OfflineQueue
import com.musicd.mallard.client.PhoneOwn
import com.musicd.mallard.client.PhoneStream
import com.musicd.mallard.client.PhoneLevel
import com.musicd.mallard.client.RelayCommand
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.SignalNow
import com.musicd.mallard.client.ThisPhone
import com.musicd.mallard.client.phoneAt
import com.musicd.mallard.client.phoneNote
import com.musicd.mallard.client.phoneReport
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * This phone's player, as Mandarin's phone zone: the server's player (lib/relayplayer.js) hands the phone each track LMS
 * plays, and this plays them — one ExoPlayer item per track, so gapless — and tells the server what it plays (started,
 * where it is, the end), which it tells LMS. Commands arrive on the player's event channel (Server-Sent Events), read on
 * a thread of their own and acted on on the main thread. Each track is the file itself (bit-perfect; at home always) or,
 * away with Opus chosen, its Opus (256, 128 or 96 kbps) — decided as it is queued, so a track keeps the form it started in. LMS's
 * ReplayGain for each comes with it and is applied on the phone (TrackGain). The sound goes where PhoneStreamService's
 * sinks send it: the USB DAC with USB direct on. The volume is the phone's own (PhoneVolume).
 */
internal class PhoneRelay(
    private val player: ExoPlayer, private val client: () -> ServerClient?, private val playerId: String, private val opus: () -> String?,
    private val files: MediaSource.Factory, private val bytes: MediaSource.Factory, private val ahead: PhoneAhead,
    private val kept: (String) -> Boolean,
    /** A kept track let go (StreamCache.remove): one that wouldn't play by its id isn't tried from the phone's cache again. */
    private val drop: (String) -> Unit = {},
    /** The server's words for the person (`say`: Lyrion sent no audio, and why), shown by the service. */
    private val onSay: (String) -> Unit = {},
    /** Hello again (PhoneZone.helloAgain): Lyrion let this phone's player go during a long outage (item 107). Blocking. */
    private val rehello: () -> Boolean = { false }
) {
    private val main = Handler(Looper.getMainLooper())
    private val reports = Executors.newSingleThreadExecutor()
    @Volatile private var running = true
    private var reader: Thread? = null
    @Volatile private var conn: HttpURLConnection? = null
    private val started = HashSet<Int>()
    /** Where in a track the phone was when it started it: a stream begun mid-track (a seek) counts from there, as LMS does. */
    private val base = HashMap<Int, Long>()
    /** LMS's ReplayGain per track, in dB (null: none). */
    private val gainDb = HashMap<Int, Double?>()
    /** What each track plays as ("opus", "opus128", "opus96" or "orig"), said with its start (Now playing's quality line). */
    private val forms = HashMap<Int, String>()
    /** A track played by its id, as the player's own bytes instead: for when it won't play that way (taken up once). */
    private val fallback = HashMap<Int, MediaSource>()
    /** Where in the track a by-id item was started (Lyrion's start part-way): its position counts from there, as Lyrion's. */
    private val startAt = HashMap<Int, Long>()
    /** The cache key a by-id item plays under ("t<id>:<form>", CachePlan.key), to let it go when it won't play. */
    private val keys = HashMap<Int, String>()

    // PLAYING ON FROM THE PHONE'S CACHE (owner, 2 Dec, item 107; core OfflineQueue): while Lyrion can't be reached its next track
    // never comes, so the phone plays on by itself, in Lyrion's queue order, tracks it holds whole — its own items, under
    // negative numbers, which reports leave out; back in touch it says where it is and Lyrion goes there.
    /** Each item's track id: Lyrion's by their number, the phone's own (negative) too. */
    private val trackIds = HashMap<Int, String>()
    /** A phone's own item Lyrion took up (its number for it), once Lyrion is back on the track the phone plays. */
    private val alias = HashMap<Int, Int>()
    private var ownSeq = 0
    @Volatile private var channelUp = false
    private var downSince = 0L
    private var playedOwn = false
    /** After saying where it is: until when, and for which track, Lyrion's stop and restarts of it don't touch the player. */
    private var resyncUntil = 0L
    private var resyncId: String? = null
    private var resyncPlaying = true
    @Volatile private var playingNow = false
    private var waiting = false   // the channel waiting for the phone's Tailscale, said once (the channel's thread)

    private val listener = object : Player.Listener {
        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            if (LocalNow.on) return   // Music on device has the player (LocalNow): nothing of Lyrion's to report
            note("now on #${seq()} (${mediaItem?.localConfiguration?.uri})"); gains(); ahead.soon(); if (player.isPlaying) startedNow(); publish(); confirm()
        }
        override fun onPositionDiscontinuity(oldPosition: Player.PositionInfo, newPosition: Player.PositionInfo, reason: Int) { if (!LocalNow.on) publish() }
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (LocalNow.on) return
            note((if (isPlaying) "playing" else "not playing") + " #${seq()} at ${player.currentPosition} ms" +
                (if (isPlaying) ", ${player.audioFormat?.let { "${it.sampleMimeType} ${it.sampleRate} Hz ${it.channelCount} ch" } ?: "no format"}, gain ${"%.2f".format(TrackGain.gain)}, volume ${player.volume}, phone volume ${ThisPhone.volume?.level()}" else "") +
                (if (!isPlaying && player.playbackSuppressionReason != Player.PLAYBACK_SUPPRESSION_REASON_NONE) ", suppressed (${player.playbackSuppressionReason})" else ""))
            playingNow = isPlaying
            if (isPlaying) { startedNow(); confirm() }; pos(); publish()
        }
        // The phone stopped itself (headphones or Bluetooth gone, another app took the sound): Lyrion told, so it doesn't go
        // on thinking this player plays — and resume it when the player next says hello (owner, bug-list item 60).
        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
            if (LocalNow.on || playWhenReady) return
            if (reason != Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_BECOMING_NOISY && reason != Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_FOCUS_LOSS) return
            note("paused by the phone (${if (reason == Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_BECOMING_NOISY) "sound output gone" else "another app's sound"}); Lyrion told")
            runCatching { reports.execute { runCatching { client()?.control(playerId, "pause") } } }
        }
        override fun onPlaybackStateChanged(state: Int) {
            if (LocalNow.on) return
            note("#${seq()}: " + when (state) { Player.STATE_BUFFERING -> "buffering"; Player.STATE_READY -> "ready"; Player.STATE_ENDED -> "ended"; else -> "idle" } + " at ${player.currentPosition} ms")
            if (state == Player.STATE_ENDED) { val s = seq(); report("drained", s, 0, false); carryOn() }
            publish()
        }
        override fun onPlayerError(error: PlaybackException) {
            if (LocalNow.on) return
            val s = seq()
            val i = player.currentMediaItemIndex
            val fb = fallback.remove(s)
            if (fb != null && i >= 0) {
                // By its id it wouldn't play (the file, or its Opus, didn't come): the same track as the player's bytes.
                note("track #$s didn't play by its id (${error.errorCodeName}: ${error.cause?.message}); playing the player's stream of it", true)
                // What the phone holds of it is no good (a track that came as nothing was once kept as whole, 2 Dec): let go, so
                // the tracks-ahead fetch it again whole and it is never played from that copy again.
                keys.remove(s)?.let { k -> reports.execute { drop(k) }; ahead.soon() }
                // the player's bytes begin where Lyrion started the track: the place in them is the place in the track less that
                val at = (player.currentPosition - (startAt.remove(s) ?: 0)).coerceAtLeast(0)
                player.removeMediaItem(i); player.addMediaSource(i, fb); player.seekTo(i, at); player.prepare()
                return
            }
            note("track #$s couldn't play (${error.errorCodeName}: ${error.cause?.message}); skipped", true)
            report("failed", s, 0, false)
            if (player.hasNextMediaItem()) { player.seekToNextMediaItem(); player.prepare() }   // playing on only if it was (item 60)
        }
    }
    private val ticker = object : Runnable {
        override fun run() {
            if (player.isPlaying && !LocalNow.on) pos()
            if (!LocalNow.on) carryOn()
            main.postDelayed(this, 1000)
        }
    }

    fun start() {
        player.addListener(listener)
        ahead.current = { player.currentMediaItem?.mediaId?.toIntOrNull()?.let { trackIds[it] } }
        PhoneNow.playerId = playerId
        // play/pause of this phone's own room: the phone acts first, Lyrion is told after (core ThisPhone.transport, item 108)
        com.musicd.mallard.client.ThisPhone.transport = { zone, cmd -> if (zone != playerId || LocalNow.on) null else transport(cmd) }
        main.postDelayed(ticker, 1000)
        reader = Thread({ listen() }, "relay-events").apply { isDaemon = true; start() }
        note("this phone plays Lyrion's tracks, one item each; phone volume ${ThisPhone.volume?.level()}, USB DAC ${if (UsbDriver.active) "on" else "off"}")
    }

    fun stop() {
        running = false
        runCatching { conn?.disconnect() }
        reader?.interrupt()
        main.removeCallbacks(ticker)
        player.removeListener(listener)
        if (PhoneNow.playerId == playerId) { PhoneNow.playerId = null; PhoneNow.own = null }
        com.musicd.mallard.client.ThisPhone.transport = null
        reports.shutdownNow()
        ahead.stop()
    }

    private fun seq(): Int = (player.currentMediaItem?.mediaId?.toIntOrNull() ?: 0).let { alias[it] ?: it }

    /** The track playing, by its id (Lyrion's or the phone's own item). */
    private fun currentTrackId(): String? = player.currentMediaItem?.mediaId?.toIntOrNull()?.let { trackIds[it] }

    /** The phone tells the plugin what it did with the track it plays from the plugin's file (item 180); then it is shown. */
    private fun confirm() = SignalCheck.soon(player, { playerId }, { m -> m.mediaId.toIntOrNull()?.let { trackIds[it] } }, client) { publish() }

    /** What the screens show of this phone's own player (PhoneNow, item 108); on its own item, that track's names. */
    private fun publish() {
        if (LocalNow.on) return
        val m = player.currentMediaItem?.mediaId?.toIntOrNull()
        val own = m != null && m < 0 && alias[m] == null
        PhoneNow.own = if (player.mediaItemCount == 0) null else PhoneOwn(player.isPlaying, player.currentPosition, System.currentTimeMillis(),
            player.duration.takeIf { it > 0 }, if (own) ahead.track(trackIds[m]) else null,
            SignalNow.of(m?.let { trackIds[it] }))
    }

    /** A play or pause for this phone's room, on any thread: done on the player; what Lyrion is to be told (item 108). */
    private fun transport(cmd: String): String? {
        val play = when (cmd) { "play" -> true; "pause" -> false; "playpause" -> !playingNow; else -> return null }
        main.post {
            // silenced (another app's sound, a stall): asked again, so the phone takes the sound back
            if (play) { if (player.playWhenReady && !player.isPlaying) player.playWhenReady = false; player.play() } else player.pause()
        }
        return if (play) "play" else "pause"
    }

    /** No word from Lyrion and nothing after the track playing: the next of Lyrion's queue from the phone's cache (item 107). */
    private fun carryOn() {
        if (channelUp || LocalNow.on || !player.playWhenReady || player.mediaItemCount == 0 || player.hasNextMediaItem()) return
        val cur = currentTrackId() ?: return
        val next = ahead.nextOffline(cur) ?: return
        val s = --ownSeq
        trackIds[s] = next
        val asOpus = opus()
        val item = MediaItem.Builder().setUri(PhoneStream.filePath(next, asOpus)).setMediaId(s.toString()).apply { if (asOpus != null) setMimeType("audio/ogg") }.build()
        gainDb[s] = null
        player.addMediaSource(files.createMediaSource(item))
        playedOwn = true
        note("no word from Lyrion: the next track of its queue from the phone's cache, $next")
        if (player.playbackState == Player.STATE_ENDED) { player.seekTo(player.mediaItemCount - 1, 0); player.prepare() }
        gains()
    }

    /** The event channel open again: after a while without it, Lyrion is told where the phone is, and goes there (item 107). */
    private fun channelBack() {
        val was = channelUp
        channelUp = true
        if (was) return
        val away = downSince > 0 && android.os.SystemClock.elapsedRealtime() - downSince > OUTAGE_MS
        downSince = 0
        if (!playedOwn && !away) return
        playedOwn = false
        val tid = currentTrackId() ?: return
        val ms = player.currentPosition.coerceAtLeast(0)
        val playing = player.playWhenReady
        resyncId = tid; resyncPlaying = playing; resyncUntil = android.os.SystemClock.elapsedRealtime() + OfflineQueue.RESYNC_MS
        note("back in touch with Lyrion: it goes to track $tid at $ms ms, where the phone is")
        runCatching { reports.execute { runCatching { client()?.phoneAt(playerId, tid, ms, playing) }.onFailure { note("Lyrion didn't go where the phone is: ${it.message}") } } }
    }

    private fun channelDown() {
        if (!channelUp) return
        channelUp = false
        downSince = android.os.SystemClock.elapsedRealtime()
    }

    private fun resyncing(): Boolean = android.os.SystemClock.elapsedRealtime() < resyncUntil

    /** Lyrion back on the track the phone plays, near where it is: taken up as that track, never started again (item 107). */
    private fun adopt(c: RelayCommand) {
        val m = player.currentMediaItem?.mediaId?.toIntOrNull() ?: return
        alias[m] = c.seq
        c.trackId?.let { trackIds[c.seq] = it }
        gainDb[c.seq] = c.gainDb
        forms[c.seq] = opus() ?: "orig"
        if (c.startMs > 0) startAt[c.seq] = c.startMs else startAt.remove(c.seq)
        for (i in player.mediaItemCount - 1 downTo player.currentMediaItemIndex + 1) player.removeMediaItem(i)   // Lyrion sends what's next
        resyncId = null   // taken up; the window stays a moment for the stop and resume that follow Lyrion's jump
        note("Lyrion is back on the track the phone plays (#${c.seq}); it goes on from here")
        if (started.add(c.seq)) { base[c.seq] = c.startMs; report("started", c.seq, 0, true, forms[c.seq]) }
        gains(); ahead.soon(); publish()
    }

    /** The track heard now and the one after it: their ReplayGain, for the decoders to take up as they move on. */
    private fun gains() {
        val i = player.currentMediaItemIndex
        fun at(k: Int) = if (k in 0 until player.mediaItemCount) TrackGain.of(player.getMediaItemAt(k).mediaId.toIntOrNull()?.let { gainDb[alias[it] ?: it] }) else 1.0
        TrackGain.gains(at(i), at(i + 1))
    }

    private fun startedNow() {
        val s = seq()
        if (s <= 0 || !started.add(s)) return
        base[s] = startAt[s] ?: player.currentPosition.coerceAtLeast(0)
        fallback.keys.removeAll { it < s }; forms.keys.removeAll { it < s }; startAt.keys.removeAll { it < s }
        report("started", s, 0, true, forms[s])
    }

    private fun pos() {
        val s = seq()
        if (s <= 0 || s !in started) return
        report("pos", s, (player.currentPosition - (base[s] ?: 0)).coerceAtLeast(0), player.isPlaying)
    }

    /** A line for the app's log and the server's (owner report: no sound, and nothing to say why). */
    private fun note(msg: String, anomaly: Boolean = false) {
        AppLog.line("PHONE", msg, anomaly)
        if (running) runCatching { reports.execute { runCatching { client()?.phoneNote(playerId, msg) } } }
    }

    private fun report(ev: String, s: Int, ms: Long, playing: Boolean, form: String? = null) {
        if (!running || s <= 0) return   // the phone's own items (item 107): Lyrion knows nothing of them
        val vol = ThisPhone.volume?.let { runCatching { PhoneLevel(it.level(), it.muted()) }.getOrNull() }   // for the other devices' sliders (item 260)
        runCatching { reports.execute { runCatching { client()?.phoneReport(playerId, ev, s, ms, playing, form, vol) } } }
    }

    /** The relay's event channel, held open; taken up again after a moment if it drops. */
    private fun listen() {
        while (running) {
            // Offline (item 174): not asked for until the app is online again; the phone plays on from its cache meanwhile (item 107).
            if (com.musicd.mallard.client.Offline.gate) { main.post { channelDown() }; runCatching { Thread.sleep(2_000) }; continue }
            // The phone's Tailscale stopped itself (off screen, item 179): the channel waits for it, said once, rather than
            // knocking on a closed port every 2 s; while the phone plays, the way is started again at once.
            if (Away.resting()) {
                if (playingNow) Away.wake()
                else if (!waiting) { waiting = true; AppLog.line("AWAY", "the phone's Tailscale stopped itself: the relay's channel waits for it") }
                main.post { channelDown() }; runCatching { Thread.sleep(2_000) }; continue
            }
            waiting = false
            runCatching {
                // Where the server is now (home, or away through the phone's Tailscale): looked up again at each connection.
                val base = client()?.address?.baseUrl ?: throw IllegalStateException("no server")
                val c = URL(base + PhoneStream.eventsPath(playerId)).openConnection() as HttpURLConnection
                conn = c
                c.connectTimeout = 10_000; c.readTimeout = 45_000   // the server pings every 15 s
                c.setRequestProperty("Accept", "text/event-stream")
                com.musicd.mallard.client.ServerLogin.headerFor(c.url.toString(), base)?.let { c.setRequestProperty("Authorization", it) }
                if (c.responseCode == 404 && rehello()) throw IllegalStateException("events: Lyrion had let the player go; said hello again")
                if (c.responseCode != 200) throw IllegalStateException("events: HTTP ${c.responseCode}")
                main.post { channelBack() }
                BufferedReader(InputStreamReader(c.inputStream, Charsets.UTF_8)).use { r ->
                    while (running) {
                        val line = r.readLine() ?: break
                        if (!line.startsWith("data:")) continue
                        val cmd = RelayCommand.parse(line.removePrefix("data:").trim()) ?: continue
                        main.post { act(cmd) }
                    }
                }
            }.onFailure { if (running) AppLog.line("AWAY", "the relay's channel dropped (${it.message}); again in a moment") }
            main.post { channelDown() }
            if (running) runCatching { Thread.sleep(2_000) }
        }
    }

    /** One command, on the main thread. */
    private fun act(c: RelayCommand) {
        if (!running) return
        // Music on device has the player (LocalNow): Lyrion's pause, resume and stop aren't for it; a fresh track from Lyrion
        // (asked to play to this phone again) takes the player back, as Mandarin's server load does.
        if (LocalNow.on) { if (c.cmd == "add" && c.fresh) LocalNow.end() else return }
        // Just after saying where the phone is (item 107): Lyrion's stop, and its restarts of that track from elsewhere in it,
        // are its jump there — the phone plays on; the restart at the phone's place is taken up as that track.
        if (resyncing() && c.cmd == "stop") { note("Lyrion's stop on its way to where the phone is: the phone plays on"); return }
        if (resyncing() && c.cmd == "resume" && !resyncPlaying) return   // paused on the phone: Lyrion's restart is paused after it
        if (resyncing() && c.cmd == "add" && c.fresh && c.trackId != null && c.trackId == resyncId) {
            if (OfflineQueue.same(currentTrackId(), player.currentPosition, c.trackId, c.startMs)) adopt(c)
            else note("Lyrion's restart of track ${c.trackId} from ${c.startMs} ms on its way to where the phone is: the phone plays on")
            return
        }
        when (c.cmd) {
            "add" -> {
                val asOpus = opus()
                // BY ITS ID (owner, 1 Dec: "it's the plugin doing all of it"): from the phone's cache when it holds it whole,
                // else from Mallard in Lyrion as it is made — the player's bytes only with no id, or for a start part-way into
                // a track not whole anywhere (core RelayCommand.byId; the Docker server's adds keep its by-id-when-held rule).
                // Relative addresses: sent where the server is now (PhoneStreamService).
                val held = c.trackId?.let { kept(CachePlan.key(it, asOpus)) } == true
                val byId = c.byId(held)
                note("add #${c.seq}: ${if (c.fresh) "fresh" else "next"}, ${if (c.play) "play" else "hold"}, " +
                    (if (byId != null) "track $byId " + (if (held) "from the phone's cache" else "from Lyrion's plugin") + (if (c.startMs > 0) " from ${c.startMs} ms" else "")
                    else "the player's bytes" + (c.trackId?.let { " (track $it" + (if (c.startMs > 0) ", from ${c.startMs} ms, not whole yet)" else ", not cached yet)") } ?: "")) +
                    (asOpus?.let { " as $it" } ?: "") + ", ${c.mime}, gain ${c.gainDb} dB")
                val path = byId?.let { PhoneStream.filePath(it, asOpus) } ?: PhoneStream.trackPath(playerId, c.seq, asOpus)
                val item = MediaItem.Builder().setUri(path).setMediaId(c.seq.toString())
                    .apply { val m = if (asOpus != null) "audio/ogg" else c.mime; if (m.isNotEmpty()) setMimeType(m) }.build()
                val source = (if (byId != null) files else bytes).createMediaSource(item)
                if (byId != null) fallback[c.seq] = bytes.createMediaSource(item.buildUpon().setUri(PhoneStream.trackPath(playerId, c.seq, asOpus)).build())
                if (byId != null) keys[c.seq] = CachePlan.key(byId, asOpus) else keys.remove(c.seq)
                gainDb[c.seq] = c.gainDb
                forms[c.seq] = asOpus ?: "orig"
                (byId ?: c.trackId)?.let { trackIds[c.seq] = it }
                if (byId != null && c.startMs > 0) startAt[c.seq] = c.startMs else startAt.remove(c.seq)
                if (c.fresh) {
                    if (byId != null && c.startMs > 0) player.setMediaSource(source, c.startMs) else player.setMediaSource(source)
                    player.prepare()
                    player.playWhenReady = c.play
                } else {
                    player.addMediaSource(source)
                    // Only a FRESH add decides whether to play (item 60): a next track coming to a player idle or at its end goes on
                    // as it was — playing if it was playing, never started (a restarted service, or the network changing).
                    if (player.playbackState == Player.STATE_IDLE || player.playbackState == Player.STATE_ENDED) player.prepare()
                }
                gains()
                ahead.soon()
            }
            "drop" -> for (i in player.mediaItemCount - 1 downTo 0) {
                if (i != player.currentMediaItemIndex && player.getMediaItemAt(i).mediaId == c.seq.toString()) player.removeMediaItem(i)
            }
            "stop" -> { player.stop(); player.clearMediaItems(); started.clear(); base.clear(); gainDb.clear(); fallback.clear(); keys.clear(); forms.clear(); trackIds.clear(); alias.clear(); TrackGain.reset(); publish() }
            "pause" -> player.pause()
            "resume" -> player.play()
            "say" -> { note("the server says: ${c.text}", anomaly = true); onSay(c.text) }
            "volume" -> setVolume(c)
        }
    }

    /** Another device moved this phone's volume (item 260): Android's media volume, or the USB DAC's level, then said back. */
    private fun setVolume(c: RelayCommand) {
        val v = ThisPhone.volume ?: return
        c.mute?.let { v.mute(it) }
        val to = c.level ?: v.level()?.let { if (c.delta != 0) it + c.delta else null }
        if (to != null) v.set(to.coerceIn(0, 100))
        AppLog.line("PHONE", "volume set from another device: ${c.level ?: (if (c.delta != 0) "%+d".format(c.delta) else "")}${c.mute?.let { if (it) " muted" else " unmuted" } ?: ""}")
        val s = seq()
        if (s > 0 && s in started) report("pos", s, (player.currentPosition - (base[s] ?: 0)).coerceAtLeast(0), player.isPlaying)
    }

    private companion object {
        /** A channel down this long: on its return Lyrion is told where the phone is, whatever it played (item 107). */
        const val OUTAGE_MS = 20_000L
    }
}
