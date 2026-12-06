package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.Dock

/**
 * The touch layout's row along the foot of the screen, natively
 * (Mandarin's `.touch-nav`): Menu (the side menu over whichever screen is showing), Home, Library, Artists (item 161), Shelf while it is
 * switched on (as Mandarin's row, owner request), and Search, each an equal share of the row, the one the page is on
 * ([lit]: "home", "library", "artists", "search") in brass. Each tap is the row's own button's ([onTap], by name), so there is one
 * way to do each thing.
 */
@Composable
internal fun TouchNav(lit: String, onTap: (String) -> Unit, modifier: Modifier = Modifier) {
    val shelf = NavShelf.on.value
    // Docked beside the mini player (item 258, BottomDock): the dock's height, under the same hairline.
    val h = if (LocalDocked.current) (Dock.HEIGHT_DP - 1).dp else 58.dp
    Column(modifier.fillMaxWidth().background(MaterialTheme.colorScheme.background)) {
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        Row(Modifier.fillMaxWidth().height(h).padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            NavButton(R.drawable.tn_menu, Contract.label("nav.menu"), false, Modifier.weight(1f).parity("nav.menu", Contract.label("nav.menu")).clickable { onTap("menu") })
            NavButton(R.drawable.tn_home, Contract.label("nav.home"), lit == "home", Modifier.weight(1f).parity("nav.home", Contract.label("nav.home")).clickable { onTap("home") })
            NavButton(R.drawable.tn_library, Contract.label("nav.library"), lit == "library", Modifier.weight(1f).parity("nav.library", Contract.label("nav.library")).clickable { onTap("library") })
            NavButton(R.drawable.tn_artists, Contract.label("nav.artists"), lit == "artists", Modifier.weight(1f).parity("nav.artists", Contract.label("nav.artists")).clickable { onTap("artists") })
            if (shelf) NavButton(R.drawable.tn_shelf, Contract.label("nav.shelf"), false, Modifier.weight(1f).parity("nav.shelf", Contract.label("nav.shelf")).clickable { onTap("shelf") })
            NavButton(R.drawable.tn_search, Contract.label("nav.search"), lit == "search", Modifier.weight(1f).parity("nav.search", Contract.label("nav.search")).clickable { onTap("search") })
        }
    }
}

/** One of the row's buttons: its icon over its word, dim, or brass where the page is. */
@Composable
private fun NavButton(icon: Int, text: String, lit: Boolean, modifier: Modifier) {
    val color = if (lit) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.onSurfaceVariant
    Column(modifier.fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Icon(painterResource(icon), contentDescription = null, tint = color, modifier = Modifier.size(26.dp))
        Spacer(Modifier.height(3.dp))
        Text(text, color = color, fontSize = 11.sp, lineHeight = 15.sp, fontWeight = FontWeight.W600, letterSpacing = 0.02.em, maxLines = 1)
    }
}

/**
 * Whether the row offers Shelf (owner, 2026-11-30, bug-list item 37: "when enabled it must always be displayed as an
 * icon in the bottom bar next to library"): the server's switch as last heard, KEPT ON THE PHONE (Store.navShelf), so the
 * row is right from the first frame; asked again whenever the app comes on screen (NativeShell's Shell) and set by
 * Settings → Shelf. It used to start from keptSetting, which nothing ever filled, so the row waited for the side menu.
 */
internal object NavShelf {
    val on = mutableStateOf(false)
    private var keep: ((Boolean) -> Unit)? = null
    /** The kept answer at once, and where to keep the next. */
    fun attach(context: android.content.Context) {
        val app = context.applicationContext
        on.value = Store.navShelf(app)
        keep = { Store.setNavShelf(app, it) }
    }
    fun set(value: Boolean) { on.value = value; keep?.invoke(value) }
}
