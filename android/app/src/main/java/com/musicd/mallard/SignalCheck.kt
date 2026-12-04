package com.musicd.mallard

import android.os.Handler
import androidx.annotation.OptIn
import android.os.Looper
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.analytics.AnalyticsListener
import com.musicd.mallard.client.LocalQuality
import com.musicd.mallard.client.PhoneSeen
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.SignalNow
import com.musicd.mallard.client.phonePath
import java.util.concurrent.Executors

/**
 * THE PHONE'S HALF OF THE SIGNAL PATH (item 180, owner: "the phone can verify and confirm this back to the plugin"): what
 * the phone itself did, measured where it happens — the decoder Android chose (the player's analytics), what came out of
 * it (WordsSink), the Opus header gain that decoder took (OpusDecoder), the ReplayGain applied (TrackGain) and where the
 * sound went (UsbAudioSink: the DAC's own stream, or Android's audio). A few seconds into each track the plugin is told,
 * and its answer (the whole path, ticked only when the phone's report matches what it made) is what Now playing shows.
 * Only a track played from the plugin's own file (/api/phone/file) is confirmed: Lyrion's bytes say nothing of a file.
 */
@OptIn(UnstableApi::class)
internal object SignalCheck {
    @Volatile private var decoder: String? = null
    @Volatile private var pcm: String? = null
    @Volatile private var rate: Int? = null
    @Volatile private var channels: Int? = null
    @Volatile private var usb = false
    @Volatile private var outRate: Int? = null
    @Volatile private var outBits: Int? = null

    private val main = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private var pending: Runnable? = null
    @Volatile private var asked: String? = null

    /** The decoder Android chose for the track being decoded. */
    val analytics = object : AnalyticsListener {
        override fun onAudioDecoderInitialized(eventTime: AnalyticsListener.EventTime, decoderName: String, initializedTimestampMs: Long, initializationDurationMs: Long) {
            decoder = if (decoderName.startsWith("libopuslibopus")) decoderName.removePrefix("libopus") else decoderName   // media3: "libopus" + "libopus 1.5.2"
        }
    }

    /** What came out of the decoder (WordsSink.configure). */
    fun decoded(f: Format) {
        pcm = PhoneSeen.pcmOf(f.pcmEncoding == C.ENCODING_PCM_FLOAT, when (f.pcmEncoding) {
            C.ENCODING_PCM_8BIT -> 8
            C.ENCODING_PCM_16BIT, C.ENCODING_PCM_16BIT_BIG_ENDIAN -> 16
            C.ENCODING_PCM_24BIT, C.ENCODING_PCM_24BIT_BIG_ENDIAN -> 24
            C.ENCODING_PCM_32BIT, C.ENCODING_PCM_32BIT_BIG_ENDIAN -> 32
            else -> null
        })
        rate = f.sampleRate.takeIf { it > 0 }; channels = f.channelCount.takeIf { it > 0 }
    }

    /** Where the sound went (UsbAudioSink.configure): the DAC's stream at [r]/[bits], or Android's audio at [r]. */
    fun out(toUsb: Boolean, r: Int?, bits: Int?) { usb = toUsb; outRate = r?.takeIf { it > 0 }; outBits = if (toUsb) bits else null }

    /** What the phone did with what [p] plays now; for Opus, the MALLARD comment of the very copy it plays (item 184). */
    fun seen(p: Player): PhoneSeen {
        val d = decoder
        val opus = d != null && d.contains("opus", ignoreCase = true)
        return PhoneSeen(d, pcm, rate, channels, if (opus) androidx.media3.decoder.opus.OpusDecoder.lastHeaderGain / 256.0 else null,
            PhoneSeen.db(TrackGain.gain), usb, outRate, outBits, if (opus) PhoneSeen.markOf(comments(p)) else null)
    }

    /** The Ogg comments ("KEY=value") of what [p] plays, as Media3's Ogg reader passes them up in the format's metadata. */
    private fun comments(p: Player): List<String> {
        val m = (p as? androidx.media3.exoplayer.ExoPlayer)?.audioFormat?.metadata ?: return emptyList()
        return (0 until m.length()).mapNotNull { (m.get(it) as? androidx.media3.extractor.metadata.vorbis.VorbisComment)?.let { c -> "${c.key}=${c.value}" } }
    }

    /** A file of the phone's own (Music on Phone, a download): its actual quality, no path (item 180). */
    fun local(p: Player, id: String): SignalNow.Held? {
        val mime = (p as? androidx.media3.exoplayer.ExoPlayer)?.audioFormat?.sampleMimeType
        val text = LocalQuality.text(mime, pcm, rate) ?: return null
        val kind = if (text.startsWith("FLAC") || text.startsWith("ALAC") || text.startsWith("WAV")) "lossless" else "lossy"
        return SignalNow.Held(id, com.musicd.mallard.client.Format(kind, text), null)
    }

    /**
     * A few seconds into what [p] plays (its decoders settled on this track): the plugin told what the phone did, if the
     * track is the plugin's own file; [then] once its answer is held. Called on the main thread, at each change.
     */
    fun soon(p: Player, playerId: () -> String?, trackId: (MediaItem) -> String?, client: () -> ServerClient?, then: () -> Unit) {
        pending?.let { main.removeCallbacks(it) }
        val r = Runnable { pending = null; check(p, playerId, trackId, client, then) }
        pending = r
        main.postDelayed(r, SETTLE_MS)
    }

    private fun check(p: Player, playerId: () -> String?, trackId: (MediaItem) -> String?, client: () -> ServerClient?, then: () -> Unit) {
        if (!p.isPlaying) return
        val item = p.currentMediaItem ?: return
        val uri = item.localConfiguration?.uri?.toString() ?: return
        val form = SignalNow.formOf(uri) ?: return
        val tid = trackId(item) ?: return
        val key = "${item.mediaId}|$uri"
        if (key == asked) return
        if (p.duration > 0 && p.duration - p.currentPosition < 1_500) return   // its last moment: the decoders are on the next
        val player = playerId() ?: return
        val c = client() ?: return
        val seen = seen(p)
        asked = key
        io.execute {
            runCatching { SignalNow.take(tid, c.phonePath(player, tid, form, seen)) }
                .onSuccess { h -> AppLog.line("SIGNAL", "track $tid as $form: ${h.signal?.lines?.firstOrNull() ?: "no path from the plugin"}"); main.post(then) }
                .onFailure { asked = null; AppLog.line("SIGNAL", "the plugin wasn't told how track $tid plays: ${it.message}") }
        }
    }

    private const val SETTLE_MS = 2_500L
}
