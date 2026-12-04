package com.musicd.mallard

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Choice
import com.musicd.mallard.client.Downloads
import com.musicd.mallard.client.Palette
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Settings → Downloads & Local (owner, 3 Dec, items 171 and 172: "Both settings are to be located on one screen in settings
 * 'Downloads & Local'. Download settings at the top, local under it"): the albums kept on this phone. Downloads first
 * (DownloadsBlock), then Music on Phone, the folder of the phone's own music, which downloads go into (PhoneMusicBlock,
 * SettingsPhoneMusic.kt).
 */
@Composable
internal fun DownloadsLocalPane(onBack: () -> Unit, info: (String) -> Unit) {
    SettingsFrame {
        PaneHead("Downloads & Local", onBack)
        Block { DownloadsBlock(info) }
        SettingsDivider(18, 18)
        Block { PhoneMusicBlock(info) }
    }
}

/** Downloads (item 172): the format to download in, what is on the phone, what failed (tried again on a tap), and where they go. */
@Composable
private fun DownloadsBlock(info: (String) -> Unit) {
    val context = LocalContext.current
    var form by remember { mutableStateOf(Store.downloadForm(context)) }
    LaunchedEffect(Unit) { withContext(Dispatchers.IO) { PhoneDownloads.load(context.applicationContext) } }
    val list = PhoneDownloads.state.value
    val choices = Downloads.FORMS.map { (v, w) -> Choice(v, w) }
    SetupRow("Download as", Modifier, Modifier.clickable { info(Downloads.INFO) }) {
        SelectBox(choiceWords(choices, form), choices, Modifier, Modifier.clickable {
            pickChoice(context, choices, form) { v -> form = v; Store.setDownloadForm(context, v) }   // the next album asked for takes it
        })
    }
    SetupNote(Downloads.formNote(form), Modifier)
    SetupNote(Downloads.line(list), Modifier)
    when {
        Store.localFolder(context) == null -> Warning(Downloads.NO_FOLDER)
        !PhoneDownloads.writable(context) -> Warning(Downloads.NOT_WRITABLE)
    }
    val failed = list.filter { it.state == Downloads.FAILED }
    if (failed.isNotEmpty()) {
        SetupRow("${failed.size} didn't download", Modifier, null) {
            SetupButton("Try again", false, Modifier.clickable {
                val c = context.applicationContext
                val asked = failed.map { Downloads.summary(it, 0).copy(offset = it.offset) }
                Thread { for (a in asked) PhoneDownloads.ask(c, a) }.start()
            })
        }
        failed.firstOrNull()?.error?.let { SetupNote("${failed.first().title}: $it", Modifier) }
    }
}

@Composable
private fun Warning(text: String) = Text(text, Modifier.padding(top = 6.dp), color = paletteColor(Palette.DANGER), fontSize = 12.sp, lineHeight = 17.4.sp)
