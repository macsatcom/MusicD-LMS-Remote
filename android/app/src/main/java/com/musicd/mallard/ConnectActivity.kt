package com.musicd.mallard

import android.app.Activity
import android.content.Intent
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.musicd.mallard.client.Finder
import com.musicd.mallard.client.ServerAddress
import com.musicd.mallard.client.ServerClient
import java.util.concurrent.Executors

/**
 * Which MusicD Server to use.
 *
 * The port is the one thing a person reliably knows — it is in the address
 * they open the server at — so that is the first box, filled in with the default. The address
 * is optional: leave it empty and the app looks for a server on that port
 * across this phone's network, and connects if it finds exactly one.
 */
class ConnectActivity : Activity() {

    private val main = Handler(Looper.getMainLooper())
    private val work = Executors.newSingleThreadExecutor()

    private lateinit var portBox: EditText
    private lateinit var hostBox: EditText
    private lateinit var status: TextView
    private lateinit var found: LinearLayout
    private lateinit var connect: Button
    // Lyrion's username and password (Mallard in Lyrion behind Lyrion's own password), shown when Lyrion asks for them.
    private lateinit var login: LinearLayout
    private lateinit var userBox: EditText
    private lateinit var passBox: EditText

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        holdUprightOnPhones()
        val dp = resources.displayMetrics.density
        fun px(v: Int) = (v * dp).toInt()

        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(px(24), px(40), px(24), px(24))
        }
        fun label(text: String) = TextView(this).apply {
            this.text = text
            setTextColor(0xFFBFC7CE.toInt())
            textSize = 13f
            setPadding(0, px(18), 0, px(6))
        }

        col.addView(TextView(this).apply {
            text = "Mallard"
            setTextColor(0xFFFFFFFF.toInt())
            textSize = 26f
            typeface = Typeface.DEFAULT_BOLD
        })
        col.addView(TextView(this).apply {
            text = "Connect to Mallard: in Lyrion (Lyrion's own port, 9000 unless you changed it), or the Mallard server " +
                "(port 3390). Leave the address empty and this phone will look for both on your Wi-Fi."
            setTextColor(0xFFBFC7CE.toInt())
            textSize = 15f
            setPadding(0, px(8), 0, 0)
        })

        col.addView(label("Port"))
        portBox = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_NUMBER
            setText(Store.lastPort(this@ConnectActivity).toString())
            setTextColor(0xFFFFFFFF.toInt())
            textSize = 20f
            imeOptions = EditorInfo.IME_ACTION_NEXT
        }
        col.addView(portBox)

        col.addView(label("Address (optional)"))
        hostBox = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            hint = "e.g. 192.168.1.10"
            setHintTextColor(0xFF6B737A.toInt())
            setTextColor(0xFFFFFFFF.toInt())
            textSize = 18f
            imeOptions = EditorInfo.IME_ACTION_GO
            Store.server(this@ConnectActivity)?.let { setText(it.host) }
            setOnEditorActionListener { _, id, _ ->
                if (id == EditorInfo.IME_ACTION_GO) { go(); true } else false
            }
        }
        col.addView(hostBox)

        login = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = if (Store.loginUser(this@ConnectActivity) != null) View.VISIBLE else View.GONE
        }
        login.addView(label("Lyrion's username"))
        userBox = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT
            setTextColor(0xFFFFFFFF.toInt())
            textSize = 18f
            setText(Store.loginUser(this@ConnectActivity).orEmpty())
        }
        login.addView(userBox)
        login.addView(label("Lyrion's password"))
        passBox = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setTextColor(0xFFFFFFFF.toInt())
            textSize = 18f
            setText(Store.loginPassword(this@ConnectActivity).orEmpty())
        }
        login.addView(passBox)
        col.addView(login)

        connect = Button(this).apply {
            text = "Connect"
            setOnClickListener { go() }
        }
        col.addView(connect, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = px(24) })

        status = TextView(this).apply {
            setTextColor(0xFFBFC7CE.toInt())
            textSize = 14f
            setPadding(0, px(16), 0, px(8))
        }
        col.addView(status)

        found = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        col.addView(found)

        val scroll = ScrollView(this).apply {
            setBackgroundColor(0xFF0E1012.toInt())
            isFillViewport = true
            addView(col)
        }
        Insets.pad(scroll)
        setContentView(scroll)
    }

    override fun onDestroy() {
        work.shutdownNow()
        super.onDestroy()
    }

    private fun setBusy(busy: Boolean, message: String) {
        connect.isEnabled = !busy
        status.text = message
    }

    private fun go() {
        val port = try {
            ServerAddress.portOf(portBox.text.toString().ifBlank { ServerAddress.DEFAULT_PORT.toString() })
        } catch (e: IllegalArgumentException) {
            status.text = e.message
            return
        }
        found.removeAllViews()
        // What is in the login boxes goes with every try (none while they are hidden: Lyrion without a password).
        if (login.visibility == View.VISIBLE) com.musicd.mallard.client.ServerLogin.set(userBox.text.toString(), passBox.text.toString())
        else com.musicd.mallard.client.ServerLogin.set(null, null)
        val hostText = hostBox.text.toString().trim()
        if (hostText.isNotEmpty()) {
            val address = try {
                ServerAddress.parse(hostText, port.toString())
            } catch (e: IllegalArgumentException) {
                status.text = e.message
                return
            }
            tryConnect(address)
        } else {
            search(port)
        }
    }

    private fun tryConnect(address: ServerAddress) {
        setBusy(true, "Connecting to $address…")
        work.execute {
            val result = runCatching { ServerClient(address, 4000).health() }
            main.post {
                if (isFinishing) return@post
                result.onSuccess { h ->
                    Store.setServer(this, address)
                    if (login.visibility == View.VISIBLE) Store.setLogin(this, userBox.text.toString(), passBox.text.toString()) else Store.setLogin(this, null, null)
                    setBusy(false, "Connected to " + (if (h.inLyrion) "Mallard in Lyrion" else "the Mallard server") +
                        " — ${h.rooms} players" + (if (h.lms.isNotEmpty()) " on ${h.lms}." else "."))
                    startActivity(Intent(this, MainActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NEW_TASK))
                    finish()
                }.onFailure { e ->
                    if ((e as? ServerClient.ServerException)?.needsLogin == true) {
                        val again = login.visibility == View.VISIBLE
                        login.visibility = View.VISIBLE
                        setBusy(false, if (again) "Lyrion didn't take that username and password. Check them (Lyrion → Settings → Security) and connect again."
                            else "Lyrion asks for its username and password (it has one: Lyrion → Settings → Security). Type them above and connect again.")
                        (if (userBox.text.isEmpty()) userBox else passBox).requestFocus()
                        return@post
                    }
                    setBusy(false, "Couldn't reach Mallard at $address.\n\n" +
                        (e.message ?: e.javaClass.simpleName) +
                        "\n\nCheck the address and port (Lyrion's, with its Mallard plugin, or the Mallard server's), that it is " +
                        "running, and that this phone is on the same network.")
                }
            }
        }
    }

    private fun search(port: Int) {
        val mine = Net.localIpv4()
        if (mine.isEmpty()) {
            status.text = "This phone isn't on a local network. Join your Wi-Fi, or type the server's address."
            return
        }
        // Lyrion's port and the server's both, when either default was asked (item 70: Mallard lives in Lyrion now).
        val ports = ServerAddress.searchPorts(port)
        val portsSaid = ports.joinToString(" and ")
        setBusy(true, "Looking for Mallard on port $portsSaid…")
        work.execute {
            val hosts = mine.take(2).flatMap { runCatching { Finder.candidates(it) }.getOrDefault(emptyList()) }.distinct()
            val where = java.util.concurrent.ConcurrentHashMap<String, Boolean>()   // "host:port" → in Lyrion
            val hits = Finder.find(Finder.targets(hosts, ports), onFound = { t -> main.post { addFound(ServerAddress.parse(t, ""), where[t] == true) } }) { t ->
                runCatching { where[t] = ServerClient(ServerAddress.parse(t, ""), 900).health().inLyrion; true }.getOrDefault(false)
            }
            main.post {
                if (isFinishing) return@post
                when (hits.size) {
                    0 -> setBusy(false, "Nothing answered as Mallard on port $portsSaid. Type its address instead (and if Lyrion has a password, type its address: it asks for it then).")
                    1 -> tryConnect(ServerAddress.parse(hits[0], ""))
                    else -> setBusy(false, "Found Mallard in ${hits.size} places — pick one.")
                }
            }
        }
    }

    private fun addFound(address: ServerAddress, inLyrion: Boolean) {
        if (isFinishing) return
        for (i in 0 until found.childCount) if ((found.getChildAt(i).tag as? String) == address.toString()) return
        found.addView(Button(this).apply {
            tag = address.toString()
            text = "$address — " + (if (inLyrion) "Mallard in Lyrion" else "Mallard server")
            gravity = Gravity.CENTER
            setOnClickListener { tryConnect(address) }
        })
        found.visibility = View.VISIBLE
    }
}
