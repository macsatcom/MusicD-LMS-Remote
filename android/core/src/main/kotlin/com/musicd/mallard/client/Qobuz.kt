package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/*
 * Qobuz through the server's LMS plugin (the web app's Browse Qobuz, public/app.js initQobuzBrowse and
 * fetchQobuzAlbumDetail; routes in index.js): its menus walked level by level, its albums as tiles, an album's tracks,
 * Play Now / Add to queue, and "＋ Add to Qobuz" / "✓ In Qobuz" (the account's favourites, never the app's heart). Every
 * album and track is an opaque token the server holds for 30 minutes; nothing here is a lasting handle.
 */

/** A streaming service the server's LMS has: [usable] when its plugin is there and signed in. */
data class Service(val tag: String, val name: String, val usable: Boolean, val notice: String?)

/** One row of a Qobuz menu: a [node] to open further (by [itemId]), or an album (by [token]). */
data class QobuzItem(val node: Boolean, val itemId: String, val token: String, val title: String, val subtitle: String, val imageKey: String?,
                     val canQueue: Boolean, val canFavorite: Boolean, val albumOffset: Long? = null, val year: Int? = null) {
    /** The artist alone: the plugin's second line ends in "(Year)". */
    val artist: String get() = subtitle.replace(YEAR_AT_END, "").trim()

    /**
     * The album as the album page's row (AppAlbumPage, as a plugin's album; bug-list item 26): its title, artist, year and
     * cover, Play Now and Queue as this album's token with the kind to send ([QobuzTokens]).
     */
    fun asAlbumRow() = AppRow("playable", title, artist.ifEmpty { null }, imageKey, null, go = token, play = QobuzTokens.of("play_now", token),
        add = if (canQueue) QobuzTokens.of("queue", token) else null, albumPage = true, year = year ?: YEAR_AT_END.find(subtitle)?.groupValues?.get(1)?.toIntOrNull())

    companion object {
        private val YEAR_AT_END = Regex("""\s*\((\d{4})\)\s*$""")
        private fun JSONObject.text(k: String): String? = if (!has(k) || isNull(k)) null else optString(k).ifEmpty { null }
        fun parse(j: JSONObject) = QobuzItem(j.optString("kind") == "node", j.optString("item_id"), j.optString("token"), j.optString("title"),
            j.optString("subtitle"), j.text("image_key"), j.optBoolean("can_queue", true), j.optBoolean("can_favorite", false),
            if (j.has("album_offset") && !j.isNull("album_offset")) j.optLong("album_offset") else null, if (j.has("year") && !j.isNull("year")) j.optInt("year") else null)
    }
}

/** A Qobuz token with the kind /api/qobuz/play is to be sent ("play_now" or "queue"): one album token serves both, so the album page's rows carry the kind. */
object QobuzTokens {
    fun of(kind: String, token: String) = "$kind:$token"
    /** (kind, token); a token with no kind plays now. */
    fun split(s: String): Pair<String, String> = s.indexOf(':').let { i -> if (i > 0 && s.substring(0, i) in setOf("play_now", "queue")) s.substring(0, i) to s.substring(i + 1) else "play_now" to s }
}

/** A level of the menus: its [title], [items] from [start] of [total], and the plugin's own words when it has nothing. */
data class QobuzLevel(val title: String, val total: Int, val start: Int, val items: List<QobuzItem>, val notice: String?) {
    companion object {
        fun parse(j: JSONObject): QobuzLevel {
            val a = j.optJSONArray("items") ?: JSONArray()
            return QobuzLevel(j.optString("title"), j.optInt("total", 0), j.optInt("start", 0),
                (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map(QobuzItem::parse), if (j.isNull("notice")) null else j.optString("notice").ifEmpty { null })
        }
    }
}

data class QobuzTrack(val title: String, val artist: String, val duration: Double?, val token: String, val canQueue: Boolean)

/** An album's page: its tracks, whether it is in the account's favourites, the plugin's words instead of tracks. */
data class QobuzAlbum(val favorite: Boolean, val canFavorite: Boolean, val tracks: List<QobuzTrack>, val notice: String?) {
    /** The tracks as the album page's rows: a tap plays one, ⋯ queues it. */
    fun asMenu(title: String) = AppMenu(title, tracks.size, 0, "list", notice, tracks.map { t ->
        AppRow("playable", t.title, t.artist.ifEmpty { null }, null, null, play = QobuzTokens.of("play_now", t.token), add = if (t.canQueue) QobuzTokens.of("queue", t.token) else null)
    })

    companion object {
        fun parse(j: JSONObject): QobuzAlbum {
            val a = j.optJSONArray("tracks") ?: JSONArray()
            return QobuzAlbum(j.optBoolean("favorite"), j.optBoolean("can_favorite", true),
                (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map { QobuzTrack(it.optString("title"), it.optString("artist"),
                    if (it.has("duration") && !it.isNull("duration")) it.optDouble("duration") else null, it.optString("token"), it.optBoolean("can_queue", true)) },
                if (j.isNull("notice")) null else j.optString("notice").ifEmpty { null })
        }
    }
}

object QobuzWords {
    fun favourite(on: Boolean) = if (on) "✓ In Qobuz" else "＋ Add to Qobuz"
    fun favourited(on: Boolean) = if (on) "Added to Qobuz favourites" else "Removed from Qobuz favourites"
    fun played(kind: String, zone: String) = (if (kind == "queue") "Queued → " else "Playing → ") + zone
    const val EXPIRED = "That's from a while ago — open it again"
}

/** The server's streaming services, or null while it doesn't know yet (it or Lyrion just started: bug-list item 57). */
fun ServerClient.services(): List<Service>? = servicesOf(getJson("/api/services", 30_000))

/** /api/services' answer: null when it says it knows nothing yet (`known: false`, or Lyrion not connected) — not "none". */
fun servicesOf(j: JSONObject): List<Service>? {
    if (j.optBoolean("known", true).not() || j.optBoolean("connected", true).not()) return null
    val a = j.optJSONArray("services") ?: JSONArray()
    return (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map { Service(it.optString("tag"), it.optString("name"), it.optBoolean("usable"), it.optString("notice").ifEmpty { null }) }
}

/** A level of Qobuz's menus: the root (empty [itemId]) or a node's, from [start]. */
fun ServerClient.qobuzBrowse(itemId: String, start: Int = 0): QobuzLevel =
    QobuzLevel.parse(getJson("/api/qobuz/browse?item_id=" + URLEncoder.encode(itemId, "UTF-8") + "&start=$start", 60_000))

fun ServerClient.qobuzAlbum(token: String): QobuzAlbum = QobuzAlbum.parse(getJson("/api/qobuz/album?token=" + URLEncoder.encode(token, "UTF-8"), 60_000))

/** An album's or a track's [token] played in [zoneId]: [kind] play_now or queue. */
fun ServerClient.qobuzPlay(token: String, zoneId: String, kind: String) {
    post("/api/qobuz/play", JSONObject().put("token", token).put("zone_or_output_id", zoneId).put("kind", kind), 60_000)
}

/** The album in the account's favourites, or out of them: whether it now is. */
fun ServerClient.qobuzFavorite(token: String, on: Boolean): Boolean =
    post("/api/qobuz/favorite", JSONObject().put("token", token).put("favorite", on), 60_000).optBoolean("favorite", on)

/**
 * Back on the Qobuz screen (bug-list item 150): an album page steps back to the level under it, a level to the one above,
 * and the top leaves the screen. An album handed in by another screen ([alone]: a Smart Pick, Now playing, a search;
 * QobuzOpen) is that screen's page, so Back from it leaves, back to that screen, never Browse Qobuz under it — as a
 * pick's plugin album page does (AppsScreen's `alone`).
 */
object QobuzBack {
    enum class Step { CLOSE_ALBUM, UP_A_LEVEL, LEAVE }
    fun step(albumShown: Boolean, alone: Boolean, depth: Int): Step = when {
        albumShown && alone && depth <= 1 -> Step.LEAVE
        albumShown -> Step.CLOSE_ALBUM
        depth > 1 -> Step.UP_A_LEVEL
        else -> Step.LEAVE
    }
}
