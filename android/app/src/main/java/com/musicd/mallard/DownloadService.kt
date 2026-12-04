package com.musicd.mallard

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.provider.DocumentsContract
import com.musicd.mallard.client.DownloadAlbum
import com.musicd.mallard.client.DownloadTrack
import com.musicd.mallard.client.Downloads
import com.musicd.mallard.client.OwnPlay
import com.musicd.mallard.client.PhoneList
import com.musicd.mallard.client.PhoneStream
import com.musicd.mallard.client.ServerLogin
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * Downloads, fetched (item 172): the albums asked for, one after another, each track one after another, from the plugin as
 * the phone's own player takes them (/api/phone/list says each track's Lyrion id, /api/phone/file sends it: the file itself,
 * or Opus 256 kb/s made at 48 kHz from 24-bit float). Each goes into a ".part" file, kept only when the answer came whole
 * (the plugin cuts a failed one short: PhoneFiles::stream), then named "07 Title.flac"; a track is tried three times. A
 * foreground service (Android's "data sync"), with its progress in a notification, so it carries on behind other apps.
 */
class DownloadService : Service() {
    @Volatile private var running = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        front(notification("Getting ready…", 0, 0))
        if (!running) { running = true; Thread({ loop() }, "downloads").start() }
        return START_NOT_STICKY
    }

    private fun loop() {
        try {
            PhoneDownloads.load(applicationContext)
            while (true) {
                val next = PhoneDownloads.list.firstOrNull { it.state == Downloads.DOWNLOADING } ?: PhoneDownloads.list.firstOrNull { it.state == Downloads.QUEUED } ?: break
                run(next)
            }
        } finally {
            running = false
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
    }

    private class Failure(message: String) : Exception(message)

    private fun run(asked: DownloadAlbum) {
        val c = applicationContext
        val id = asked.id
        fun fail(why: String) {
            PhoneDownloads.update(c, id) { it.copy(state = Downloads.FAILED, error = why) }
            AppLog.line("DOWNLOAD", "failed: ${asked.title}: $why", anomaly = true)
        }
        val client = Store.client(c) ?: return fail("Mallard isn't connected to Lyrion")
        val tree = LocalMusic.folder(c) ?: return fail(Downloads.NO_FOLDER)
        if (!PhoneDownloads.writable(c)) return fail(Downloads.NOT_WRITABLE)
        PhoneDownloads.update(c, id) { it.copy(state = Downloads.DOWNLOADING, error = null) }
        try {
            val page = client.getJson("/api/album?offset=${asked.offset}", 30_000)
            val al = page.getJSONObject("album")
            if (Downloads.idOf(al.optString("title"), al.optString("subtitle")) != id) throw Failure("The album has moved on the server: open it and download it again")
            if (!al.isNull("source") && al.optString("source").isNotEmpty()) throw Failure("Only albums of files on the server can be downloaded")
            val count = page.optJSONArray("tracks")?.length() ?: 0
            val listed = PhoneList.parse(client.post("/api/phone/list",
                OwnPlay.request(Store.deviceId(c), "/api/play", JSONObject().put("offset", asked.offset).put("kind", "play_now")), 60_000))
            val ids = Downloads.ids(count, listed.items) ?: throw Failure("Only albums of files on the server can be downloaded")
            val opus = asked.form == Downloads.OPUS
            val root = DownloadFiles.dir(c, tree, DocumentsContract.getTreeDocumentId(tree), Downloads.DIR)
            val folder = DownloadFiles.dir(c, tree, root, Downloads.folderName(asked.artist, asked.title))
            var cur = PhoneDownloads.update(c, id) { a ->
                val same = a.tracks.map { it.id } == ids && a.form == asked.form
                a.copy(page = page, folder = DownloadFiles.uri(tree, folder).toString(), tracks = if (same) a.tracks else ids.mapIndexed { i, t -> DownloadTrack(i, t) })
            } ?: return
            notify(cur)
            val key = al.optString("image_key").takeIf { !al.isNull("image_key") && it.isNotEmpty() }
            if (!cur.hasCover && key != null) runCatching {
                val bytes = client.bytes(client.imageUrl(key, 1200))
                DownloadFiles.write(c, tree, folder, DownloadFiles.COVER, bytes, "image/jpeg")
                PhoneDownloads.artFile(c, id).writeBytes(bytes)
                cur = PhoneDownloads.update(c, id) { it.copy(hasCover = true) } ?: return
            }.onFailure { AppLog.line("DOWNLOAD", "no cover for ${asked.title}: ${it.message}") }
            val base = client.address.baseUrl
            for (t in cur.tracks) {
                if (t.done) continue
                if (PhoneDownloads.byId(id) == null) return   // removed meanwhile
                val item = listed.items[t.place]
                val sets = listed.items.mapNotNull { it.disc }.distinct().size > 1
                val name = Downloads.stem(item.tracknum ?: (t.place + 1), item.disc.takeIf { sets }, item.title)
                var got: Triple<Uri, Long, String>? = null
                var last: Exception? = null
                for (attempt in 0 until 3) {
                    if (attempt > 0) Thread.sleep(3_000L * attempt)
                    try { got = fetch(base, PhoneStream.filePath(t.id, opus), tree, folder, name, opus); break } catch (e: IOException) { last = e }
                }
                val (uri, size, file) = got ?: throw Failure("Track ${t.place + 1} didn't come: ${last?.message ?: "no answer"}")
                cur = PhoneDownloads.update(c, id) { a -> a.copy(tracks = a.tracks.map { if (it.place == t.place) it.copy(file = file, doc = uri.toString(), size = size, done = true) else it }) } ?: return
                notify(cur)
            }
            val whole = cur.copy(state = Downloads.DONE, error = null)
            DownloadFiles.write(c, tree, folder, DownloadFiles.ALBUM, whole.json().toString().toByteArray(), "application/json")
            PhoneDownloads.update(c, id) { whole }
            AppLog.line("DOWNLOAD", "done: ${asked.title}, ${whole.tracks.size} track(s), ${Downloads.size(whole.bytes)} (${asked.form})")
        } catch (e: Failure) {
            fail(e.message ?: "failed")
        } catch (e: Exception) {
            fail(e.message ?: e.javaClass.simpleName)
        }
    }

    /** One track: fetched into "[name].part", then named [name].<its kind>; its document, size and name, or IOException. */
    private fun fetch(base: String, path: String, tree: Uri, folder: String, name: String, opus: Boolean): Triple<Uri, Long, String> {
        val c = applicationContext
        val url = URL(base + path)
        val conn = url.openConnection() as HttpURLConnection
        conn.connectTimeout = 15_000; conn.readTimeout = 180_000
        ServerLogin.headerFor(url.toString(), base)?.let { conn.setRequestProperty("Authorization", it) }
        com.musicd.mallard.client.ThisPhone.deviceId?.let { conn.setRequestProperty("X-Mallard-Device", it) }
        try {
            if (conn.responseCode != 200) throw IOException("Lyrion answered ${conn.responseCode}")
            val length = conn.contentLengthLong
            val ext = Downloads.extOf(conn.contentType, opus)
            val part = DownloadFiles.file(c, tree, folder, "$name.part")
            var n = 0L
            try {
                c.contentResolver.openOutputStream(part, "w")?.use { out ->
                    conn.inputStream.use { inp ->
                        val buf = ByteArray(256 * 1024)
                        while (true) { val r = inp.read(buf); if (r < 0) break; out.write(buf, 0, r); n += r }
                    }
                } ?: throw IOException("Couldn't write into the folder")
                if (n == 0L || (length >= 0 && n != length)) throw IOException("cut short ($n of $length bytes)")
            } catch (e: IOException) {
                runCatching { DocumentsContract.deleteDocument(c.contentResolver, part) }
                throw e
            }
            val final = "$name.$ext"
            DownloadFiles.child(c, tree, folder, final)?.let { runCatching { DocumentsContract.deleteDocument(c.contentResolver, DownloadFiles.uri(tree, it)) } }
            val named = DocumentsContract.renameDocument(c.contentResolver, part, final) ?: part
            return Triple(named, n, final)
        } finally { conn.disconnect() }
    }

    // ------------------------------------------------------------ the notification

    private fun channel() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Downloads", NotificationManager.IMPORTANCE_LOW))
    }

    private fun notification(text: String, done: Int, of: Int): Notification {
        channel()
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, CHANNEL).setSmallIcon(android.R.drawable.stat_sys_download).setContentTitle("Downloading to this phone")
            .setContentText(text).setOngoing(true).setOnlyAlertOnce(true).setContentIntent(open)
            .apply { if (of > 0) setProgress(of, done, false) else setProgress(0, 0, true) }.build()
    }

    private fun notify(a: DownloadAlbum) {
        val waiting = PhoneDownloads.list.count { it.state == Downloads.QUEUED }
        val text = "${a.title} · ${a.done}/${a.tracks.size}" + if (waiting > 0) " · $waiting more" else ""
        runCatching { getSystemService(NotificationManager::class.java).notify(ID, notification(text, a.done, a.tracks.size)) }
    }

    private fun front(n: Notification) {
        runCatching {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else startForeground(ID, n)
        }.onFailure { AppLog.line("DOWNLOAD", "couldn't come to the front: ${it.message}", anomaly = true) }
    }

    companion object {
        private const val CHANNEL = "downloads"
        private const val ID = 7_172

        /** Start (or wake) the downloads; false when Android won't let it start now. */
        fun start(c: Context): Boolean = runCatching { c.startForegroundService(Intent(c, DownloadService::class.java)); true }
            .getOrElse { AppLog.line("DOWNLOAD", "couldn't start: ${it.message}", anomaly = true); false }
    }
}
