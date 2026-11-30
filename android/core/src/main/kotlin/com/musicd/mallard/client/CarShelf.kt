package com.musicd.mallard.client

/**
 * Android Auto's lists (owner, bug-list item 36; the app's CarService): Random albums (the server's set of the day) and
 * Smart Picks, "minimal for safety". Each album is an id the car hands back when tapped: "al:<offset>" for a library
 * album, "pk:<n>" for a Smart Pick the library hasn't (played from its service), kept with the pick it names.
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

    /** Today's picks as the car lists them, and the picks the library hasn't by their ids. */
    fun picks(sp: SmartPicks): Pair<List<CarItem>, Map<String, Pick>> {
        val streamed = mutableMapOf<String, Pick>()
        val items = sp.picks.mapIndexed { i, p ->
            val id = p.offset?.let { "al:$it" } ?: "pk:$i".also { streamed[it] = p }
            CarItem(id, p.libraryTitle ?: p.album, p.librarySubtitle ?: p.artist, p.imageKey, p.image)
        }
        return items to streamed
    }

    /** The phone's own albums ("ph:<key>"), their covers "phone-<key>". */
    fun phone(albums: List<PhoneAlbum>): List<CarItem> = albums.map { CarItem("ph:${it.key}", it.title, it.artist, if (it.hasArt) "phone-${it.key}" else null, null) }

    /** The phone album an id names, or null. */
    fun phoneKeyOf(id: String): String? = if (id.startsWith("ph:")) id.removePrefix("ph:").ifEmpty { null } else null

    /** The library album an id names, or null. */
    fun offsetOf(id: String): Long? = if (id.startsWith("al:")) id.removePrefix("al:").toLongOrNull() else null
}
