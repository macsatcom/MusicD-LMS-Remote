package com.musicd.mallard.client

/**
 * A plugin's menus as last drawn (owner, bug-list item 56: "Lots of UI is refreshing repeatedly when returning to
 * screens that don't need to readily refresh"). Back to a plugin's page drew "Loading…", read it again and lost the
 * place it was scrolled to; now it is drawn at once from what it showed (so the list's place comes back with it) and
 * read again behind: a first page that shows the same rows leaves them where they are, only their tokens renewed (the
 * server's engine mints new ones each answer, and they live 30 minutes), and anything else is drawn afresh. A menu is
 * kept 25 minutes, inside those 30.
 */
object AppMenuKeep {
    class Kept(val menu: AppMenu, val rows: List<AppRow>)

    /** Rows asked for a page at a time. */
    const val PAGE = 100

    /**
     * How many rows a page's first read asks for, [shown] rows being on screen: every one of them when the page comes back
     * (item 187) — re-reading only the first [PAGE] kept the rest as they were, so an album added in Qobuz's own app that
     * sorted past row 100 of a favourites list never showed until the app was closed. The web page does the same.
     */
    fun firstRead(shown: Int): Int = maxOf(PAGE, shown)
    private val kept = TimedCache<String, Kept>(capacity = 32, ttlMs = 25 * 60_000L)
    private fun key(token: String, term: String, zone: String) = "$token\u0000$term\u0000$zone"

    /** The menu at [token] (searched for [term]) in room [zone] as last drawn, while its tokens are good. */
    fun get(token: String, term: String, zone: String): Kept? = key(token, term, zone).let { k -> if (kept.fresh(k)) kept.get(k) else null }
    fun put(token: String, term: String, zone: String, menu: AppMenu, rows: List<AppRow>) = kept.put(key(token, term, zone), Kept(menu, rows.toList()))

    /** What a row shows: never its tokens. */
    private fun seen(r: AppRow) = listOf(r.kind, r.title, r.subtitle, r.imageKey, r.imagePath, r.selected)

    /**
     * Whether a first page [fresh] of a menu of [total] rows shows what [shown] shows at its top. More rows shown than the
     * page holds is the same only while the page is part of a longer menu (its later pages, read before, still follow).
     */
    fun sameAsShown(shown: List<AppRow>, fresh: List<AppRow>, total: Int): Boolean {
        if (shown.size < fresh.size || (shown.size > fresh.size && fresh.size >= total)) return false
        return fresh.indices.all { seen(shown[it]) == seen(fresh[it]) }
    }

    /** Page [start] of a menu of [total] rows ([fresh]) put into [rows]: the first leaves rows that show the same where they are. */
    fun merge(rows: MutableList<AppRow>, fresh: List<AppRow>, start: Int, total: Int) {
        if (start > 0) { rows.addAll(fresh); return }
        if (rows.isNotEmpty() && sameAsShown(rows, fresh, total)) { for (i in fresh.indices) if (rows[i] != fresh[i]) rows[i] = fresh[i]; return }
        rows.clear(); rows.addAll(fresh)
    }
}
