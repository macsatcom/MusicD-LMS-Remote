package com.musicd.mallard

import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.util.Log
import android.widget.Toast
import androidx.compose.runtime.mutableStateOf
import com.musicd.mallard.client.Failure
import com.musicd.mallard.client.MallardRelease
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.security.MessageDigest
import java.net.URL
import java.util.concurrent.Executors

/**
 * Mallard keeps itself up to date: it reads the `mallard.json` CI publishes beside each APK (core's [MallardRelease]
 * says which releases, and what is newer), offers a newer build on Home and in Settings → System, and Update Now hands
 * the APK to ANDROID'S OWN DOWNLOAD SERVICE (owner, 1 Dec, "method b"): it downloads with its progress notification into
 * Mallard's own downloads folder, ONE copy (the last download is removed first), its SHA-256 is checked against the
 * manifest's, and Android's "downloaded" notification installs it with one tap, over the top (the same signing key every
 * time, so nothing is uninstalled and the app's settings stay). The browser is the fallback when the service won't.
 *
 * THE APP NEVER INSTALLS AN APK ITSELF (no REQUEST_INSTALL_PACKAGES, no download-and-launch-the-installer). Mallard
 * 0.2.0-t32 to t41 did, as Mandarin's and Rouen's apps do, and Google Play Protect blocked every one of them as a
 * "Harmful app", even signed with the owner's private key: a new, sideloaded app with no install history that fetches
 * and installs APKs is the pattern its dropper model blocks, where Mandarin's years of installs vouch for it. Opened from
 * Android's own download notification, the install is the download service's, scanned as any download is.
 */
object AppUpdate {
    private const val TAG = "AppUpdate"
    private const val CHECK_EVERY_MS = 60L * 60 * 1000

    private val work = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var lookedAt = 0L
    @Volatile private var looking = false

    /** The newest Mallard as last looked up (null: not looked, couldn't, or none published). */
    val latest = mutableStateOf<MallardRelease?>(null)

    /** Whether [latest] is newer than this build. */
    fun available(): Boolean = latest.value?.newerThan(BuildConfig.VERSION_CODE) == true

    /** Look for a newer build (at most once an hour unless [force]); [done] on the main thread with whether it could. */
    fun lookup(force: Boolean, done: (Boolean) -> Unit = {}) {
        val now = System.currentTimeMillis()
        if (looking || (!force && lookedAt > 0 && now - lookedAt < CHECK_EVERY_MS)) { main.post { done(true) }; return }
        looking = true
        work.execute {
            val found = MallardRelease.tagsFor(BuildConfig.VERSION_NAME).map { tag ->
                runCatching { read(MallardRelease.manifestUrl(tag)) }.onFailure { Log.i(TAG, "no manifest on $tag: ${it.message}") }
            }
            val ok = found.any { it.isSuccess }
            val newest = MallardRelease.newest(found.map { it.getOrNull() })
            main.post {
                if (ok) { latest.value = newest; lookedAt = System.currentTimeMillis() }
                looking = false
                done(ok)
            }
        }
    }

    /** [a] closed or destroyed (the phone turned while it downloaded): no dialog, no installer, from it. */
    private fun gone(a: Activity) = a.isFinishing || a.isDestroyed

    /** Update Now: the newer build downloaded by Android's download service, installed from its notification. */
    fun installNow(activity: Activity) {
        if (gone(activity)) return
        val r = latest.value
        if (r != null && r.newerThan(BuildConfig.VERSION_CODE)) { download(activity, r); return }
        lookup(true) { ok ->
            if (gone(activity)) return@lookup
            val n = latest.value
            if (n != null && n.newerThan(BuildConfig.VERSION_CODE)) download(activity, n)
            else toast(activity, if (!ok) "Couldn't reach GitHub to look for an update" else "Mallard App is up to date (v${BuildConfig.VERSION_NAME})")
        }
    }

    private const val PREFS = "app_update"
    private const val KEY_ID = "download_id"
    private const val APK_TYPE = "application/vnd.android.package-archive"

    /**
     * [r]'s APK through DownloadManager into the SHARED Downloads folder (owner, 2 Dec: t450 saved it in Mallard's own
     * folder, which neither Android's Downloads nor its installer can open — tapping the notification only dismissed it),
     * one copy, checked when done; before Android 10 (writing there needs a permission) or if the service refuses, the browser.
     */
    private fun download(activity: Activity, r: MallardRelease) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return openInBrowser(activity, r)
        val dm = activity.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return openInBrowser(activity, r)
        val prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.getLong(KEY_ID, -1L).takeIf { it >= 0 }?.let { runCatching { dm.remove(it) } }   // one copy: the last one goes, file and all
        val dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
        dir?.listFiles { f -> f.name.startsWith("mallard") && f.name.endsWith(".apk") }?.forEach { it.delete() }   // and t450's, left in Mallard's own folder
        val name = "mallard-${r.version}.apk"
        val id = runCatching {
            dm.enqueue(DownloadManager.Request(Uri.parse(r.url))
                .setTitle("Mallard App ${r.version}")
                .setDescription("Tap when it has downloaded to install it")
                .setMimeType(APK_TYPE)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name))
        }.getOrElse { Log.w(TAG, "download service refused: ${it.message}"); return openInBrowser(activity, r) }
        prefs.edit().putLong(KEY_ID, id).apply()
        watch(activity.applicationContext, dm, id, r)
        toast(activity, "Downloading Mallard App ${r.version} — tap Android's notification when it's done to install it")
    }

    /** When [id] is done: a file whose SHA-256 isn't the manifest's is removed (never installed); a failure says so. */
    private fun watch(app: Context, dm: DownloadManager, id: Long, r: MallardRelease) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                if (i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L) != id) return
                runCatching { app.unregisterReceiver(this) }
                val status = dm.query(DownloadManager.Query().setFilterById(id)).use { cur ->
                    if (!cur.moveToFirst()) return
                    cur.getInt(cur.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                }
                if (status != DownloadManager.STATUS_SUCCESSFUL) { toast(app, "Mallard App ${r.version} didn't download — try Update Now again"); return }
                if (r.sha256.isEmpty()) { ready(r); return }
                work.execute {
                    // read through the download service (a shared folder's file isn't Mallard's to open by its path)
                    val ok = runCatching { sha256(ParcelFileDescriptor.AutoCloseInputStream(dm.openDownloadedFile(id))) == r.sha256.lowercase() }.getOrDefault(false)
                    main.post { if (ok) ready(r) else { runCatching { dm.remove(id) }; toast(app, "The download of Mallard App ${r.version} didn't check out, so it was removed — try again") } }
                }
            }
        }
        androidx.core.content.ContextCompat.registerReceiver(app, receiver, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
            androidx.core.content.ContextCompat.RECEIVER_EXPORTED)   // the download service's broadcast
    }

    /** The download that checked out and waits to be shown, and the screen Mallard is on (resumed/paused). */
    private var waiting: MallardRelease? = null
    private var front: java.lang.ref.WeakReference<Activity>? = null

    /**
     * The download is ready: Android's Downloads comes up IN FRONT of Mallard with the file at the top (owner, 2 Dec: the
     * browser's download used to open in front; the notification alone left the owner hunting in Files). A tap there
     * installs it — Android's Downloads/Files app is the installer's source, NEVER Mallard (no REQUEST_INSTALL_PACKAGES:
     * Play Protect). Mallard not on screen: shown when it next is.
     */
    private fun ready(r: MallardRelease) { waiting = r; front?.get()?.let { show(it) } }

    /** MainActivity.onResume / onPause. */
    fun resumed(a: Activity) { front = java.lang.ref.WeakReference(a); show(a) }
    fun paused() { front = null }

    private fun show(a: Activity) {
        val r = waiting ?: return
        if (gone(a)) return
        waiting = null
        runCatching { a.startActivity(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            .onSuccess { toast(a, "Mallard App ${r.version} has downloaded — tap mallard-${r.version}.apk to install it") }
            .onFailure { toast(a, "Mallard App ${r.version} has downloaded — tap Android's notification to install it") }
    }

    private fun sha256(stream: java.io.InputStream): String {
        val md = MessageDigest.getInstance("SHA-256")
        stream.use { input -> val buf = ByteArray(64 * 1024); while (true) { val n = input.read(buf); if (n < 0) break; md.update(buf, 0, n) } }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    private fun openInBrowser(activity: Activity, r: MallardRelease) {
        runCatching { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(r.url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            .onSuccess { toast(activity, "Downloading Mallard App ${r.version} — open it when it's done to install") }
            .onFailure { toast(activity, "Couldn't open the browser: " + Failure.said(it, "no answer")) }
    }

    /** A release's manifest; a release with none yet (no stable Mallard published) is no release, not a failure. */
    private fun read(url: String): MallardRelease? {
        val c = open(url)
        try {
            if (c.responseCode == 404) return null
            if (c.responseCode != 200) throw IOException("HTTP ${c.responseCode}")
            return MallardRelease.parse(JSONObject(c.inputStream.bufferedReader().readText()))
        } finally {
            c.disconnect()
        }
    }

    /** GitHub answers releases/download with a redirect to its file host, which HttpURLConnection follows (https → https). */
    private fun open(url: String, readTimeout: Int = 15_000): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 10_000
            this.readTimeout = readTimeout
            instanceFollowRedirects = true
            useCaches = false
            setRequestProperty("User-Agent", "Mallard/${BuildConfig.VERSION_NAME}")
        }

    private fun toast(c: Context, s: String) = Toast.makeText(c, s, Toast.LENGTH_LONG).show()
}
