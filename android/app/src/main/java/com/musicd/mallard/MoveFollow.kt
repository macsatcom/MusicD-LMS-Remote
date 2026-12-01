package com.musicd.mallard

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Finder
import com.musicd.mallard.client.Health
import com.musicd.mallard.client.Moved
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerAddress
import com.musicd.mallard.client.ServerClient

/**
 * THE MOVE, FOLLOWED (bug-list item 70, Step 80; owner, 1 Dec: "when they update the app it will automatically change
 * the port to the correct one … it has to be seamless"). When the server this phone uses answers that it has moved into
 * Lyrion and retired (ServerReach's look), Mallard goes there by itself: the address the server named, when a phone can
 * use it and Mallard answers there; else Mallard in Lyrion found on the Wi-Fi (port 9000). The saved address is swapped,
 * the screens' kept pages dropped (they were the old server's), and the screen starts again on Lyrion. A Lyrion with a
 * password opens the connect screen at its address, to sign in once. The old server's removal steps are kept and shown
 * once on Home (MovedNotice).
 */
internal object MoveFollow {
    private const val PREFS = "mallard"
    @Volatile private var following = false

    /** The removal of the server left behind, for Home's notice; null when there is none to show. */
    val notice = mutableStateOf<Moved.Removal?>(null)

    fun follow(a: MainActivity, old: ServerClient, health: Health) {
        if (following) return
        following = true
        AppLog.line("MOVE", "the server has moved into Lyrion (" + (health.movedTo ?: "?") + "): following")
        Thread({
            try {
                runCatching { old.movedRemoval() }.getOrNull()?.let { keep(a, it) }
                var login = false
                val named = Moved.target(health)
                val there = named?.let { probe(it) } ?: 0
                if (there == 2) login = true
                val target = if (named != null && there != 0) named else findOnWifi()
                Handler(Looper.getMainLooper()).post {
                    following = false
                    if (target == null) {
                        AppLog.line("MOVE", "Lyrion not found at the server's address nor on this Wi-Fi", anomaly = true)
                        ServerReach.state.value = ServerReach.Reach.Moved
                        return@post
                    }
                    AppLog.line("MOVE", "now using Mallard in Lyrion at $target")
                    Store.setServer(a, target)
                    HomeKept.reset()
                    AlbumKept.kept.clear()
                    ServerReach.state.value = ServerReach.Reach.Up
                    if (login) a.openConnect() else a.recreate()
                }
            } catch (e: Exception) {
                following = false
                AppLog.line("MOVE", "couldn't follow: " + e.message, anomaly = true)
            }
        }, "move-follow").apply { isDaemon = true; start() }
    }

    /** 1: Mallard in Lyrion answers at [addr]; 2: Lyrion is there and asks to be signed in to; 0: nothing. */
    private fun probe(addr: ServerAddress): Int = try {
        if (ServerClient(addr, 4000).health().inLyrion) 1 else 0
    } catch (e: ServerClient.ServerException) {
        if (e.needsLogin) 2 else 0
    } catch (e: Exception) { 0 }

    /** Mallard in Lyrion on this Wi-Fi (Lyrion's port), as the connect screen's search finds it. */
    private fun findOnWifi(): ServerAddress? {
        val hosts = Net.localIpv4().take(2).flatMap { runCatching { Finder.candidates(it) }.getOrDefault(emptyList()) }.distinct()
        if (hosts.isEmpty()) return null
        val hits = Finder.find(Finder.targets(hosts, listOf(ServerAddress.LYRION_PORT))) { t -> probe(ServerAddress.parse(t, "")) == 1 }
        return hits.firstOrNull()?.let { ServerAddress.parse(it, "") }
    }

    private fun keep(c: Context, r: Moved.Removal) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("moved_command", r.command).putString("moved_steps", r.steps.joinToString("\n")).apply()
        notice.value = r
    }

    fun read(c: Context): Moved.Removal? {
        val p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val cmd = p.getString("moved_command", null) ?: return null
        return Moved.Removal(cmd, p.getString("moved_steps", "").orEmpty().split("\n").filter { it.isNotEmpty() })
    }

    fun done(c: Context) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove("moved_command").remove("moved_steps").apply()
        notice.value = null
    }
}

/** Home's one notice after the move: everything came along, and the old server can go — its command, Copy, Done. */
@Composable
internal fun MovedNotice() {
    val context = LocalContext.current
    LaunchedEffect(Unit) { if (MoveFollow.notice.value == null) MoveFollow.notice.value = MoveFollow.read(context) }
    val r = MoveFollow.notice.value ?: return
    val shape = RoundedCornerShape(12.dp)
    Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp).clip(shape).background(paletteColor(Palette.ACCENT_SOFT))
        .border(1.dp, MaterialTheme.colorScheme.primary, shape).padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("Mallard now runs inside Lyrion", color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.W700, fontSize = 15.sp)
        Text("Everything came with it: your settings, favourites, playlists, covers and away from home. The old Mallard server isn't needed any more — remove its container:",
            color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
        Text(r.command, color = MaterialTheme.colorScheme.onSurface, fontFamily = FontFamily.Monospace, fontSize = 13.sp)
        r.steps.drop(2).forEach { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp) }
        Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Copy", color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.W700, fontSize = 14.sp,
                modifier = Modifier.clickable {
                    context.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("command", r.command))
                    setupToast(context, "Copied")
                }.padding(vertical = 4.dp))
            Text("Done", color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.W600, fontSize = 14.sp,
                modifier = Modifier.clickable { MoveFollow.done(context) }.padding(vertical = 4.dp))
        }
    }
}
