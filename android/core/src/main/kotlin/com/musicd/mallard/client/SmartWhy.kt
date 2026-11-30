package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

/*
 * Why these picks (Rouen's; the server's lib/smartseeds.js whyOf, GET /api/smart-picks/why; the web's
 * public/smart-picks-why.js): the last build's starting artists by genre, each with its score and what it came from,
 * the artists next in line, the Tune it was built with and the numbers the scores are made with. The words are made
 * here, as the page makes them, so the two apps say the same; SmartWhyTest holds them.
 */

/** One starting artist: [via] "listening", "owned" (not enough listening yet) or "more" (Tune's More from). */
data class WhySeed(val name: String, val genre: String?, val decade: String?, val via: String, val score: Double,
                   val albumPlays: Int, val recentPlays: Int, val tracks: Int, val hub: Boolean, val albums: List<String>, val used: Boolean) {
    /** What it scored on, in words (the page's seedWords). */
    fun words(): String {
        val parts = mutableListOf<String>()
        when (via) {
            "owned" -> parts += "among the artists you own most of (not enough listening yet)"
            "more" -> parts += "you asked for more from this artist (Tune)"
            else -> {
                if (albumPlays > 0) parts += count(albumPlays, "album played through", "albums played through") + " ($recentPlays in the last 90 days)"
                if (tracks > 0) parts += count(tracks, "day", "days") + " of its tracks played on their own"
                if (hub) parts += "reduced: widely played"
            }
        }
        if (!used) parts += "not found on MusicBrainz, so not used"
        return parts.joinToString("; ")
    }

    /** Its decade and score, beside its name ("1990s · score 1.41"). */
    fun facts(): String = listOfNotNull(decade?.takeIf { it != "unknown" }, if (via == "owned") null else "score " + num(score)).joinToString(" · ")

    /** The heading it is listed under. */
    fun group(): String = when (via) { "owned" -> "Not enough listening yet"; "more" -> "More from (Tune)"; else -> genre ?: "Other" }
}

/** A build's Why these picks: when it was made ([at], ms), its [seeds], the next in [left] (name and score), the Tune. */
data class SmartWhy(val at: Long, val tuned: List<String>, val seeds: List<WhySeed>, val left: List<Pair<String, Double>>,
                    val halfLifeDays: Double?, val track: Double, val hub: Double, val minShare: Double) {
    /** The seeds by their heading, in the order the build listed them. */
    fun groups(): List<Pair<String, List<WhySeed>>> = seeds.groupBy { it.group() }.toList()

    /** "Next in line": each name with its score. */
    fun nextInLine(): String = left.joinToString(", ") { it.first + " (" + num(it.second) + ")" }

    /** The numbers the scores are made with, as the page says them. */
    fun numbersNote(): String = (if (halfLifeDays == null) "Every album played through counts 1, however long ago (Listening window: All time); "
        else "An album played through counts 0.5, and up to 1 when recent (half-life ${num(halfLifeDays)} days); ") +
        "an album's plays are square-rooted, so one record played often doesn't drown out the rest. A track played on its own counts ${num(track)}" +
        " of an album play, once a day, weighed by age the same way. A widely played artist counts ${(hub * 100).roundToInt()}% of its score. " +
        "A genre with ${(minShare * 100).roundToInt()}% of your listening has a seed at least."

    companion object {
        /** The server's answer ({why}); null before the first build that keeps one. */
        fun parse(j: JSONObject): SmartWhy? {
            val w = j.optJSONObject("why") ?: return null
            val k = w.optJSONObject("numbers") ?: JSONObject()
            return SmartWhy(w.optLong("at"), w.optJSONArray("tuned").strings(),
                w.optJSONArray("seeds").objects().map { s ->
                    WhySeed(s.optString("name"), s.textOrNull("genre"), s.textOrNull("decade"), s.optString("via", "listening"), s.optDouble("score", 0.0),
                        s.optInt("albumPlays"), s.optInt("recentPlays"), s.optInt("tracks"), s.optBoolean("hub"),
                        s.optJSONArray("albums").objects().mapNotNull { it.textOrNull("title") }, s.optBoolean("used", true))
                },
                w.optJSONArray("left").objects().map { it.optString("name") to it.optDouble("score", 0.0) },
                if (k.isNull("halfLifeDays") || !k.has("halfLifeDays")) null else k.optDouble("halfLifeDays"),
                k.optDouble("track", 0.1), k.optDouble("hub", 0.25), k.optDouble("minShare", 0.05))
        }
    }
}

private fun count(v: Int, one: String, many: String) = "$v " + if (v == 1) one else many
/** A number as JavaScript prints it: 90 not 90.0, 1.41 as it is. */
private fun num(d: Double): String = if (d == Math.floor(d) && !d.isInfinite()) d.toLong().toString() else d.toString()
private fun JSONObject.textOrNull(k: String): String? = if (!has(k) || isNull(k)) null else optString(k).ifEmpty { null }
private fun JSONArray?.strings(): List<String> = if (this == null) emptyList() else (0 until length()).mapNotNull { optString(it).ifEmpty { null } }
private fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
