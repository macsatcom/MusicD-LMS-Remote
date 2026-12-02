package com.musicd.mallard.client

/**
 * The order of an artist's albums (owner, 2 Dec, item 76): newest first (the default), oldest first, or A–Z — the
 * server's `sort` (lib/browse.js artistAlbums), an album with no year after the dated. The web page's artist-sort.js
 * offers the same three in the same words.
 */
object ArtistSort {
    const val DEFAULT = "year"
    val CHOICES = listOf(Choice("year", "Newest first"), Choice("year_asc", "Oldest first"), Choice("title", "A–Z"))
    /** A kept value as one of the three; anything else is the default. */
    fun of(v: String?): String = CHOICES.firstOrNull { it.value == v }?.value ?: DEFAULT
}
