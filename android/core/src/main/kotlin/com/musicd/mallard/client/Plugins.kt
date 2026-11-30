package com.musicd.mallard.client

import org.json.JSONArray
import org.json.JSONObject

/*
 * LMS's plugins as MusicD LMS Remote reads them from LMS's own plugin page (/api/lms/plugins, lib/lmsplugins.js): what is
 * installed, what LMS's repositories offer, updates, and whether a change is waiting for LMS to restart. The server says
 * what each plugin can do ([LmsPlugin.can]); Mallard and the web app (public/lms-plugins.js) only draw it, so the two
 * apps offer the same buttons on the same plugins.
 */

private fun JSONObject.text(k: String): String? = if (!has(k) || isNull(k)) null else optString(k).ifEmpty { null }
private fun JSONArray?.objs(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

/** One plugin: [state] enabled, disabled or available; [can] what may be done to it, in the order the buttons go. */
data class LmsPlugin(
    val name: String, val title: String, val version: String, val desc: String, val error: String?, val creator: String,
    val homepage: String?, val settings: String?, val repo: String?, val imageKey: String?, val imagePath: String?,
    val state: String, val builtIn: Boolean, val update: Boolean, val can: List<String>,
    /** The server's words when a downloaded update or install waits for LMS's restart (LMS lists it nowhere till then). */
    val waiting: String? = null
) {
    /** Whether [q] (already lower-cased and trimmed) finds it: in its title, description, author or name. */
    fun matches(q: String): Boolean = q.isEmpty() || "$title $desc $creator $name".lowercase().contains(q)

    companion object {
        fun parse(j: JSONObject): LmsPlugin {
            val can = j.optJSONArray("can")
            return LmsPlugin(
                j.optString("name"), j.text("title") ?: j.optString("name"), j.optString("version"), j.optString("desc"), j.text("error"),
                j.optString("creator"), j.text("homepage"), j.text("settings"), j.text("repo"), j.text("image_key"), j.text("image_path"),
                j.optString("state"), j.optBoolean("builtIn"), j.optBoolean("update"),
                if (can == null) emptyList() else (0 until can.length()).map { can.optString(it) }.filter { it in ACTIONS }, j.text("waiting"))
        }

        /** The actions the server may name, and their buttons' words. */
        val ACTIONS = linkedMapOf("update" to "Update", "install" to "Install", "remove" to "Remove", "enable" to "Enable", "disable" to "Disable")
        /** The toast while one runs ("Installing Spotty…"). */
        fun doing(action: String): String = when (action) {
            "install" -> "Installing"; "update" -> "Updating"; "remove" -> "Removing"; "enable" -> "Enabling"; "disable" -> "Disabling"; else -> action
        }
    }
}

/**
 * The plugin page as the server reads it. [risk]: LMS's third-party warning hasn't been accepted, so it shows no plugin
 * yet; [restart]: a change waits for LMS to restart.
 */
data class PluginList(
    val risk: Boolean, val restart: Boolean, val enabled: List<LmsPlugin>, val disabled: List<LmsPlugin>, val available: List<LmsPlugin>,
    val updates: Int, val repos: List<String> = emptyList()
) {
    /** The Installed tab's groups, updates first among the active ones (they are what needs doing), filtered by [query]. */
    fun installed(query: String): List<Pair<String, List<LmsPlugin>>> {
        val q = query.trim().lowercase()
        return listOf(
            "Active" to enabled.filter { it.matches(q) }.sortedByDescending { it.update },
            "Inactive" to disabled.filter { it.matches(q) }
        ).filter { it.second.isNotEmpty() }
    }

    /** The Available tab: one group per repository, in the server's order, filtered by [query]. */
    fun availableByRepo(query: String): List<Pair<String, List<LmsPlugin>>> {
        val q = query.trim().lowercase()
        return available.filter { it.matches(q) }.groupBy { it.repo ?: "Other" }.toList()
    }

    /** The Installed tab's name: with the number of updates when there are any. */
    fun installedTab(): String = if (updates > 0) "Installed · $updates update${if (updates == 1) "" else "s"}" else "Installed"

    companion object {
        fun parse(j: JSONObject) = PluginList(
            j.optBoolean("risk"), j.optBoolean("restart"),
            j.optJSONArray("enabled").objs().map(LmsPlugin::parse), j.optJSONArray("disabled").objs().map(LmsPlugin::parse),
            j.optJSONArray("available").objs().map(LmsPlugin::parse), j.optJSONArray("updates")?.length() ?: 0,
            j.optJSONArray("repos").let { a -> if (a == null) emptyList() else (0 until a.length()).map { a.optString(it) }.filter { it.isNotEmpty() } })
    }
}

/**
 * Plugin repositories (owner request: a developer's .xml addresses, to try their plugins): LMS's rule for an address
 * (Slim/Web/Settings/Server/Plugins.pm keeps only ^https?://.*\.xml, trailing non-word characters cut) and the words
 * both apps use, as the web app's Repositories tab (public/lms-plugins.js) says them.
 */
object PluginRepos {
    private val PATTERN = Regex("^https?://\\S*\\.xml", RegexOption.IGNORE_CASE)
    fun trim(url: String): String = url.trim().replace(Regex("\\W*$"), "")
    fun valid(url: String): Boolean = PATTERN.containsMatchIn(trim(url))
    const val TAB = "Repositories"
    const val NOTE = "A repository is a list of plugins LMS can install. Paste a repository's address — the link to its .xml file — and its plugins show under Available."
    const val HINT = "https://…/repo.xml"
    const val NONE = "No repositories added. LMS's own are always there."
    const val BAD = "A repository is the address of its .xml file (http:// or https://, ending .xml)"
    const val ADDED = "Repository added — its plugins show under Available once LMS has read it"
    const val REMOVE = "Remove this repository? Plugins installed from it stay installed."
    // Mallard's own helper plugin (bug-list item 59; the server is its repository): the web page's words too (lms-plugins.js)
    const val HELPER = "Mallard helper"
    /** Its name in LMS (lib/lmshelper.js NAME). */
    const val HELPER_NAME = "MallardHelper"
    const val HELPER_NOTE = "Mallard's own small plugin for LMS: it reads your Qobuz and TIDAL favourites straight from their plugins, so an album's ♥ is always right. Add Mallard's repository, then install Mallard helper under Available."
    const val HELPER_ADD = "Add Mallard's repository"
    const val HELPER_UPDATE = "Update Mallard helper"
    const val HELPER_SERVER = "Add this server's repository"
    /** What the Repositories tab says of the helper (item 62: the version LYRION runs; item 68: an update only when Lyrion
     *  offers one, as its own page lists it), or null (only a button). The web page says the same (lms-plugins.js). */
    fun helperSaid(h: LmsHelper, repos: List<String>): String? = when {
        !h.installed -> if (h.repo != null && h.repo in repos) "Mallard's repository is added — install Mallard helper under Available." else null
        h.waiting -> "The new Mallard helper is downloaded — restart Lyrion to use it."
        h.update -> "Lyrion has Mallard helper ${h.running ?: "installed"}; ${h.offered?.ifEmpty { null } ?: "a newer one"} is ready to install."
        h.behind && !h.added && h.repo != null ->
            "Lyrion has Mallard helper ${h.running}; this server has ${h.version}, which the repository Lyrion uses for it doesn't offer yet. Add this server's repository to get it."
        h.behind -> "Lyrion has Mallard helper ${h.running}; this server has ${h.version}. Lyrion reads its repositories every five minutes — Update shows here once it offers it."
        h.running != null -> "Mallard helper ${h.running} is installed and working."
        else -> "Mallard helper is installed, but it didn't say its version."
    }
    /** The helper row's button: "add" (Mallard's repository), "update" (Lyrion offers one), "server" (this server's
     *  repository, which has the newer one), or null. */
    fun helperDo(h: LmsHelper, repos: List<String>): String? = when {
        !h.installed -> if (h.repo != null && h.repo !in repos) "add" else null
        h.waiting -> null
        h.update -> "update"
        h.behind && !h.added && h.repo != null -> "server"
        else -> null
    }
}

/** Mallard's helper plugin as the server says (/api/lms/helper): its repository's address as LMS can reach it, whether LMS has it. */
data class LmsHelper(val repo: String?, val installed: Boolean, val version: String, val running: String? = null, val update: Boolean = false,
    val offered: String? = null, val behind: Boolean = false, val added: Boolean = false, val waiting: Boolean = false) {
    companion object {
        fun parse(j: JSONObject) = LmsHelper(j.text("repo"), j.optBoolean("installed"), j.optString("version"), j.text("running"), j.optBoolean("update"),
            if (!j.has("offered") || j.isNull("offered")) null else j.optString("offered"), j.optBoolean("behind"), j.optBoolean("added"), j.optBoolean("waiting"))
    }
}

/** Mallard's helper plugin, as the server says. */
fun ServerClient.lmsHelper(): LmsHelper = LmsHelper.parse(getJson("/api/lms/helper", 15_000))

/** LMS's plugin page, read. */
fun ServerClient.plugins(): PluginList = PluginList.parse(getJson("/api/lms/plugins", 30_000))

/** LMS's third-party warning accepted (for a year, as on LMS's page) — only ever on the person's own tap. */
fun ServerClient.acceptPluginRisk(): PluginList = PluginList.parse(post("/api/lms/plugins/accept-risk", JSONObject().put("accept", true), 30_000))

/** One thing done to one plugin, by name; LMS reads its repositories and waits for a download before it answers, so this can take a
 *  minute and more (item 68: given up at one minute, an update that went through read as a failure). */
fun ServerClient.changePlugin(name: String, action: String): PluginList =
    PluginList.parse(post("/api/lms/plugins", JSONObject().put("name", name).put("action", action), 120_000))

/** A repository address added to LMS's list (LMS reads its .xml; the answer comes a moment later, with its plugins). */
fun ServerClient.addPluginRepo(url: String): PluginList = PluginList.parse(post("/api/lms/plugins/repos", JSONObject().put("add", url), 120_000))

/** A repository address taken off LMS's list. */
fun ServerClient.removePluginRepo(url: String): PluginList = PluginList.parse(post("/api/lms/plugins/repos", JSONObject().put("remove", url), 120_000))

/** LMS restarted, to apply plugin changes. */
fun ServerClient.restartLms() { post("/api/lms/restart", JSONObject(), 75_000) }
