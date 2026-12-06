package com.musicd.mallard

import android.net.ConnectivityManager
import android.net.Network
import android.os.Handler
import android.os.Looper
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Health
import com.musicd.mallard.client.Palette

/**
 * Whether the server can be reached, looked at while the app is on screen: at every return to the screen, when the
 * phone's network comes back, and every 20 s while the server is out of reach. Out of reach, a banner says so over
 * every screen with Try again and Change server; the screens themselves keep what they last drew.
 *
 * Reachable but not connected to its Lyrion Music Server is a different answer, and said differently: the server is
 * there, LMS isn't (yet).
 */
internal class ServerReach(private val a: MainActivity) {

    private val main = Handler(Looper.getMainLooper())
    @Volatile private var onScreen = false
    private val looks = com.musicd.mallard.client.ReachLooks()   // only the newest look's answer counts (item 238)

    fun start() {
        runCatching { a.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(netWatch) }
    }

    fun stop() {
        runCatching { a.getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(netWatch) }
        main.removeCallbacks(look)
    }

    fun resumed() { onScreen = true; lookSoon(0) }

    fun paused() { onScreen = false; main.removeCallbacks(look) }

    /** The banner's Try again: looked at now. */
    fun lookNow() { lookSoon(0) }

    private fun lookSoon(ms: Long) { main.removeCallbacks(look); main.postDelayed(look, ms) }

    private val look = Runnable {
        if (!onScreen) return@Runnable
        if (OfflineMode.on.value) { state.value = Reach.Up; return@Runnable }   // offline (item 174): its own looks find the server again
        val client = Store.client(a) ?: return@Runnable
        val turn = looks.begin()
        Thread({
            val health = runCatching { Health.parse(client.getJson("/api/status", 4000)) }
            main.post {
                val h = health.getOrNull()
                // a look begun before the newest (the network changed, back on screen): its answer, often a miss from the
                // network just left, means nothing — never a miss toward the banner, never what it says (item 238)
                val verdict = looks.answered(turn, ok = h != null, busy = Away.busy)
                if (verdict == com.musicd.mallard.client.ReachLooks.Verdict.STALE) return@post
                if (h == null) {
                    AppLog.line("REACH", "the server didn't answer: " + (health.exceptionOrNull()?.message ?: "?"), anomaly = true)
                    Away.lookSoon(0)   // home or away again
                    // Not said at once (Mandarin's "two missed in a row"): the Wi-Fi gone is the way changing to away, which
                    // takes a moment, and one slow answer isn't out of reach. Said once two looks in a row have missed with
                    // no look at the way under way; until then the screens keep what they last drew.
                    if (verdict == com.musicd.mallard.client.ReachLooks.Verdict.AGAIN) { if (onScreen) lookSoon(2_500); return@post }
                } else Store.setAwayLearned(a, h.tailscale)   // its tailnet address kept
                // the server has moved into Lyrion and retired (Step 80): followed, by itself (MoveFollow)
                if (h != null && h.retired) { MoveFollow.follow(a, client, h); return@post }
                state.value = when {
                    h == null -> Reach.Down
                    !h.connected -> Reach.NoLms
                    else -> Reach.Up
                }
                if (state.value != Reach.Up && onScreen) lookSoon(if (Store.awayVia) 10_000 else 20_000)
            }
        }, "reach").apply { isDaemon = true; start() }
    }

    private val netWatch = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { main.post { OfflineMode.lookNow(); if (onScreen) lookSoon(500) } }
        override fun onLost(network: Network) { main.post { if (onScreen) lookSoon(1500) } }
    }

    enum class Reach { Up, Down, NoLms, Moved }

    companion object {
        /** What the last look found; the screens draw the banner from it. */
        val state = mutableStateOf(Reach.Up)
    }
}

/** The out-of-reach banner over every screen: what's wrong, Try again, Change server. Nothing while all is well. */
@Composable
internal fun ReachBanner(onTryAgain: () -> Unit, onChangeServer: () -> Unit) {
    val s = ServerReach.state.value
    if (s == ServerReach.Reach.Up || OfflineMode.on.value) return   // offline, the red line says it (item 174)
    val c = ::paletteColor
    Box(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp)) {
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c(Palette.BG_ELEV)).padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(when (s) { ServerReach.Reach.Down -> "Can't reach the Mallard server"; ServerReach.Reach.Moved -> "Mallard has moved into Lyrion"; else -> "Waiting for Lyrion Music Server" },
                color = c(Palette.TEXT), fontWeight = FontWeight.W700, fontSize = 15.sp)
            Text(when {
                    s == ServerReach.Reach.Moved -> "Everything moved into Lyrion, but this phone couldn't find it on this network. Change server and choose Mallard in Lyrion."
                    s != ServerReach.Reach.Down -> "The server is up but can't reach LMS yet. It keeps trying by itself."
                    Store.awayVia -> "Away from home, through Tailscale: is the server running, and signed in to Tailscale?"
                    else -> "At home: is the phone on the same network as the server, and is the server running? Away from home, sign this phone in to Tailscale (Settings → Away from home)."
                 },
                color = c(Palette.TEXT_DIM), fontSize = 13.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Try again", color = c(Palette.ACCENT_TEXT), fontWeight = FontWeight.W700, fontSize = 14.sp,
                    modifier = Modifier.clickable(onClick = onTryAgain).padding(vertical = 6.dp))
                Text("Change server", color = c(Palette.ACCENT_TEXT), fontWeight = FontWeight.W700, fontSize = 14.sp,
                    modifier = Modifier.clickable(onClick = onChangeServer).padding(vertical = 6.dp))
            }
        }
    }
}
