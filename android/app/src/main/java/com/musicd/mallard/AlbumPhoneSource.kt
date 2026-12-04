package com.musicd.mallard

import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedIconButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.musicd.mallard.client.Album
import com.musicd.mallard.client.Downloads
import com.musicd.mallard.client.PhoneMusic
import java.io.File

/*
 * The phone's own albums on the album page (owner, 3 Dec, item 171: "Albums will/must show like albums do from the
 * server. Not negotiable"): AlbumScreen draws them as it draws the server's — the same head, buttons, tabs, About and
 * three columns — from here instead of the server, and plays them on this phone's own player (PhoneStreamService's local
 * mode). What only the server's albums have (the heart, Versions, Edit, tags, Listen Later, selecting) isn't offered.
 */

/**
 * Where a phone album's page and cover come from: Music on Phone's folder (LocalMusic), by its key, or a download
 * (PhoneDownloads, item 172: "dl:<id>", its page the server's own, kept when it was downloaded).
 */
internal object PhonePages {
    /** The page of phone album [key], as the album page reads one, or null when the phone hasn't it (any more). */
    fun album(key: String): Album? =
        if (key.startsWith("dl:")) PhoneDownloads.byId(key.removePrefix("dl:"))?.takeIf { it.whole }?.let { Downloads.view(it) }
        else LocalMusic.album(key)?.let { PhoneMusic.view(LocalMusic.phone(it)) }

    /** Its tracks for the phone's player. */
    fun mediaItems(c: Context, key: String) = if (key.startsWith("dl:")) PhoneDownloads.mediaItems(c, key.removePrefix("dl:")) else LocalMusic.mediaItems(c, key)

    /** Is cover [imageKey] the phone's own ("phone-<key>", "dl-<id>")? */
    fun own(imageKey: String?): Boolean = imageKey != null && (imageKey.startsWith("phone-") || imageKey.startsWith("dl-"))

    /** The file of cover [imageKey], or null when it isn't the phone's. */
    fun cover(c: Context, imageKey: String?): File? = when {
        imageKey == null -> null
        imageKey.startsWith("phone-") -> LocalMusic.art(c, imageKey.removePrefix("phone-"))
        imageKey.startsWith("dl-") -> PhoneDownloads.art(c, imageKey.removePrefix("dl-"))
        else -> null
    }

    /** What the page says when the album has gone from the phone. */
    const val GONE = "That album isn't on this phone any more."
}

/** A phone album's first button, in the heart's place on the row (the phone has no favourites of its own): Shuffle. */
@Composable
internal fun PhoneShuffleButton(onClick: () -> Unit) {
    OutlinedIconButton(onClick = onClick, shape = RoundedCornerShape(999.dp), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        colors = IconButtonDefaults.outlinedIconButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
        modifier = Modifier.parity("album.shuffle", "Shuffle").size(40.dp, 42.dp)) {
        Icon(painterResource(R.drawable.np_shuffle), contentDescription = "Shuffle", modifier = Modifier.size(22.dp))
    }
}
