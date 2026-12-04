package com.musicd.mallard

import android.content.Intent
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.LocalFolder
import com.musicd.mallard.client.Palette
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.DateFormat
import java.util.Date

/**
 * Settings → Downloads & Local → Music on Phone (owner, bug-list items 47 and 171; Mandarin's PhoneFolder): no folder and Choose a
 * folder, or the folder (its name, its albums and tracks, when it was read), what went wrong, Read again, Change folder
 * and Forget. The folder is chosen with Android's own picker and its read permission kept: no permission is asked for.
 */
@Composable
internal fun PhoneMusicBlock(info: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var local by remember { mutableStateOf<LocalFolder?>(null) }
    var asking by remember { mutableStateOf(false) }
    val dates = remember { DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT) }
    fun read(): LocalFolder? = if (Store.localFolder(context) == null) null else
        LocalFolder(LocalMusic.folderName(context) ?: "Folder", LocalMusic.albums.size, LocalMusic.albums.sumOf { it.tracks.size }, LocalMusic.scanning, LocalMusic.scannedAt,
            LocalMusic.available(context), LocalMusic.lastError)
    LaunchedEffect(Unit) {
        withContext(Dispatchers.IO) { LocalMusic.load(context) }
        while (true) { local = withContext(Dispatchers.IO) { read() }; delay(1_500) }
    }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) {
            // reading and saving (downloads go into it, item 172); a folder Android lets Mallard only read is still read
            runCatching { context.contentResolver.takePersistableUriPermission(uri, DownloadFiles.GRANT) }
                .onFailure { runCatching { context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) } }
            scope.launch(Dispatchers.IO) { LocalMusic.setFolder(context, uri) }
        }
    }
    if (asking) ConfirmDialog(LocalFolder.FORGET_QUESTION) { yes -> asking = false; if (yes) scope.launch(Dispatchers.IO) { LocalMusic.forget(context) } }
    SetupRow("Music on Phone", Modifier, Modifier.clickable { info(LocalFolder.INFO) }) {
        if (local == null) SetupButton("Choose", false, Modifier.clickable { pick.launch(null) })
    }
    val l = local
    if (l == null) SetupNote(LocalFolder.NONE_NOTE, Modifier)
    else Column(Modifier.padding(top = 10.dp)) {
        val shape = RoundedCornerShape(14.dp)
        Column(Modifier.fillMaxWidth().background(paletteColor(Palette.BG_ELEV_2), shape).border(1.dp, paletteColor(Palette.BORDER), shape).padding(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(l.name, color = paletteColor(Palette.TEXT), fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.W600)
            Text(LocalFolder.state(l) { dates.format(Date(it)) }, color = paletteColor(Palette.TEXT_DIM), fontSize = 13.sp, lineHeight = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        l.error?.takeIf { it.isNotEmpty() }?.let { Text(it, Modifier.padding(top = 6.dp), color = paletteColor(Palette.DANGER), fontSize = 12.sp, lineHeight = 17.4.sp) }
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SetupButton("Read again", l.scanning, Modifier.clickable(enabled = !l.scanning) { scope.launch(Dispatchers.IO) { LocalMusic.rescan(context, force = true) } })
            SetupButton("Change", false, Modifier.clickable { pick.launch(null) })
            SetupButton("Forget", false, Modifier.clickable { asking = true })
        }
    }
}
