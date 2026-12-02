package com.musicd.mallard.client

/**
 * Lyrion's settings pages made to fit Mallard's viewer (item 70, Step 7): the same fixes the web app adds to its frames
 * (public/lms-embed-fix.js — the viewport Lyrion's pages lack, lms-embed-fix.css, and the app's look except on
 * Material's pages), run in each page as it finishes loading. A page the server's proxy already fixed carries
 * #musicd-embed-fix and is left alone. LmsEmbedTest holds the rules to the web app's file.
 *
 * LYRION'S OWN THREE SHEETS NEVER REACH THEM (owner, 2 Dec: the plugins' pages "looked much better" with Docker): the
 * server's proxy passed no /slimserver.css, /skin.css or /mobile.css (they answered 404), and our look was made without
 * them. Straight from Lyrion they load — Material's skin.css brings mods.css: a block wider than the phone, dark bands
 * behind every setting, an inner scroll box under Save. The viewer answers them empty ([blocked], before the first
 * layout) and the script takes their links out. A plugin's page also loses Lyrion's "Server Settings" banner and its
 * chooser (the app's own head names the plugin); Lyrion's settings keep it, it is how one moves between them there.
 */
object LmsEmbed {
    /** Only Lyrion's own pages. */
    const val PATHS = """^\/(?:material|settings|plugins|Default|DarkLogic)\/"""

    /** Lyrion's sheets the server's proxy never passed on. */
    const val SHEETS = """^\/(?:slimserver|skin|mobile)\.css"""
    private val SHEET = Regex(SHEETS)

    /** Whether the viewer answers [path] (a request on Lyrion's own address) with an empty sheet. */
    fun blocked(path: String?): Boolean = path != null && SHEET.containsMatchIn(path)

    /** The script the viewer runs on each page it finishes. */
    val FIX_JS: String = """(function(){var d=document;if(!d.head||d.getElementById("musicd-embed-fix"))return;""" +
        """var p=location.pathname||"";if(!/$PATHS/.test(p))return;""" +
        """var o=d.querySelectorAll("link[href]");for(var i=0;i<o.length;i++){var h=(o[i].getAttribute("href")||"").replace(/^https?:\/\/[^\/]+/,"");if(/$SHEETS/.test(h))o[i].parentNode.removeChild(o[i]);}""" +
        """if(/^\/plugins\//.test(p))d.documentElement.classList.add("mallard-plugin-page");""" +
        """function add(t,a){var e=d.createElement(t);for(var k in a)e.setAttribute(k,a[k]);d.head.appendChild(e);}""" +
        """if(!d.querySelector('meta[name="viewport"]'))add("meta",{name:"viewport",content:"width=device-width, initial-scale=1"});""" +
        """add("link",{rel:"stylesheet",href:"/lms-embed-fix.css",id:"musicd-embed-fix"});""" +
        """if(!/^\/material\//.test(p))add("link",{rel:"stylesheet",href:"/lms-embed.css"});})();"""
}
