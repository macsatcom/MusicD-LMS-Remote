package com.musicd.mallard

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.FileTagsSetting
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.ServerClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/*
 * Settings → LMS server → Tags from your music files (owner, bug-list item 157): the switch, the fields read at the
 * album and at the track (each a tap to change, as the web app's two boxes), and what the plugin's last look found.
 * The plugin's /api/settings/file-tags, as the web app's file-tags.js; hidden where nothing answers.
 */
@Composable
internal fun FileTagsBlock(client: () -> ServerClient?, info: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var s by remember { mutableStateOf<FileTagsSetting?>(null) }
    var editing by remember { mutableStateOf<String?>(null) }   // "album" or "track" while its dialog is open
    LaunchedEffect(Unit) {
        val c = client() ?: return@LaunchedEffect
        s = withContext(Dispatchers.IO) { runCatching { FileTagsSetting.parse(c.getJson(FileTagsSetting.PATH, 15_000)) }.getOrNull() }
    }
    val now = s ?: return
    fun save(body: JSONObject) {
        val c = client() ?: return
        scope.launch {
            val r = withContext(Dispatchers.IO) { runCatching { FileTagsSetting.parse(c.post(FileTagsSetting.PATH, body, 15_000)) } }
            r.fold({ s = it; setupToast(context, if (it.on) "Saved: your files are read again now" else "Saved") },
                { setupToast(context, Failure.said(it, "Couldn't save that")) })
        }
    }
    SettingsDivider()
    Block {
        SetupRow(FileTagsSetting.TITLE, Modifier, Modifier.clickable { info(FileTagsSetting.INFO) }) {
            Toggle(now.on, Modifier.clickable { save(FileTagsSetting.body(on = !now.on)) })
        }
        for ((kind, label, fields) in listOf(Triple("album", FileTagsSetting.ALBUM, now.album), Triple("track", FileTagsSetting.TRACK, now.track))) {
            Row(Modifier.fillMaxWidth().clickable { editing = kind }.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f)) {
                    Text(label, color = paletteColor(Palette.TEXT_DIM), fontSize = 13.sp, lineHeight = 18.sp)
                    Text(FileTagsSetting.words(fields).ifEmpty { "None" }, color = paletteColor(Palette.TEXT), fontSize = 15.sp, lineHeight = 20.sp)
                }
                Text("Change", color = paletteColor(Palette.ACCENT_TEXT), fontSize = 13.sp, lineHeight = 18.sp)
            }
        }
        SetupNote(now.said, Modifier)
        Row(Modifier.padding(top = 10.dp)) {
            SetupButton("Defaults", false, Modifier.clickable { save(FileTagsSetting.body(album = FileTagsSetting.words(now.defaultAlbum), track = FileTagsSetting.words(now.defaultTrack))) })
        }
    }
    editing?.let { kind ->
        val fields = if (kind == "album") now.album else now.track
        NameDialog(if (kind == "album") FileTagsSetting.ALBUM else FileTagsSetting.TRACK, FileTagsSetting.words(fields), ok = "Save", onCancel = { editing = null }) { typed ->
            editing = null
            save(if (kind == "album") FileTagsSetting.body(album = typed) else FileTagsSetting.body(track = typed))
        }
    }
}
