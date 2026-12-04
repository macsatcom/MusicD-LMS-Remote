package com.musicd.mallard.client

/**
 * What plays in the room, when it is from the album a page shows (owner, 4 Dec, item 196: the disc on the track playing,
 * on every album page): its track's name and whether it plays. Found by NAMES, as the library album page always has
 * (the server says no track id for what plays): the album's name, then the first row of the track's name, each compared
 * without case or outer spaces. The web's now-disc.js `__nowRow` is the same rule (lib/nowdisc.test.js = NowTrackTest).
 */
data class NowTrack(val title: String, val playing: Boolean) {
    /** The place of the row playing among [titles] (the first of that name), or -1. */
    fun rowOf(titles: List<String>): Int = titles.indexOfFirst { same(it, title) }

    companion object {
        /** What [view] plays, if it is from the album named [album]; else null. */
        fun of(view: NowPlayingView?, album: String): NowTrack? =
            view?.takeIf { it.title.isNotBlank() && same(it.album, album) }?.let { NowTrack(it.title, it.playing) }

        /** One name the same as another: no case, no outer spaces. */
        fun same(a: String?, b: String?): Boolean = (a ?: "").trim().equals((b ?: "").trim(), ignoreCase = true)
    }
}
