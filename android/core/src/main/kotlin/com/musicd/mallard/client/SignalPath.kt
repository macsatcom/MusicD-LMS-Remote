package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/** One step of a track's way to the ear (item 180, Mandarin's): what was done, and whether it left the sound as it was. */
data class SignalStep(val kind: String, val title: String, val detail: String, val quality: String)

/**
 * Every step of a track's way from its file to the phone's output, as Mallard in Lyrion says it once the phone has said
 * what it did (POST /api/phone/path, the plugin's SignalPath.pm): Now playing's lines (what plays, how) and the Signal
 * path sheet's steps. Quality: lossless (untouched), enhanced (changed on purpose), lossy, pending (not confirmed).
 */
data class Signal(val lines: List<String>, val steps: List<SignalStep>) {
    fun json(): JSONObject = JSONObject().put("lines", JSONArray(lines)).put("steps", JSONArray().apply {
        steps.forEach { put(JSONObject().put("kind", it.kind).put("title", it.title).put("detail", it.detail).put("quality", it.quality)) }
    })

    companion object {
        /** The plugin's signal, or null from an older one or with nothing to say. */
        fun of(o: JSONObject?): Signal? {
            if (o == null) return null
            val lines = o.optJSONArray("lines")?.let { a -> (0 until a.length()).map { a.optString(it, "") }.filter { it.isNotEmpty() } }.orEmpty()
            val steps = o.optJSONArray("steps")?.let { a ->
                (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map { s ->
                    SignalStep(s.optString("kind", ""), s.optString("title", ""), s.optString("detail", ""), s.optString("quality", ""))
                }
            }.orEmpty()
            return if (lines.isEmpty() && steps.isEmpty()) null else Signal(lines, steps)
        }
    }
}

/**
 * What the phone itself did with the track it plays, measured where it happens (item 180): the decoder Android chose
 * ([decoder]), what came out of it ([pcm] "float" or its bits, [rate], [channels]), the Opus header gain that decoder was
 * given ([headerGainDb]), the ReplayGain applied ([gainDb]), and where the sound went — Android's audio, or the USB DAC at
 * [outRate]/[outBits]; and for an Opus file, its own MALLARD comment ([made]: "f64" when the plugin made it in 64-bit float,
 * "" for none, item 184), so the path says how THIS copy was made. Sent to the plugin, which says whether it is what was made.
 */
data class PhoneSeen(val decoder: String?, val pcm: String?, val rate: Int?, val channels: Int?, val headerGainDb: Double?,
                     val gainDb: Double?, val usb: Boolean, val outRate: Int?, val outBits: Int?, val made: String? = null) {
    fun json(): JSONObject = JSONObject().apply {
        decoder?.let { put("decoder", it) }; pcm?.let { put("pcm", it) }; rate?.let { put("rate", it) }; channels?.let { put("ch", it) }
        headerGainDb?.let { put("header_gain_db", it) }; gainDb?.let { put("gain_db", it) }
        put("out", if (usb) "usb" else "android"); outRate?.let { put("out_rate", it) }; outBits?.let { put("out_bits", it) }
        made?.let { put("made", it) }
    }

    companion object {
        /** A decoder's PCM as the plugin names it: "float", or its bits. */
        fun pcmOf(floatOut: Boolean, bits: Int?): String? = if (floatOut) "float" else bits?.takeIf { it > 0 }?.toString()

        /** An Opus file's MALLARD comment from its comments ("KEY=value"): "f64", or "" when it carries none. */
        fun markOf(comments: List<String>): String =
            comments.firstNotNullOfOrNull { Regex("^MALLARD=(\\w{1,16})$", RegexOption.IGNORE_CASE).find(it)?.groupValues?.get(1) } ?: ""

        /** A ReplayGain multiplier as dB (null at 1: none). */
        fun db(multiplier: Double): Double? = if (multiplier <= 0 || Math.abs(multiplier - 1.0) < 1e-9) null else 20 * Math.log10(multiplier)
    }
}

/** Tell the plugin what the phone did with [trackId] in [form]; its answer is the whole path (SignalNow.take). */
fun ServerClient.phonePath(playerId: String, trackId: String, form: String, seen: PhoneSeen): JSONObject =
    post("/api/phone/path", JSONObject().put("player_id", playerId).put("id", trackId).put("form", form).put("phone", seen.json()), 15_000)

/**
 * The quality of a file the phone plays from its own storage (Music on Phone, Downloads; item 180: "just actual
 * quality"): its kind from the decoder's input ([mime]) and what came out of the decoder. A lossy kind never says a
 * depth (an MP3 decodes to 16-bit, which says nothing of it), as the server's albumQualityLabel.
 */
object LocalQuality {
    private val NAMES = mapOf("audio/flac" to "FLAC", "audio/x-flac" to "FLAC", "audio/alac" to "ALAC", "audio/raw" to "WAV",
        "audio/wav" to "WAV", "audio/x-wav" to "WAV", "audio/opus" to "Opus", "audio/mpeg" to "MP3", "audio/mp4a-latm" to "AAC",
        "audio/vorbis" to "Vorbis")
    private val LOSSLESS = setOf("FLAC", "ALAC", "WAV")

    /** "FLAC 24/96", "Opus · 24/48", "MP3", or null when nothing is known. */
    fun text(mime: String?, pcm: String?, rate: Int?): String? {
        val name = mime?.let { NAMES[it.lowercase()] } ?: return null
        val k = rate?.takeIf { it > 0 }?.let { r -> (r / 1000.0).let { if (it == Math.floor(it)) it.toInt().toString() else "%.1f".format(java.util.Locale.ROOT, it) } }
        val bits = when (pcm) { "float" -> 24; null -> null; else -> pcm.toIntOrNull() }
        return when {
            name in LOSSLESS && bits != null && k != null -> "$name $bits/$k"
            name == "Opus" && bits != null && k != null -> "Opus · $bits/$k"
            else -> name
        }
    }
}

/**
 * The path the plugin confirmed for what this phone plays now (item 180), by track id: Now playing shows it for that
 * track only. Set when the plugin answers; any other track shows nothing from it.
 */
object SignalNow {
    data class Held(val trackId: String, val format: Format?, val signal: Signal?)
    @Volatile var held: Held? = null

    /** The plugin's answer to /api/phone/path for [trackId]. */
    fun take(trackId: String, answer: JSONObject): Held =
        Held(trackId, answer.optJSONObject("format")?.let { Format(it.optString("kind", ""), it.optString("text", "")) }, Signal.of(answer.optJSONObject("signal")))
            .also { held = it }

    /** What is held for [trackId], or null. */
    fun of(trackId: String?): Held? = held?.takeIf { trackId != null && it.trackId == trackId }

    /** A track's form from the address the phone plays it by: "orig", "opus", "opus128", "opus96"; null for any other. */
    fun formOf(path: String): String? = PhoneStream.cacheKey(path)?.substringAfter(':')
}
