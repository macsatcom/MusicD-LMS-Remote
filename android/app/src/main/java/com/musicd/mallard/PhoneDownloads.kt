package com.musicd.mallard

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.DocumentsContract
import android.util.Log
import androidx.compose.runtime.mutableStateOf
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import com.musicd.mallard.client.AlbumSummary
import com.musicd.mallard.client.DownloadAlbum
import com.musicd.mallard.client.Downloads
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Downloads (owner, 3 Dec, item 172; core Downloads says what and why): the albums asked for and kept, in the app's own
 * index (files/downloads.json, which names the folder it is for) and, once whole, as album.json in each album's folder
 * under "Mallard Downloads" — so a folder chosen again (or Mallard put on again) finds them there. DownloadService fetches;
 * this keeps the list, tells the screens, and plays them (an album is "dl:<id>", its cover "dl-<id>").
 */
object PhoneDownloads {
    private const val TAG = "Downloads"
    @Volatile var list: List<DownloadAlbum> = emptyList(); private set
    /** The list for the screens, set on the main thread. */
    val state = mutableStateOf<List<DownloadAlbum>>(emptyList())
    private val main = Handler(Looper.getMainLooper())
    private val listeners = CopyOnWriteArrayList<() -> Unit>()
    private val lock = Any()
    @Volatile private var loaded = false

    fun listen(l: () -> Unit) { listeners += l }
    private fun changed() {
        val now = list
        main.post { state.value = now }
        for (l in listeners) runCatching { l() }
    }

    private fun indexFile(c: Context) = File(c.filesDir, "downloads.json")
    private fun artDir(c: Context) = File(c.filesDir, "dl-art").apply { mkdirs() }
    fun artFile(c: Context, id: String) = File(artDir(c), "$id.jpg")
    fun art(c: Context, id: String): File? = artFile(c, id).takeIf { it.exists() }

    fun byId(id: String): DownloadAlbum? = list.firstOrNull { it.id == id }
    fun of(title: String, artist: String): DownloadAlbum? = byId(Downloads.idOf(title, artist))
    /** The albums Home shows: those whole on the phone. */
    fun whole(): List<DownloadAlbum> = list.filter { it.whole }

    /** May Mallard save into Music on Phone's folder (its grant taken with writing)? */
    fun writable(c: Context): Boolean {
        val u = LocalMusic.folder(c) ?: return false
        return c.contentResolver.persistedUriPermissions.any { it.uri == u && it.isWritePermission }
    }

    // ------------------------------------------------------------ kept

    /** The index from disk, once (off the main thread); read from the folder when it is for another folder or there is none. */
    fun load(c: Context) {
        if (loaded) return
        loaded = true
        val tree = LocalMusic.folder(c)?.toString()
        val read = runCatching { JSONObject(indexFile(c).readText()) }.getOrNull()
        if (read != null && read.optString("folder") == (tree ?: "")) {
            val a = read.optJSONArray("albums") ?: JSONArray()
            list = (0 until a.length()).mapNotNull { a.optJSONObject(it)?.let(DownloadAlbum::parse) }
        } else list = recover(c)
        save(c); changed()
        if (list.any { it.state == Downloads.QUEUED || it.state == Downloads.DOWNLOADING }) DownloadService.start(c)
    }

    /** Music on Phone's folder changed (or was let go): what is in the new one, read from its album.json files. */
    fun folderChanged(c: Context) {
        synchronized(lock) { list = recover(c); loaded = true }
        save(c); changed()
    }

    private fun save(c: Context) {
        val a = JSONArray(); for (d in list) a.put(d.json())
        runCatching { indexFile(c).writeText(JSONObject().put("folder", LocalMusic.folder(c)?.toString() ?: "").put("albums", a).toString()) }
            .onFailure { Log.w(TAG, "save: ${it.message}") }
    }

    /** The whole albums in the folder's "Mallard Downloads", each from its album.json; their covers copied back. */
    private fun recover(c: Context): List<DownloadAlbum> = runCatching {
        val tree = LocalMusic.folder(c) ?: return emptyList()
        if (!LocalMusic.available(c)) return emptyList()
        val root = DownloadFiles.child(c, tree, DocumentsContract.getTreeDocumentId(tree), Downloads.DIR) ?: return emptyList()
        DownloadFiles.dirs(c, tree, root).mapNotNull { dir ->
            val json = DownloadFiles.child(c, tree, dir, DownloadFiles.ALBUM) ?: return@mapNotNull null
            val a = DownloadFiles.readText(c, tree, json)?.let { runCatching { DownloadAlbum.parse(JSONObject(it)) }.getOrNull() } ?: return@mapNotNull null
            if (!a.whole) return@mapNotNull null
            if (a.hasCover && !artFile(c, a.id).exists()) DownloadFiles.child(c, tree, dir, DownloadFiles.COVER)?.let { cv ->
                DownloadFiles.readBytes(c, tree, cv)?.let { b -> runCatching { artFile(c, a.id).writeBytes(b) } }
            }
            a
        }.distinctBy { it.id }
    }.getOrElse { Log.w(TAG, "recover: ${it.message}"); emptyList() }

    /** Album [id] changed by [f] (null: gone), kept and told. */
    fun update(c: Context, id: String, f: (DownloadAlbum) -> DownloadAlbum?): DownloadAlbum? {
        val out = synchronized(lock) {
            val cur = list.firstOrNull { it.id == id } ?: return null
            val next = f(cur)
            list = if (next == null) list.filter { it.id != id } else list.map { if (it.id == id) next else it }
            next
        }
        save(c); changed()
        return out
    }

    // ------------------------------------------------------------ asked for

    /** Album [a] downloaded (as Settings says: original or Opus); null when on its way, else why not. */
    fun ask(c: Context, a: AlbumSummary): String? {
        Downloads.why(a)?.let { return it }
        if (LocalMusic.folder(c) == null) return Downloads.NO_FOLDER
        if (!writable(c)) return Downloads.NOT_WRITABLE
        val id = Downloads.idOf(a.title, a.subtitle)
        synchronized(lock) {
            val had = list.firstOrNull { it.id == id }
            if (had != null && had.state != Downloads.FAILED) return null
            val d = DownloadAlbum(id, a.offset, a.title, a.subtitle, Store.downloadForm(c), Downloads.QUEUED, addedAt = System.currentTimeMillis(),
                folder = had?.folder, hasCover = had?.hasCover ?: false, tracks = had?.tracks ?: emptyList())
            list = if (had == null) list + d else list.map { if (it.id == id) d.copy(offset = a.offset) else it }
        }
        save(c); changed()
        DownloadService.start(c)
        AppLog.line("DOWNLOAD", "asked: ${a.title} (${Store.downloadForm(c)})")
        return null
    }

    /** Album [id] off the phone: its folder (tracks, cover, album.json) deleted, its tile gone. */
    fun remove(c: Context, id: String) {
        val a = byId(id) ?: return
        update(c, id) { null }
        a.folder?.let { f -> runCatching { DocumentsContract.deleteDocument(c.contentResolver, Uri.parse(f)) }.onFailure { Log.w(TAG, "delete: ${it.message}") } }
        artFile(c, id).delete()
        AppLog.line("DOWNLOAD", "removed: ${a.title}")
    }

    /** What Music on Phone's Forget leaves: nothing listed (the files stay in the folder, found again when it is chosen again). */
    fun forget(c: Context) {
        synchronized(lock) { list = emptyList() }
        runCatching { artDir(c).listFiles()?.forEach { it.delete() } }
        save(c); changed()
    }

    // ------------------------------------------------------------ played

    /** Album [id]'s tracks for the phone's player, in the page's order: its own files, its page's names. */
    fun mediaItems(c: Context, id: String): List<MediaItem> {
        val a = byId(id) ?: return emptyList()
        val v = Downloads.view(a)
        val art = art(c, id)?.let { Uri.fromFile(it) }
        return a.tracks.filter { it.done && it.doc != null }.sortedBy { it.place }.map { t ->
            val tr = v.tracks.getOrNull(t.place)
            val length = tr?.lengthText?.split(':')?.mapNotNull { it.toIntOrNull() }?.fold(0) { s, n -> s * 60 + n }?.toDouble() ?: 0.0
            MediaItem.Builder().setUri(Uri.parse(t.doc)).setMediaId("dl:" + t.doc)
                .setMediaMetadata(MediaMetadata.Builder()
                    .setTitle(tr?.title ?: t.file).setArtist(tr?.sub?.ifEmpty { null } ?: a.artist).setAlbumTitle(a.title)
                    .apply { art?.let { setArtworkUri(it) } }
                    .setExtras(Bundle().apply {
                        putString("album_key", "dl:${a.id}")
                        putString("image_key", if (a.hasCover) "dl-${a.id}" else null)
                        putDouble("duration", length)
                        putString("ext", t.file?.substringAfterLast('.', "") ?: "")
                    }).build())
                .build()
        }
    }
}

/** Android's document calls for the folder Mallard was given (a tree): find, list, make, write, read. */
internal object DownloadFiles {
    const val ALBUM = "album.json"
    const val COVER = "cover.jpg"
    private val COLS = arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE)

    private fun rows(c: Context, tree: Uri, parent: String): List<Triple<String, String, String>> =
        c.contentResolver.query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, parent), COLS, null, null, null)?.use { cur ->
            val out = ArrayList<Triple<String, String, String>>()
            while (cur.moveToNext()) out += Triple(cur.getString(0), cur.getString(1) ?: "", cur.getString(2) ?: "")
            out
        } ?: emptyList()

    fun uri(tree: Uri, doc: String): Uri = DocumentsContract.buildDocumentUriUsingTree(tree, doc)
    fun child(c: Context, tree: Uri, parent: String, name: String): String? = rows(c, tree, parent).firstOrNull { it.second == name }?.first
    fun dirs(c: Context, tree: Uri, parent: String): List<String> = rows(c, tree, parent).filter { it.third == DocumentsContract.Document.MIME_TYPE_DIR }.map { it.first }

    /** The folder [name] in [parent], made when it isn't there. */
    fun dir(c: Context, tree: Uri, parent: String, name: String): String =
        child(c, tree, parent, name) ?: DocumentsContract.createDocument(c.contentResolver, uri(tree, parent), DocumentsContract.Document.MIME_TYPE_DIR, name)
            ?.let { DocumentsContract.getDocumentId(it) } ?: throw java.io.IOException("Couldn't make the folder “$name”")

    /** A new empty file [name] in [parent] (one already there replaced). */
    fun file(c: Context, tree: Uri, parent: String, name: String, mime: String = "application/octet-stream"): Uri {
        child(c, tree, parent, name)?.let { runCatching { DocumentsContract.deleteDocument(c.contentResolver, uri(tree, it)) } }
        return DocumentsContract.createDocument(c.contentResolver, uri(tree, parent), mime, name) ?: throw java.io.IOException("Couldn't save “$name”")
    }

    fun write(c: Context, tree: Uri, parent: String, name: String, bytes: ByteArray, mime: String) {
        val u = file(c, tree, parent, name, mime)
        c.contentResolver.openOutputStream(u, "w")?.use { it.write(bytes) } ?: throw java.io.IOException("Couldn't write “$name”")
    }

    fun readBytes(c: Context, tree: Uri, doc: String): ByteArray? = runCatching { c.contentResolver.openInputStream(uri(tree, doc))?.use { it.readBytes() } }.getOrNull()
    fun readText(c: Context, tree: Uri, doc: String): String? = readBytes(c, tree, doc)?.toString(Charsets.UTF_8)

    /** Music on Phone's folder chosen so Mallard may read it AND save into it (downloads go there). */
    const val GRANT = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
}
