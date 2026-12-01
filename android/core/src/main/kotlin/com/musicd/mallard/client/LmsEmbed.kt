package com.musicd.mallard.client

/**
 * Lyrion's settings pages made to fit Mallard's viewer (item 70, Step 7): the same fixes the web app adds to its frames
 * (public/lms-embed-fix.js — the viewport Lyrion's pages lack, lms-embed-fix.css, and the app's look except on
 * Material's pages), run in each page as it finishes loading. A page the server's proxy already fixed carries
 * #musicd-embed-fix and is left alone. LmsEmbedTest holds the rules to the web app's file.
 */
object LmsEmbed {
    /** Only Lyrion's own pages. */
    const val PATHS = """^\/(?:material|settings|plugins|Default|DarkLogic)\/"""

    /** The script the viewer runs on each page it finishes. */
    val FIX_JS: String = """(function(){var d=document;if(!d.head||d.getElementById("musicd-embed-fix"))return;""" +
        """var p=location.pathname||"";if(!/$PATHS/.test(p))return;""" +
        """function add(t,a){var e=d.createElement(t);for(var k in a)e.setAttribute(k,a[k]);d.head.appendChild(e);}""" +
        """if(!d.querySelector('meta[name="viewport"]'))add("meta",{name:"viewport",content:"width=device-width, initial-scale=1"});""" +
        """add("link",{rel:"stylesheet",href:"/lms-embed-fix.css",id:"musicd-embed-fix"});""" +
        """if(!/^\/material\//.test(p))add("link",{rel:"stylesheet",href:"/lms-embed.css"});})();"""
}
