package com.musicd.mallard

import androidx.compose.runtime.Composable

/**
 * Settings → Downloads & Local (owner, 3 Dec, item 171: "Both settings are to be located on one screen in settings
 * 'Downloads & Local'. Download settings at the top, local under it"): the albums kept on this phone. Music on Phone,
 * the folder of the phone's own music, is PhoneMusicBlock (SettingsPhoneMusic.kt).
 */
@Composable
internal fun DownloadsLocalPane(onBack: () -> Unit, info: (String) -> Unit) {
    SettingsFrame {
        PaneHead("Downloads & Local", onBack)
        Block { PhoneMusicBlock(info) }
    }
}
