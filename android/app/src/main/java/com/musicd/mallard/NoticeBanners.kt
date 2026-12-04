package com.musicd.mallard

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.MallardRelease
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.PluginUpdates
import com.musicd.mallard.client.Snooze
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.UpdateWords
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Home's notices: a newer Mallard (AppUpdate: the up_icon, Update Now and Not Now), Lyrion's plugin updates (Install,
 * Review and Not Now; core HomeToasts), and, from a Mallard server, a newer server (/api/update/status). Not Now hides a toast
 * on this phone for 24 hours (owner, items 12 and 13); Settings → System and the Plugins page are left as they are.
 */
internal object Notices {
    /** The server version on offer, and the one Later was tapped on (not offered again this run). */
    val latest = mutableStateOf<String?>(null)
    /** The status it came with (the server's, or Mallard in Lyrion's: UpdateWords says which). */
    var status: org.json.JSONObject? = null
    var dismissed: String? = null
    /** How often Home looks again while it is on screen (the app's own lookup holds its answer an hour). */
    const val LOOK_MS = 15L * 60 * 1000
    /** Lyrion's plugin updates, while Mallard is in Lyrion (null from a Mallard server). */
    val plugins = mutableStateOf<PluginUpdates?>(null)
    /** Not Now, kept on this phone: when each toast may come back. */
    private fun prefs(c: Context) = c.getSharedPreferences("home_notices", Context.MODE_PRIVATE)
    fun snoozed(c: Context, which: String): Boolean = !Snooze.shows(System.currentTimeMillis(), prefs(c).getLong(which, 0))
    fun snooze(c: Context, which: String) { prefs(c).edit().putLong(which, Snooze.until(System.currentTimeMillis())).apply() }
}

@Composable
internal fun NoticeBanners(zoom: Double, client: () -> ServerClient?, onPage: (String, String?) -> Unit) {
    val onScreen by NativeShell.onScreen
    var latest by Notices.latest
    val app by AppUpdate.latest
    val context = LocalContext.current
    var appLater by androidx.compose.runtime.remember { mutableStateOf(Notices.snoozed(context, "app")) }
    var plugins by Notices.plugins
    var pluginsLater by androidx.compose.runtime.remember { mutableStateOf(Notices.snoozed(context, "plugins")) }
    var restarting by androidx.compose.runtime.remember { mutableStateOf(false) }
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    LaunchedEffect(onScreen) {
        if (!onScreen) return@LaunchedEffect
        while (true) {
            AppUpdate.lookup(false)
            val c = client()
            if (c != null) {
                val j = withContext(Dispatchers.IO) { runCatching { c.updateStatus() }.getOrNull() }
                if (j != null) Notices.status = j
                if (j != null) latest = j.optString("latest", "").takeIf { j.optBoolean("available", false) && !j.optBoolean("isDowngrade", false) && it.isNotEmpty() }
                plugins = withContext(Dispatchers.IO) { runCatching { PluginUpdates.parse(c.getJson("/api/lms/plugin-updates")) }.getOrNull() }
            }
            appLater = Notices.snoozed(context, "app"); pluginsLater = Notices.snoozed(context, "plugins")
            delay(Notices.LOOK_MS)
        }
    }
    Column {
        MovedNotice()   // after the move to Lyrion: the old server can go (MoveFollow.kt)
        app?.takeIf { it.newerThan(BuildConfig.VERSION_CODE) && !appLater }?.let { r ->
            AppOffer(r, onUpdate = { context.activity()?.let { AppUpdate.installNow(it) } }, onLater = { Notices.snooze(context, "app"); appLater = true })
        }
        // Lyrion's plugin updates (Mallard's own among them): Install downloads each and restarts Lyrion
        val pu = plugins
        if (pu != null) {
            if (pu.shows && !pluginsLater && !restarting) PluginsOffer(pu, onRestart = {
                val c = client() ?: return@PluginsOffer
                restarting = true
                scope.launch {
                    val r = withContext(Dispatchers.IO) { runCatching { c.post("/api/lms/plugin-updates/apply", org.json.JSONObject(), 120_000) } }
                    setupToast(context, r.fold({ "Lyrion is installing the updates and restarting — Mallard is back in a minute or two" }, { com.musicd.mallard.client.Failure.said(it, "Couldn't restart Lyrion") }))
                    if (r.isFailure) restarting = false else plugins = null
                }
            }, onLater = { Notices.snooze(context, "plugins"); pluginsLater = true })
            return@Column   // in Lyrion, Mallard's own update is one of these: no second notice for it
        }
        val v = latest?.takeIf { it != Notices.dismissed } ?: return@Column
        val shape = RoundedCornerShape(12.dp)
        Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp).clip(shape).background(paletteColor(Palette.ACCENT_SOFT))
            .border(1.dp, MaterialTheme.colorScheme.primary, shape).padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val (head, line) = UpdateWords.offer(Notices.status, v)
            Text(head, color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.W700, fontSize = 15.sp)
            Text(line, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Settings", color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.W700, fontSize = 14.sp,
                    modifier = Modifier.clickable { NativeShell.open(com.musicd.mallard.client.ShellRoute.settings("system")) }.padding(vertical = 4.dp))
                Text("Later", color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.W600, fontSize = 14.sp,
                    modifier = Modifier.clickable { Notices.dismissed = v; latest = null }.padding(vertical = 4.dp))
            }
        }
    }
}

/** Lyrion's plugin updates (item 12): what is on offer, Install (or Restart LMS), Review and Not Now, in the app toast's look. */
@Composable
private fun PluginsOffer(p: PluginUpdates, onRestart: () -> Unit, onLater: () -> Unit) {
    val border = MaterialTheme.colorScheme.outline
    Column(Modifier.padding(horizontal = 14.dp, vertical = 8.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp))
        .background(paletteColor(Palette.ACCENT_SOFT)).padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Icon(painterResource(R.drawable.up_icon), contentDescription = null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(18.dp))
            Column(Modifier.weight(1f)) {
                Text(p.head, color = MaterialTheme.colorScheme.onSurface, fontSize = 14.sp, lineHeight = 18.9.sp, fontWeight = FontWeight.W700)
                Text(p.line, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp)
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
            androidx.compose.foundation.layout.Box(Modifier.height(36.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary).clickable(onClick = onRestart)
                .padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                Text(p.button, color = MaterialTheme.colorScheme.onPrimary, fontSize = 14.sp, lineHeight = 19.sp, fontWeight = FontWeight.W600, maxLines = 1)
            }
            val later = RoundedCornerShape(10.dp)
            // Review: the Plugins page, to see what is in each update before it is installed (item 181)
            if (p.updates.isNotEmpty()) androidx.compose.foundation.layout.Box(Modifier.height(36.dp).clip(later).background(MaterialTheme.colorScheme.surfaceVariant).border(1.dp, border, later)
                .clickable { NativeShell.open(com.musicd.mallard.client.ShellRoute.settings("plugins")) }.padding(horizontal = 12.dp), contentAlignment = Alignment.Center) {
                Text("Review", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp, maxLines = 1)
            }
            androidx.compose.foundation.layout.Box(Modifier.height(36.dp).clip(later).background(MaterialTheme.colorScheme.surfaceVariant).border(1.dp, border, later)
                .clickable(onClick = onLater).padding(horizontal = 12.dp), contentAlignment = Alignment.Center) {
                Text("Not Now", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp, maxLines = 1)
            }
        }
    }
}

/** A newer Mallard, as Mandarin's Home offers its app: the up_icon, the line, Update Now and Not Now, the notes under them. */
@Composable
private fun AppOffer(r: MallardRelease, onUpdate: () -> Unit, onLater: () -> Unit) {
    val border = MaterialTheme.colorScheme.outline
    Column(Modifier.padding(horizontal = 14.dp, vertical = 8.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp))
        .background(paletteColor(Palette.ACCENT_SOFT)).padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Icon(painterResource(R.drawable.up_icon), contentDescription = null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(18.dp))
            Text(MallardRelease.offer(r, BuildConfig.VERSION_NAME), Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurface, fontSize = 14.sp, lineHeight = 18.9.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                androidx.compose.foundation.layout.Box(Modifier.height(36.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary).clickable(onClick = onUpdate)
                    .padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                    Text("Update Now", color = MaterialTheme.colorScheme.onPrimary, fontSize = 14.sp, lineHeight = 19.sp, fontWeight = FontWeight.W600, maxLines = 1)
                }
                val later = RoundedCornerShape(10.dp)
                androidx.compose.foundation.layout.Box(Modifier.height(36.dp).clip(later).background(MaterialTheme.colorScheme.surfaceVariant).border(1.dp, border, later)
                    .clickable(onClick = onLater).padding(horizontal = 12.dp), contentAlignment = Alignment.Center) {
                    Text("Not Now", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp, maxLines = 1)
                }
            }
        }
        r.notes?.let { Text(it, Modifier.fillMaxWidth().heightIn(max = 120.dp).verticalScroll(rememberScrollState()), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp, lineHeight = 18.sp) }
    }
}

/** The Activity under a Compose context (Android's installer and dialogs need one). */
internal fun Context.activity(): Activity? {
    var c: Context? = this
    while (c is ContextWrapper) { if (c is Activity) return c; c = c.baseContext }
    return null
}
