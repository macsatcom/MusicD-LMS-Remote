package com.musicd.mallard.client

import org.json.JSONObject

/**
 * Android Auto's lists (owner, bug-list item 36; the app's CarService): Random albums (the server's set of the day) and
 * Smart Picks, "minimal for safety". Each album is an id the car hands back when tapped: "al:<offset>" for a library
 * album, "pk:{…}" for a Smart Pick the library hasn't (played from its service): the pick ITSELF, written into the id
 * (item 189). It used to be "pk:<n>" with the pick kept in Mallard's memory, and the car keeps its list while Android
 * restarts Mallard: a tap then found nothing, played nothing, and the car went to Now playing all the same.
 */
data class CarItem(val id: String, val title: String, val subtitle: String, val imageKey: String?, val image: String?)

object CarShelf {
    const val ROOT = "root"
    const val RANDOM = "random"
    const val PICKS = "picks"
    const val PHONE = "phone"
    /** The car's top: its lists, in this order — Music on device's (item 47) the owner's "Downloads", played with no server. */
    val TOP = listOf(RANDOM to "Random albums", PICKS to "Smart Picks", PHONE to "On this phone")
    /** How many random albums the car lists. */
    const val COUNT = 20

    fun random(row: AlbumRow): List<CarItem> = row.albums.map { CarItem("al:${it.offset}", it.title, it.subtitle, it.imageKey, null) }

    /** Today's picks as the car lists them: the library's album where it has one, else the pick in its id. */
    fun picks(sp: SmartPicks): List<CarItem> = sp.picks.map { p ->
        CarItem(p.offset?.let { "al:$it" } ?: pickId(p), p.libraryTitle ?: p.album, p.librarySubtitle ?: p.artist, p.imageKey, p.image)
    }

    /** A pick the library hasn't, as its id: what /api/smart-picks/play needs to find it again (ServerClient pickBody). */
    fun pickId(p: Pick): String = "pk:" + JSONObject().put("a", p.artist).put("l", p.album)
        .apply { p.service?.let { put("s", it) }; p.url?.let { put("u", it) }; p.imageKey?.let { put("k", it) } }

    /** The pick an id names, or null (an older "pk:<n>", or not a pick). */
    fun pickOf(id: String): Pick? {
        if (!id.startsWith("pk:{")) return null
        val j = runCatching { JSONObject(id.removePrefix("pk:")) }.getOrNull() ?: return null
        val artist = j.optString("a", ""); val album = j.optString("l", "")
        if (artist.isEmpty() || album.isEmpty()) return null
        fun opt(k: String) = j.optString(k, "").ifEmpty { null }
        return Pick(artist, album, null, null, null, null, null, opt("k"), false, null, opt("s"), url = opt("u"))
    }

    /** The phone's own albums ("ph:<key>"), their covers "phone-<key>". */
    fun phone(albums: List<PhoneAlbum>): List<CarItem> = albums.map { CarItem("ph:${it.key}", it.title, it.artist, if (it.hasArt) "phone-${it.key}" else null, null) }

    /** The phone album an id names, or null. */
    fun phoneKeyOf(id: String): String? = if (id.startsWith("ph:")) id.removePrefix("ph:").ifEmpty { null } else null

    /** The library album an id names, or null. */
    fun offsetOf(id: String): Long? = if (id.startsWith("al:")) id.removePrefix("al:").toLongOrNull() else null
}
