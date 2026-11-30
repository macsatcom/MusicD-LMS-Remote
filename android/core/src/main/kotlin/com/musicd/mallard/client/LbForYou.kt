package com.musicd.mallard.client

import org.json.JSONObject
import java.net.URLEncoder

/**
 * Home's ListenBrainz For You row (owner, 2026-11-30; the web's home-lbforyou.js): the releases of the ListenBrainz Fresh
 * Releases plugin's own For You list, through the server's MPP (GET /api/home/lbforyou, lib/lbforyou.js). Each release is
 * an Apps row: one the library has carries [AppRow.albumOffset] (Mallard's album page), any other its token to the
 * plugin's page for it; [page] is the whole list's, for the row's title. No plugin: [installed] false, no rows.
 */
data class LbForYou(val installed: Boolean, val page: String?, val rows: List<AppRow>) {
    companion object {
        fun parse(j: JSONObject): LbForYou {
            val a = j.optJSONArray("rows")
            val rows = if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it)?.let(AppRow::parse) }
            return LbForYou(j.optBoolean("installed", false), j.optString("page").takeIf { it.isNotEmpty() && it != "null" }, rows.filter { !it.line })
        }
    }
}

/** The For You row for the room [zone] (its player's plugins). */
fun ServerClient.lbForYou(zone: String): LbForYou = lbFeed("lbforyou", zone)

/**
 * One of the plugin's two Home rows for the room [zone]: [id] "lbforyou" (For You) or "lbnew" (New Releases: its All
 * Releases for this week, which moves with Friday's releases by the plugin's own week settings; bug-list item 39).
 */
fun ServerClient.lbFeed(id: String, zone: String): LbForYou =
    LbForYou.parse(getJson("/api/home/" + id + "?zone=" + URLEncoder.encode(zone, "UTF-8"), 30_000))
