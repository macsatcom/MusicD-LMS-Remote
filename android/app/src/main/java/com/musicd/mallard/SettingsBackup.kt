package com.musicd.mallard

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.BackupEntry
import com.musicd.mallard.client.BackupSchedule
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.SetupSettings
import com.musicd.mallard.client.backupFile
import com.musicd.mallard.client.backupNow
import com.musicd.mallard.client.backups
import com.musicd.mallard.client.deleteBackup
import com.musicd.mallard.client.restoreBackup
import com.musicd.mallard.client.setBackupSchedule
import com.musicd.mallard.client.uploadBackup
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/*
 * Settings → Backup & restore, its own page under Appearance (owner, bug-list items 41 and 158; the server's lib/backup.js, the web's settings-backup.js): Back up
 * now; a schedule (on, its hour, its weekdays); the backups the server keeps (ten, newest first), each to save on this
 * phone, restore or delete; and Restore from a file on this phone. A restore asks first; nothing restarts after it.
 */
private const val INFO = "Everything Mallard keeps of its own: its settings, favourites, album edits and merges, Dynamic Playlists, " +
    "label choices, play history, Smart Picks and rescued covers. One file each, kept with Lyrion's own settings (its prefs folder, under " +
    "plugin/mallard-backups); ten are kept, the oldest dropped. Restore puts one back, keeping a copy of how things were just before; nothing " +
    "restarts. A backup can be saved on this phone and brought back with Restore from a file. There is no passphrase: keep the file " +
    "somewhere safe."

/** Settings → Backup & restore: the backup block on a page of its own (item 158; it was under System). */
@Composable
internal fun BackupPane(client: () -> ServerClient?, onBack: () -> Unit, info: (String) -> Unit) {
    SettingsFrame {
        PaneHead("Backup & restore", onBack)
        Block { BackupBlock(client, info) }
    }
}

@Composable
internal fun BackupBlock(client: () -> ServerClient?, info: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<BackupEntry>?>(null) }
    var schedule by remember { mutableStateOf(BackupSchedule.parse(null)) }
    var known by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var asking by remember { mutableStateOf<BackupEntry?>(null) }   // a restore waiting for its yes
    var saving by remember { mutableStateOf<BackupEntry?>(null) }   // a backup on its way to a file on this phone
    var reload by remember { mutableStateOf(0) }
    fun say(text: String) = setupToast(context, text)
    LaunchedEffect(reload) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { c.backups() } }.onSuccess { list = it.backups; schedule = it.schedule; known = true }
    }
    fun job(failed: String, work: suspend (ServerClient) -> String?) {
        val c = client() ?: return
        busy = true
        scope.launch {
            val r = withContext(Dispatchers.IO) { runCatching { work(c) } }
            busy = false
            r.fold({ it?.let(::say) }, { say(Failure.said(it, failed)) })
            reload++
        }
    }
    fun save(s: BackupSchedule) {
        val was = schedule
        schedule = s
        val c = client() ?: return
        scope.launch { withContext(Dispatchers.IO) { runCatching { c.setBackupSchedule(s) } }.fold({ schedule = it }, { schedule = was; say(Failure.said(it, "Couldn't save that")) }) }
    }
    // A backup saved on this phone: where the phone's own picker says.
    val toFile = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val b = saving ?: return@rememberLauncherForActivityResult
        saving = null
        if (uri != null) job("Couldn't save the backup") { c -> val bytes = c.backupFile(b.id); context.contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }; "Saved on this phone" }
    }
    // A backup brought back from this phone: kept on the server, then restored once asked.
    val fromFile = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val c = client() ?: return@rememberLauncherForActivityResult
        busy = true
        scope.launch {
            val r = withContext(Dispatchers.IO) { runCatching { c.uploadBackup(context.contentResolver.openInputStream(uri)!!.use { it.readBytes() }) } }
            busy = false
            r.fold({ asking = it; reload++ }, { say(Failure.said(it, "That file couldn't be read as a backup")) })
        }
    }
    asking?.let { b ->
        ConfirmDialog("Restore the backup of ${b.whenWords}? Everything it holds replaces what the server has now (a copy of how things are is kept first), then the server restarts.") { yes ->
            asking = null
            if (yes) job("Couldn't restore it") { c -> c.restoreBackup(b.id); "Restored — the server is restarting" }
        }
    }

    SetupRow("Backup", Modifier, Modifier.clickable { info(INFO) }) {
        SetupButton(if (busy) "…" else "Back up", busy, Modifier.clickable(enabled = !busy) { job("Couldn't back up") { c -> c.backupNow(); "Backed up" } })
    }
    SetupRow("Back up on a schedule", Modifier, null) { Toggle(schedule.on, Modifier.clickable { save(schedule.copy(on = !schedule.on)) }, known) }
    if (schedule.on) {
        SetupRow("At", Modifier, null) {
            SelectBox(SetupSettings.HOURS[schedule.hour.coerceIn(0, 23)].words, SetupSettings.HOURS, null, Modifier.clickable {
                pickChoice(context, SetupSettings.HOURS, schedule.hour.toString()) { v -> save(schedule.copy(hour = v.toInt())) }
            })
        }
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            BackupSchedule.DAYS.forEachIndexed { i, d ->
                val on = i in schedule.days
                Text(d, Modifier.clip(RoundedCornerShape(999.dp)).background(if (on) MaterialTheme.colorScheme.primary else androidx.compose.ui.graphics.Color.Transparent)
                    .border(1.dp, if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline, RoundedCornerShape(999.dp))
                    .clickable { save(schedule.toggled(i)) }.padding(horizontal = 9.dp, vertical = 6.dp),
                    color = if (on) MaterialTheme.colorScheme.onPrimary else paletteColor(Palette.TEXT_DIM), fontSize = 12.sp)
            }
        }
    }
    Column(Modifier.padding(top = 8.dp)) {
        val l = list
        if (l != null && l.isEmpty()) SetupNote("No backups yet.", Modifier)
        l.orEmpty().forEach { b ->
            Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.weight(1f)) {
                    Text(b.whenWords, color = paletteColor(Palette.TEXT), fontSize = 14.sp)
                    Text(b.sub, color = paletteColor(Palette.TEXT_DIM), fontSize = 12.sp)
                }
                SetupButton("Save", busy, Modifier.clickable(enabled = !busy) { saving = b; toFile.launch(b.fileName) })
                SetupButton("Restore", busy, Modifier.clickable(enabled = !busy) { asking = b })
                Text("✕", Modifier.size(30.dp).clip(CircleShape).border(1.dp, MaterialTheme.colorScheme.outline, CircleShape)
                    .clickable(enabled = !busy) { job("Couldn't delete it") { c -> c.deleteBackup(b.id); null } }.padding(top = 5.dp),
                    color = paletteColor(Palette.TEXT_DIM), fontSize = 13.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        }
    }
    SetupRow("Restore from a file on this phone", Modifier, null) {
        SetupButton("Choose", busy, Modifier.clickable(enabled = !busy) { fromFile.launch(arrayOf("application/json", "application/octet-stream", "*/*")) })
    }
}
