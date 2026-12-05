package com.musicd.mallard.client

/*
 * Bookmarks' and Tags' SCREENS (owner, 3 Dec, bug-list item 153: "like album grid screens", the rows kept, a small cover
 * at the far left of each from the first four albums of the bookmark or tag). A row's cover is a 2 × 2 of the first four
 * albums its view shows, asked of the Library wall itself — so what it shows is what a tap opens. The page's
 * public/marks-screen.js asks the same path (MarksTest and lib/marksscreen.test.js hold one table).
 */
object Marks {
    const val COUNT = 4

    /** What a row's cover asks: four albums from the top of its [view] (its own query, never the name filter). */
    fun path(view: LibraryView): String = "/api/library/albums?offset=0&count=$COUNT&" + view.copy(prefix = "").query()

    /** The covers of a page: the first four albums that have one. */
    fun coversOf(page: AlbumPage): List<String> = page.albums.mapNotNull { it.imageKey?.takeIf(String::isNotEmpty) }.take(COUNT)

    /** A cover of a bookmark's tile on Home and where its album is from (its service's mark, item 202). */
    data class Cover(val key: String, val source: String?)

    /** The same four as [coversOf], each with its album's service. */
    fun tilesOf(page: AlbumPage): List<Cover> = page.albums.filter { !it.imageKey.isNullOrEmpty() }.take(COUNT).map { Cover(it.imageKey!!, it.source) }
}

fun ServerClient.markCovers(view: LibraryView): List<String> = Marks.coversOf(AlbumPage.parse(getJson(Marks.path(view), 30_000)))

/** Home's bookmark tile's covers, each with its service (item 202). */
fun ServerClient.markTiles(view: LibraryView): List<Marks.Cover> = Marks.tilesOf(AlbumPage.parse(getJson(Marks.path(view), 30_000)))
