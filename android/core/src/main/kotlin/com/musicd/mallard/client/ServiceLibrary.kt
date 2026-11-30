package com.musicd.mallard.client

import org.json.JSONObject
import java.net.URLEncoder

/**
 * A streaming album in its service's own library (the account's favourites), as the server has LMS's plugin read and
 * change it (/api/streaming/library, lib/streaminglib.js; bug-list items 29-30; the web's streaming-lib.js): [service]
 * "qobuz" or "tidal", its [name] as said, [inLibrary] (null: not known), and whether this phone can change it.
 */
data class ServiceLibrary(val service: String?, val name: String?, val inLibrary: Boolean?, val canChange: Boolean) {
    /** Usable: a service, its state known, and changeable. */
    val known: Boolean get() = service != null && name != null && inLibrary != null && canChange

    /** ⋯'s words: "Add to Qobuz library" / "Remove from TIDAL library"; null while not [known]. */
    val menuWords: String? get() = if (!known) null else (if (inLibrary == true) "Remove from " else "Add to ") + name + " library"

    /** What a change said. */
    fun said(): String = if (inLibrary == true) "Added to your $name library" else "Removed from your $name library"

    companion object {
        private fun JSONObject.text(k: String): String? = if (!has(k) || isNull(k)) null else optString(k).ifEmpty { null }
        fun parse(j: JSONObject) = ServiceLibrary(j.text("service"), j.text("name"), if (!j.has("in_library") || j.isNull("in_library")) null else j.optBoolean("in_library"),
            j.optBoolean("can_change", false))
    }
}

/** What names an album to the server: a library album by [offset], a plugin's by its url, a Qobuz catalogue album by its token. */
object ServiceLibraryRef {
    fun library(offset: Long): Map<String, String> = mapOf("offset" to offset.toString())
    /** A plugin album's row: by its durable url (TIDAL's tidal://album:<id>), else by the service the server names it
     *  (Qobuz's rows have no url) with its names; none without either. */
    fun app(row: AppRow): Map<String, String>? =
        row.url?.takeIf { it.isNotEmpty() }?.let { mapOf("url" to it, "title" to row.title, "artist" to (row.aboutArtist ?: "")) }
            ?: row.service?.takeIf { it.isNotEmpty() }?.let { mapOf("service" to it, "title" to row.title, "artist" to (row.aboutArtist ?: "")) }
    fun qobuz(token: String, title: String, artist: String): Map<String, String> = mapOf("token" to token, "title" to title, "artist" to artist)
    fun query(ref: Map<String, String>): String = ref.entries.joinToString("&") { (k, v) -> k + "=" + URLEncoder.encode(v, "UTF-8") }
}

/** The album [ref] names, in its service's library or not. */
fun ServerClient.serviceLibrary(ref: Map<String, String>): ServiceLibrary =
    ServiceLibrary.parse(getJson("/api/streaming/library?" + ServiceLibraryRef.query(ref), 30_000))

/** The album [ref] names added to ([add]) or removed from its service's library, through LMS; its state after. */
fun ServerClient.setServiceLibrary(ref: Map<String, String>, add: Boolean): ServiceLibrary =
    ServiceLibrary.parse(post("/api/streaming/library", JSONObject(ref).put("add", add), 30_000))
