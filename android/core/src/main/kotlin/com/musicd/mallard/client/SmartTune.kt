package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/*
 * Smart Picks' Tune (the server's lib/smarttune.js, Rouen's; the web's public/smart-picks-tune.js): the Listening
 * window and Adventure, five stops each; each genre and decade of the listening Never / Less / As I listen / More; the
 * artists set to More from and Never start from. Read and sent through /api/smart-picks/tune; only what differs from
 * "As I listen" is kept, so [Tune.DEFAULT] is Reset.
 */

/** A Tune as the server keeps it: [window] 0 (Recent) … 4 (All time), [adventure] 0 (Close) … 4 (Far). */
data class Tune(val window: Int = 2, val adventure: Int = 4, val genres: Map<String, String> = emptyMap(), val decades: Map<String, String> = emptyMap(),
                val more: List<String> = emptyList(), val never: List<String> = emptyList()) {
    /** [name]'s level in [group] ("genres" or "decades"): never, less, as or more. */
    fun level(group: String, name: String): String = (if (group == "genres") genres else decades)[name] ?: "as"

    /** [name] in [group] set to [level]; "as" is no entry at all. */
    fun withLevel(group: String, name: String, level: String): Tune {
        val m = (if (group == "genres") genres else decades).toMutableMap()
        if (level == "as") m.remove(name) else m[name] = level
        return if (group == "genres") copy(genres = m) else copy(decades = m)
    }

    /** [name] taken out of More from ([which] "more") or Never start from ("never"). */
    fun without(which: String, name: String): Tune = if (which == "more") copy(more = more - name) else copy(never = never - name)

    /** As the server takes it. */
    fun json(): JSONObject = JSONObject().put("window", window).put("adventure", adventure)
        .put("genres", JSONObject(genres)).put("decades", JSONObject(decades)).put("more", JSONArray(more)).put("never", JSONArray(never))

    companion object {
        val DEFAULT = Tune()
        fun parse(j: JSONObject?): Tune = if (j == null) DEFAULT else Tune(j.optInt("window", 2), j.optInt("adventure", 4),
            j.optJSONObject("genres").strings(), j.optJSONObject("decades").strings(), j.optJSONArray("more").names(), j.optJSONArray("never").names())
    }
}

/** A genre or decade of the listening, with its [share] of it (0 for one set before that is no longer among them). */
data class TuneItem(val name: String, val share: Double)

/** What the Tune sheet shows: the [tune], the listening's [genres] and [decades], the stops' names; [states] a pick's artists' More / Never. */
data class TuneView(val tune: Tune, val states: Map<String, String>, val genres: List<TuneItem>, val decades: List<TuneItem>,
                    val windows: List<String>, val adventures: List<String>, val note: String?) {
    /** [group]'s rows: those of the listening, then any set in [draft] that are no longer among them. */
    fun items(group: String, draft: Tune): List<TuneItem> {
        val listed = if (group == "genres") genres else decades
        val set = (if (group == "genres") draft.genres else draft.decades).keys
        return listed + set.filter { k -> listed.none { it.name == k } }.map { TuneItem(it, 0.0) }
    }

    companion object {
        val LEVELS = listOf("never" to "Never", "less" to "Less", "as" to "As I listen", "more" to "More")
        fun parse(j: JSONObject) = TuneView(Tune.parse(j.optJSONObject("tune")), j.optJSONObject("states").strings(),
            j.optJSONArray("genres").items(), j.optJSONArray("decades").items(),
            j.optJSONArray("windows").names().ifEmpty { listOf("Recent", "6 weeks", "3 months", "A year", "All time") },
            j.optJSONArray("adventures").names().ifEmpty { listOf("Close", "Near", "Middle", "Wide", "Far") },
            if (j.has("note") && !j.isNull("note")) j.optString("note").ifEmpty { null } else null)
    }
}

private fun JSONObject?.strings(): Map<String, String> = if (this == null) emptyMap() else keys().asSequence().associateWith { optString(it) }
private fun JSONArray?.names(): List<String> = if (this == null) emptyList() else (0 until length()).mapNotNull { optString(it).ifEmpty { null } }
private fun JSONArray?.items(): List<TuneItem> = if (this == null) emptyList() else
    (0 until length()).mapNotNull { optJSONObject(it)?.let { o -> TuneItem(o.optString("name"), o.optDouble("share", 0.0)) } }.filter { it.name.isNotEmpty() }
