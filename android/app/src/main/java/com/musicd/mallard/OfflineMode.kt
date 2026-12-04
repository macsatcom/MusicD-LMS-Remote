package com.musicd.mallard

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.compose.runtime.mutableStateOf
import com.musicd.mallard.client.Offline
import com.musicd.mallard.client.OfflineRules

/**
 * Offline mode (owner, 4 Dec, item 174): the side menu's switch, or the server lost for 30 s (the switch untouched). Offline,
 * nothing is asked of the server ([Offline.gate]): Home shows only Music on Phone and Downloads, a red line runs across the
 * top, and what needs the server says Offline. Lost, the server is looked for every 30 s; still lost three minutes after
 * going offline, the switch is turned on, and then nothing is looked for until it is switched off. The rules: core
 * [OfflineRules]. On the main thread.
 *
 * Only misses the app can trust count (item 190): with the app off screen, or Android holding Mallard's network back
 * (`onBlockedStatusChanged`), a miss says nothing about the server — Android cuts a backgrounded app off, and on 4 Dec
 * that took the app offline twice at home with the server answering. Back on screen, it looks at once.
 */
internal object OfflineMode {
    /** The side menu's switch. */
    val switch = mutableStateOf(false)
    /** Offline, by the switch or a lost connection. */
    val on = mutableStateOf(false)

    /** [switch] as a plain copy, for other threads (Away's looks). */
    @Volatile var switchedOn = false
        private set

    private val rules = OfflineRules()
    private val main = Handler(Looper.getMainLooper())
    private var app: Context? = null
    /** Android holding Mallard's network back (Doze, app standby, background data off). */
    @Volatile private var held = false

    /** A miss now says something about the server: on screen, the network not held back. */
    private fun trusted() = NativeShell.onScreen.value && !held

    fun init(c: Context) {
        app = c.applicationContext
        rules.switched(Store.offline(c))
        Offline.trusted = { trusted() }
        Offline.missed = { why -> main.post { if (rules.mode == OfflineRules.Mode.ONLINE) AppLog.line("OFFLINE", "a request missed: $why; looked for again in 30 s") } }
        Offline.heard = { answered -> main.post { rules.heard(answered, now()); apply() } }
        runCatching {
            c.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onBlockedStatusChanged(network: Network, blocked: Boolean) {
                    if (blocked == held) return
                    held = blocked
                    AppLog.line("NET", if (blocked) "Android holds Mallard's network back (the app in the background)" else "Android lets Mallard reach the network again")
                }
            })
        }
        // Away, the phone's Tailscale stopped by itself: a miss starts it again, never counts as the server lost (item 179).
        Offline.resting = { Away.resting() }
        Offline.wake = { Away.wake() }
        apply()
    }

    /** The switch turned [on] or off from the side menu. */
    fun set(c: Context, on: Boolean) {
        Store.setOffline(c, on)
        rules.switched(on)
        AppLog.line("OFFLINE", "switched " + if (on) "on" else "off")
        apply()
    }

    /** Back on screen: looked for at once while lost or offline by itself, so a screen never waits on a look made away. */
    fun resumed() = lookNow()

    /** Looked for now, while lost or offline by itself: the phone's network came back, or the way home or away changed. */
    fun lookNow() {
        if (rules.due() == null) return
        main.removeCallbacks(look); main.post(look)
    }

    private fun now() = SystemClock.elapsedRealtime()

    private fun apply() {
        val was = on.value
        switch.value = rules.mode == OfflineRules.Mode.SWITCHED
        switchedOn = switch.value
        on.value = rules.offline
        Offline.gate = rules.offline
        if (was != on.value) {
            AppLog.line("OFFLINE", if (on.value) "offline" + (if (switch.value) "" else ": the server lost 30 s") else "online again")
            if (!on.value) back()
        }
        main.removeCallbacks(look)
        rules.due()?.let { main.postDelayed(look, maxOf(0L, it - now())) }
    }

    /** Online again: the screens and the menu read afresh, home or away looked at. */
    private fun back() {
        ServerReach.state.value = ServerReach.Reach.Up   // it just answered; its banner's own looks start again on screen
        Reach.bump()
        Away.lookSoon(0)
        MenuKept.stale()
    }

    private val look = Runnable {
        val c = app ?: return@Runnable
        val client = Store.client(c) ?: return@Runnable
        Thread({
            if (Away.resting()) Away.wakeNow()   // the way started again first: a stopped engine isn't a lost server (item 179)
            val r = runCatching { Offline.probe { client.getJson("/api/status", 4000) } }
            val answered = r.isSuccess || (r.exceptionOrNull() as? com.musicd.mallard.client.ServerClient.ServerException)?.let { it.status >= 400 } == true
            main.post {
                if (rules.looked(answered, now(), trusted())) { Store.setOffline(c, true); AppLog.line("OFFLINE", "the server lost three minutes more: Offline Mode switched on") }
                apply()
            }
        }, "offline-look").apply { isDaemon = true; start() }
    }
}
