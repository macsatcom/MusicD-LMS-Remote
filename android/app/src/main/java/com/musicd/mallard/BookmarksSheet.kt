package com.musicd.mallard

import android.widget.Toast
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.musicd.mallard.client.Bookmark
import com.musicd.mallard.client.Bookmarks
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.LibraryView
import com.musicd.mallard.client.ServerClient
import com.musicd.mallard.client.bookmarks
import com.musicd.mallard.client.deleteBookmark
import com.musicd.mallard.client.saveBookmark
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * The Library's bookmarks (owner, 2 Dec, bug-list item 82; the page's public/bookmarks.js): "Bookmark this view" (the
 * Library's Focus and Sort, named), then each bookmark — a tap opens the Library as it was saved ([onOpen]), Rename and
 * Delete beside it. The server keeps them (/api/bookmarks); core Bookmarks says each view as the page does.
 */
@Composable
internal fun BookmarksSheet(view: LibraryView, client: () -> ServerClient?, onOpen: (LibraryView) -> Unit, onClose: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var rows by remember { mutableStateOf<List<Bookmark>?>(null) }
    var failed by remember { mutableStateOf<String?>(null) }
    var adding by remember { mutableStateOf(false) }
    var renaming by remember { mutableStateOf<Bookmark?>(null) }
    var deleting by remember { mutableStateOf<Bookmark?>(null) }
    var asks by remember { mutableStateOf(0) }
    fun toast(t: String) = Toast.makeText(context, t, Toast.LENGTH_SHORT).show()
    LaunchedEffect(asks) {
        val c = client() ?: return@LaunchedEffect
        withContext(Dispatchers.IO) { runCatching { c.bookmarks() } }.fold({ rows = it; failed = null }, { failed = Failure.said(it, "no answer") })
    }
    fun write(said: String?, call: (ServerClient) -> JSONObject) {
        val c = client() ?: return
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { call(c) } }.fold({ said?.let(::toast); asks++ }, { toast(Failure.said(it, "Couldn't reach the server")) })
        }
    }
    SheetPanel(onClose, head = {
        SheetTitle(Bookmarks.TITLE, Modifier.parity("library.bookmarks-title"))
        SheetClose(Modifier.parity("library.bookmarks-close").clip(CircleShape).clickable(onClick = onClose))
    }, foot = null) {
        Column(Modifier.parity("library.bookmarks-add").fillMaxWidth().clickable { adding = true }.padding(horizontal = 4.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(Bookmarks.ADD, color = MaterialTheme.colorScheme.secondary, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
            Text(Bookmarks.summary(view), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.5.sp, lineHeight = 17.sp)
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        val got = rows
        when {
            failed != null && got == null -> Text("Couldn't read your bookmarks: $failed", Modifier.padding(vertical = 12.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)
            got == null -> {}
            got.isEmpty() -> Text(Bookmarks.EMPTY, Modifier.parity("library.bookmarks-empty").padding(horizontal = 4.dp, vertical = 12.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, lineHeight = 20.sp)
            else -> got.forEach { b ->
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Column(Modifier.parity("library.bookmark").weight(1f).clickable { onOpen(b.view) }.padding(horizontal = 4.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(b.name, color = MaterialTheme.colorScheme.onSurface, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.W600)
                        Text(Bookmarks.summary(b.view), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.5.sp, lineHeight = 17.sp)
                    }
                    SmallPill("Rename", MaterialTheme.colorScheme.onSurfaceVariant) { renaming = b }
                    SmallPill("Delete", MaterialTheme.colorScheme.error) { deleting = b }
                }
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            }
        }
    }
    if (adding) NameDialog("Name this bookmark", Bookmarks.summary(view), onCancel = { adding = false }) { n ->
        adding = false
        if (n.isBlank()) toast("Give it a name first") else write("Bookmarked “${n.trim()}”") { it.saveBookmark(Bookmarks.body(n.trim(), view)) }
    }
    renaming?.let { b ->
        NameDialog("Rename this bookmark", b.name, onCancel = { renaming = null }) { n ->
            renaming = null
            if (n.isNotBlank() && n.trim() != b.name) write(null) { it.saveBookmark(Bookmarks.body(n.trim(), b.view, b.id)) }
        }
    }
    deleting?.let { b ->
        AlertDialog(onDismissRequest = { deleting = null }, text = { Text("Delete the bookmark “${b.name}”? The albums stay where they are.") },
            confirmButton = { TextButton(onClick = { deleting = null; write(null) { it.deleteBookmark(b.id) } }) { Text("Delete", color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } })
    }
}

/** A small outlined pill (the page's .bm-act; the Tags sheets' too). */
@Composable
internal fun SmallPill(word: String, colour: androidx.compose.ui.graphics.Color, onTap: () -> Unit) {
    Text(word, Modifier.clip(RoundedCornerShape(999.dp)).border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(999.dp)).clickable(onClick = onTap)
        .padding(horizontal = 12.dp, vertical = 5.dp), color = colour, fontSize = 12.5.sp, lineHeight = 17.sp)
}
