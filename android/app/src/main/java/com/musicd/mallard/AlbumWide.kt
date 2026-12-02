package com.musicd.mallard

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.AlbumWords
import com.musicd.mallard.client.ArtistBio
import com.musicd.mallard.client.Contract
import com.musicd.mallard.client.LibraryClient
import com.musicd.mallard.client.Palette
import com.musicd.mallard.client.Review
import com.musicd.mallard.client.ServerClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * The album's page in three columns (the owner: the Shelf's album view, "for all tablet album views", and a fold phone
 * opened): a tablet held sideways, a fold opened, by core's AlbumWords.wide — the web page's album-page.css draws the
 * same page by the same rule. AlbumScreen lays the columns out (AlbumWideParts.kt their left one): at the left the cover,
 * the title, the buttons and the artist's other albums; in the middle these words; on the right its tracks.
 */
@Composable
internal fun albumWide(): Boolean {
    val c = LocalConfiguration.current
    return AlbumWords.wide(c.screenWidthDp, c.screenHeightDp)
}

private val WORDS = TextStyle(fontSize = 14.sp, lineHeight = 22.4.sp)

/**
 * The middle column: About this album ([review]) and about its artist (/api/artist-bio, read here), each whole, the
 * column scrolling on its own as the Shelf's does (and the web page's). [onUrl] opens the review's page.
 */
@Composable
internal fun AlbumWordsColumn(title: String, artist: String, review: Review?, client: () -> ServerClient?, onUrl: (String) -> Unit, modifier: Modifier,
                               facts: List<Pair<String, String>> = emptyList()) {
    var bio by remember(title, artist) { mutableStateOf<ArtistBio?>(null) }
    LaunchedEffect(title, artist) {
        val c = client() ?: return@LaunchedEffect
        if (artist.isBlank()) return@LaunchedEffect
        bio = withContext(Dispatchers.IO) { runCatching { LibraryClient { c.getJson(it) }.artistBio(artist, title) }.getOrNull() }
    }
    val reviewText = review?.text.orEmpty()
    val bioText = bio?.text.orEmpty()
    Column(modifier.verticalScroll(rememberScrollState())) {
        if (facts.isNotEmpty()) AlbumFactLines(facts, Modifier.padding(bottom = 18.dp))   // a plugin album's facts (item 113)
        if (reviewText.isNotEmpty()) Words("About this album", reviewText, review?.attribution, Modifier.parity("album.review"))
        if (review != null) {
            val link = review.linkText
            val url = review.url
            if (link != null && url != null) TextButton(onClick = { onUrl(url) }, contentPadding = PaddingValues(vertical = 4.dp),
                modifier = Modifier.parity("album.review-source", Contract.label("album.review-source", 0, link))) {
                Text(link, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
            }
        }
        if (bioText.isNotEmpty()) Words("About $artist", bioText, bio?.source?.let { "Bio: $it" }, Modifier.parity("album.artist-bio"))
    }
}

/** A write-up: its head, as the page's section-label, its words whole, where they are from. */
@Composable
private fun Words(head: String, text: String, from: String?, modifier: Modifier) {
    Column(modifier.fillMaxWidth().padding(bottom = 18.dp)) {
        Text(head.uppercase(), Modifier.padding(bottom = 8.dp), color = paletteColor(Palette.TEXT_FAINT), fontSize = 11.sp, fontWeight = FontWeight.W600, letterSpacing = 0.16.em)
        HorizontalDivider(Modifier.padding(bottom = 10.dp), color = MaterialTheme.colorScheme.outline)
        Text(text, color = paletteColor(Palette.MODAL_TEXT), style = WORDS)
        from?.let { Text(it, Modifier.padding(top = 6.dp), color = paletteColor(Palette.TEXT_FAINT), fontSize = 12.5.sp) }
    }
}

/** A plugin album's facts (item 113: Qobuz's "Genre", "Duration", "Released at"…), a label and its value on each line. */
@Composable
internal fun AlbumFactLines(facts: List<Pair<String, String>>, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth()) {
        for ((label, value) in facts) Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(label, Modifier.weight(0.45f), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, lineHeight = 18.sp)
            Text(value, Modifier.weight(0.55f), color = paletteColor(Palette.MODAL_TEXT), fontSize = 13.sp, lineHeight = 18.sp)
        }
    }
}
