package com.musicd.mallard

import android.content.Context
import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.ShellRoute
import com.musicd.mallard.client.SplitScreen

/*
 * SPLIT SCREEN MODE (owner, 5 Dec, bug-list item 218; core SplitScreen says where and how wide): on a tablet held sideways
 * (the left side a phone's 430) or a fold opened (half and half), the app's own screens on the left — told the screen is
 * the left side's width (LocalConfiguration), so every screen lays itself out as on a phone: the album page in one
 * column, the walls a phone's — WITHOUT the mini player (MiniPlayer reads [LocalSplitLeft]); a hairline; and on the
 * right Now playing with its Queue tab, kept there (no Back, no row along its foot). The web page does the same
 * (public/split-screen.js). Switched on in Settings → Appearance ([Split]); the screens keep their place as it turns
 * on and off, the fold opens or the tablet turns: the left side stays the same slot of the composition.
 */

/** The switch, on this device only (Store.split); read live by the shell. */
internal object Split {
    val on = mutableStateOf(false)
    fun attach(c: Context) { on.value = Store.split(c) }
    fun set(c: Context, v: Boolean) { on.value = v; Store.setSplit(c, v) }
}

/** True inside the split screen's left side: no mini player there. */
internal val LocalSplitLeft = staticCompositionLocalOf { false }

@Composable
internal fun SplitFrame(nav: NavHostController, client: () -> ServerClient?, left: @Composable () -> Unit) {
    val real = LocalConfiguration.current
    val kind = SplitScreen.kind(real.screenWidthDp, real.screenHeightDp)
    val split = Split.on.value && kind != SplitScreen.Kind.NONE
    val leftDp = SplitScreen.left(kind, real.screenWidthDp)
    val config = remember(real, split, leftDp) {
        if (!split) real else Configuration(real).apply { screenWidthDp = leftDp; smallestScreenWidthDp = minOf(leftDp, real.screenHeightDp) }
    }
    Row(Modifier.fillMaxSize()) {
        Box(if (split) Modifier.width(leftDp.dp).fillMaxHeight() else Modifier.weight(1f).fillMaxHeight()) {
            CompositionLocalProvider(LocalConfiguration provides config, LocalSplitLeft provides split) { left() }
        }
        if (split) {
            Box(Modifier.width(1.dp).fillMaxHeight().background(paletteColor(Palette.BORDER)))   // the hairline
            Box(Modifier.weight(1f).fillMaxHeight()) {
                NowPlayingScreen(NativeShell.homeArgs.value.second, client, onBack = {}, onRoom = NativeShell::roomChosen,
                    onPage = { what, arg -> splitPage(nav, what, arg) }, onNav = {}, pane = true)
            }
        }
    }
}

/** What Now playing on the right hands on opens on the left, over the screen there (never in its place, as from a full-screen Now playing). */
private fun splitPage(nav: NavHostController, what: String, arg: String?) {
    val album = arg?.toLongOrNull()
    when {
        what == "album" && album != null -> nav.navigate(ShellRoute.album(album, NativeShell.zone, ""))
        what == "phone-album" && !arg.isNullOrEmpty() -> nav.navigate(ShellRoute.phoneAlbum(arg, NativeShell.zone))
        what == "now-playing" -> Unit   // already on the right
        else -> handOver(nav, what, arg)
    }
}
