package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import uz.anncorp.smeta.feature.ombor.fuzzyScore

/*
 * Row-level nakopitelniy (cumulative statement) of an object, READ ONLY. Server contract (frontend/functions/api/hujjat-nazorat.ts):
 * GET /api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=<n>[&davr=YYYY-MM-01][&limit][&offset][&faqat_faol=0|1] -> RPC t2_nakopitelniy_v2.
 * Field names are the website's (frontend/src/api/t2-nakopitelniy.ts NakopitelniyQator / NakopitelniyJami). The page carries `keyingi_offset`
 * (null = last page). Nothing is calculated on the device: qoldiq / jami / foiz come from the server; an unknown value stays null (never 0).
 * Row sums are the plain row sums WITHOUT markup (ustamasiz) and without QQS; only the object total of the estimate has a server markup step
 * (`jami.smeta_nakrutka.itogo4`, ustamali), shown only when the server sends it.
 */

/** One statement row (a node of the estimate tree). Quantities and sums as the server sends them; null = not sent / unknown. */
data class NakopRow(
    val id: Long, val order: Int?, val code: String?, val name: String?, val unit: String?, val kind: String?, val depth: Int?,
    val extra: Boolean, val replacement: Boolean,
    val estQty: Double?, val estSum: Double?, val prevQty: Double?, val prevSum: Double?, val curQty: Double?, val curSum: Double?,
    val totalQty: Double?, val totalSum: Double?, val leftQty: Double?, val leftSum: Double?, val percent: Double?,
) {
    /** `rz` section, `bl` block: headings of the estimate, they carry no quantity of their own. */
    val isHeading: Boolean get() = kind == "rz" || kind == "bl"
}

/** Object totals of the FIRST page (offset 0). Plain (ustamasiz) sums; [estMarkup] is the server's ИТОГО-4 of the estimate (ustamali) when it exists. */
data class NakopTotals(
    val estSum: Double?, val prevSum: Double?, val curSum: Double?, val totalSum: Double?, val leftSum: Double?, val percent: Double?, val estMarkup: Double?,
)

/** A month of the object that has an F-2 act (`davrlar`): [month] is `YYYY-MM`. */
data class NakopPeriod(val month: String, val current: Boolean)

data class NakopPage(
    val rows: List<NakopRow>, val total: Int?, val nextOffset: Int?, val period: String?,
    val totals: NakopTotals?, val periods: List<NakopPeriod>,
    /** Server cache (background compute): the page is an OLD copy being refreshed; [computedAt] is its ISO time. */
    val stale: Boolean = false, val computedAt: String? = null,
    /** Server cache: nothing computed yet (no rows); retry later. */
    val computing: Boolean = false,
)

/** Server page size (the RPC allows up to 5000); the phone reads 2000 rows at a time. */
const val NAKOP_PAGE = 2000
/** Safety stop: 200 pages (same cap as the website). */
const val NAKOP_MAX_PAGES = 200

/** `2026-10` or `2026-10-01` or null -> the `davr` value of the RPC (a full date), or null for "server default". */
fun nakopDavr(period: String?): String? {
    val p = period?.trim().orEmpty()
    return when {
        Regex("^\\d{4}-\\d{2}$").matches(p) -> "$p-01"
        Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(p) -> p
        else -> null
    }
}

/** Only rows with any prior or current activity (the server default, `faqat_faol=1`): keeps a 27 000-row estimate readable on a phone. */
fun nakopPath(objectId: Long, period: String? = null, limit: Int = NAKOP_PAGE, offset: Int = 0, activeOnly: Boolean = true): String = buildString {
    append("/api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=").append(objectId)
    nakopDavr(period)?.let { append("&davr=").append(it) }
    append("&limit=").append(limit.coerceIn(1, 5000))
    if (offset > 0) append("&offset=").append(offset)
    append("&faqat_faol=").append(if (activeOnly) 1 else 0)
}

private fun JsonObject.n(k: String): Double? = this[k].num()?.takeIf { it.isFinite() }

private fun parseRow(o: JsonObject): NakopRow? {
    val id = o["qator_id"].num()?.toLong() ?: return null
    return NakopRow(
        id, o["tartib"].num()?.toInt(), o["kod"].str()?.takeIf { it.isNotBlank() }, o["nom"].str()?.takeIf { it.isNotBlank() },
        o["birlik"].str()?.takeIf { it.isNotBlank() }, o["tur"].str(), o["daraja"].num()?.toInt(),
        (o["qoshimcha"] as? JsonPrimitive)?.booleanOrNull == true, (o["zamena"] as? JsonPrimitive)?.booleanOrNull == true,
        o.n("smeta_hajm"), o.n("smeta_summa"), o.n("oldingi_hajm"), o.n("oldingi_summa"), o.n("joriy_hajm"), o.n("joriy_summa"),
        o.n("jami_hajm"), o.n("jami_summa"), o.n("qoldiq_hajm"), o.n("qoldiq_summa"), o.n("bajarilish_foiz"),
    )
}

private fun parseTotals(o: JsonObject?): NakopTotals? = o?.let {
    NakopTotals(
        it.n("smeta_summa"), it.n("oldingi_summa"), it.n("joriy_tasdiqlangan_summa"), it.n("jami_tasdiqlangan_summa"), it.n("qoldiq_summa"),
        it.n("bajarilish_foiz"), it["smeta_nakrutka"].obj()?.n("itogo4"),
    )
}

/** `{ok:true, qatorlar:[...], keyingi_offset, davr, davrlar:[{oy,joriy}], jami:{...}}` -> a page. Null for `ok:false` or any other shape. */
fun parseNakopPage(body: JsonElement?): NakopPage? {
    val root = body.obj() ?: return null
    if ((root["ok"] as? JsonPrimitive)?.booleanOrNull != true) return null
    if ((root["hisoblanmoqda"] as? JsonPrimitive)?.booleanOrNull == true) return NakopPage(emptyList(), null, null, null, null, emptyList(), computing = true)
    val list = root["qatorlar"].arr() ?: return null
    val periods = root["davrlar"].arr().orEmpty().mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        val m = o["oy"].str()?.take(7)?.takeIf { Regex("^\\d{4}-\\d{2}$").matches(it) } ?: return@mapNotNull null
        NakopPeriod(m, (o["joriy"] as? JsonPrimitive)?.booleanOrNull == true)
    }.distinctBy { it.month }
    return NakopPage(
        list.mapNotNull { parseRow(it.obj() ?: return@mapNotNull null) }, root["qatorlar_jami"].num()?.toInt(),
        root["keyingi_offset"].num()?.toInt(), root["davr"].str(), parseTotals(root["jami"].obj()), periods,
        stale = (root["eskirgan"] as? JsonPrimitive)?.booleanOrNull == true, computedAt = root["hisoblangan_vaqt"].str(),
    )
}

sealed interface NakopLoad {
    data class Ok(val rows: List<NakopRow>, val first: NakopPage) : NakopLoad
    data class Failed(val code: String) : NakopLoad
    /** The server is still computing the statement in the background (nothing to show yet): retry in ~30 s. */
    data object Computing : NakopLoad
}

/** "yangilanmoqda · HH:MM" label of a stale server copy (local time); null time -> just the word. */
fun nakopStaleLabel(computedAt: String?): String {
    val hm = runCatching {
        java.time.OffsetDateTime.parse(computedAt!!).atZoneSameInstant(java.time.ZoneId.systemDefault()).format(java.time.format.DateTimeFormatter.ofPattern("HH:mm"))
    }.getOrNull()
    return if (hm == null) "yangilanmoqda" else "yangilanmoqda · $hm"
}

/**
 * Reads pages until `keyingi_offset` is null. [fetch] returns null when a page could not be read (network / shape): then nothing partial is
 * returned (no silently cut statement). A page that does not move forward, or more than [maxPages] pages, stops with a code.
 */
suspend fun loadAllNakopPages(maxPages: Int = NAKOP_MAX_PAGES, fetch: suspend (offset: Int) -> NakopPage?): NakopLoad {
    val first = fetch(0) ?: return NakopLoad.Failed("PAGE_FAILED")
    if (first.computing) return NakopLoad.Computing
    val rows = ArrayList(first.rows)
    var next = first.nextOffset
    var pages = 1
    while (next != null) {
        if (pages >= maxPages) return NakopLoad.Failed("PAGE_LIMIT")
        val page = fetch(next) ?: return NakopLoad.Failed("PAGE_FAILED")
        if (page.computing) return NakopLoad.Computing
        rows += page.rows
        val n = page.nextOffset
        if (n != null && n <= next) return NakopLoad.Failed("PAGE_STUCK")
        next = n
        pages++
    }
    return NakopLoad.Ok(rows, first)
}

/** Rows whose code or name matches [query] (Latin / Cyrillic / typo tolerant, same matcher as the storekeeper search). Blank query keeps all. */
fun filterNakopRows(rows: List<NakopRow>, query: String): List<NakopRow> {
    if (query.isBlank()) return rows
    return rows.filter { fuzzyScore((it.code.orEmpty() + " " + it.name.orEmpty()), query) != null }
}
