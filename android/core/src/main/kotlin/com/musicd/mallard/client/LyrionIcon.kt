package com.musicd.mallard.client

/**
 * A plugin's icon by the app's own route (owner, 1 Dec: blank icons away from home). A menu row's picture is often a
 * file of Lyrion's web server (/plugins/<name>/html/images/…, /html/images/…), which the tailnet never lets in — only the
 * app is let in from away. So such a path is asked of the plugin's /api/icon, at home and away alike; anything else
 * (a cover's /api/image, Lyrion's /imageproxy, an address) is left as it is. The web page needs none of this:
 * away, it isn't let in at all, and at home Lyrion's own files load.
 */
object LyrionIcon {
    private val STATIC = Regex("^/(?:plugins/[A-Za-z0-9_]+/html/images|html/images)/[^?#]+$")

    fun path(p: String): String =
        if (STATIC.matches(p)) "/api/icon?p=" + java.net.URLEncoder.encode(p, "UTF-8").replace("+", "%20") else p
}
