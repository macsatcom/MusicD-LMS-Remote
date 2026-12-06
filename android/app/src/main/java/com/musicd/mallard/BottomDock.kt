package com.musicd.mallard

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import com.musicd.mallard.client.Dock
import com.musicd.mallard.client.Palette

/*
 * The foot of every screen with the mini player (owner, 6 Dec, item 258): on a tablet held landscape the row ([nav], or
 * the selection's bar in its place) on the left half and the mini player ([mini]) on the right, side by side at the
 * bottom of the screen, both Dock.HEIGHT_DP tall with a hairline between them — the web page's dock.css; otherwise the
 * mini player over the row, as ever. Whether it docks is core Dock's one rule (DockTest, the same screens as the page).
 * Inside, [LocalDocked] tells the row and the mini player to take the dock's height and the mini player its ⏮ ⏯ ⏭.
 */

/** True inside a docked foot: the row and the mini player draw at the dock's height. */
internal val LocalDocked = staticCompositionLocalOf { false }

/** The foot: [mini] over [nav], or docked side by side where core [Dock] says. */
@Composable
internal fun BottomDock(modifier: Modifier = Modifier, mini: @Composable () -> Unit, nav: @Composable () -> Unit) {
    val config = LocalConfiguration.current
    if (!Dock.docked(config.screenWidthDp, config.screenHeightDp, config.smallestScreenWidthDp, LocalSplitLeft.current)) {
        Column(modifier) { mini(); nav() }
        return
    }
    CompositionLocalProvider(LocalDocked provides true) {
        Row(modifier.fillMaxWidth().height(Dock.HEIGHT_DP.dp), verticalAlignment = Alignment.Bottom) {
            Box(Modifier.weight(Dock.NAV_SHARE).fillMaxHeight(), contentAlignment = Alignment.BottomCenter) { nav() }
            Box(Modifier.width(1.dp).fillMaxHeight().background(paletteColor(Palette.BORDER)))   // the row's border-right
            Box(Modifier.weight(1f - Dock.NAV_SHARE).fillMaxHeight(), contentAlignment = Alignment.BottomCenter) { mini() }
        }
    }
}
