package com.musicd.mallard.client

/**
 * Now playing's title as the web page shows it (item 128, owner: "do what the webpage version does"): a trailing
 * "(…)" — "(2007 Remaster)", "(Live)" — goes on a line of its own under the title, smaller and dimmer. The web's rule is
 * public/app.js setNpTrack's regex; lib/nowtitle.test.js and NowTitleTest run one table. Change one, change both.
 */
object NowTitle {
    private val TRAILING = Regex("""^(.*\S)\s*(\([^()]*\))$""", RegexOption.DOT_MATCHES_ALL)

    /** The title and its trailing bracket, or the whole title and null. */
    fun split(title: String): Pair<String, String?> =
        TRAILING.find(title)?.let { it.groupValues[1] to it.groupValues[2] } ?: (title to null)
}
