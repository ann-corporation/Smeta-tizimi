package uz.anncorp.smeta.feature.m29

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.feature.ombor.formatQty

/*
 * Lines of ONE executed M-29 document (read only; the Windows screen opens it). The document header (t2_m29_hujjat) carries no lines: the lines are the
 * warehouse issues it created, i.e. rows of t2_sklad_harakat with m29_hujjat_id = the document (supabase/migrations/20261106680000_t2_m29_chiqim_v1.sql).
 * "fakt" = the quantity actually issued by the document. "norma" = the F2-based norm of the period; the Windows app does not compute it yet
 * (the web builds it in frontend/src/lib/m29 from approved F2 + estimate norms), so it stays null = unknown. Null is never shown as 0.
 */

/** [norma] is null (unknown) until the norm engine is shared; [fakt] is null when the server row carries no quantity. */
data class M29DocLine(val id: Long, val nomi: String, val birligi: String?, val fakt: Double?, val norma: Double? = null, val cancelled: Boolean = false) {
    /** fakt - norma: positive = overspend, negative = saving. Unknown if either side is unknown. */
    val farq: Double? get() = overspend(norma, fakt)
}

/** fakt - norma; null when either is unknown (an unknown norm is NOT 0, so no overspend can be claimed). */
fun overspend(norma: Double?, fakt: Double?): Double? =
    if (norma == null || fakt == null || norma.isNaN() || fakt.isNaN()) null else fakt - norma

/** Lines of one document of the company (company filter is applied by the server too). */
fun m29LinesBody(companyId: Long, hujjatId: Long): JsonObject = buildJsonObject {
    put("jadval", "t2_sklad_harakat")
    put("filtr", "kompaniya_id=eq.$companyId&m29_hujjat_id=eq.$hujjatId")
    put("ustunlar", "id,nomi,birligi,obyomi,operatsiya,holat")
    put("tartib", "nomi.asc,id.asc")
    put("limit", 3000)
}

/** Only issues (`rasxod`) are lines; a row without a name is skipped, never guessed. Order = material name, as the server sent it. */
fun parseM29DocLines(rows: List<JsonObject>): List<M29DocLine> = rows.mapNotNull { r ->
    if (r["operatsiya"].str()?.lowercase() != "rasxod") return@mapNotNull null
    val nomi = r["nomi"].str()?.trim()?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
    M29DocLine(
        id = r["id"].num()?.toLong() ?: return@mapNotNull null, nomi = nomi, birligi = r["birligi"].str()?.trim()?.takeIf { it.isNotEmpty() },
        fakt = r["obyomi"].num(), cancelled = r["holat"].str()?.lowercase() == "bekor",
    )
}

/** «12,5 t» or «—» when unknown. */
fun m29Qty(v: Double?, birligi: String?): String = if (v == null) "—" else formatQty(v) + birligi?.takeIf { it.isNotBlank() }?.let { " $it" }.orEmpty()

/** Overspend with an explicit sign («+3», «-2,5», «0»); unknown is «—». */
fun m29Diff(v: Double?, birligi: String?): String =
    if (v == null || v.isNaN()) "—" else (if (v > 0) "+" else "") + m29Qty(v, birligi)

/** What the line view says about one line: OVER = fakt above norm, SAVING = below, EQUAL, UNKNOWN (norm or fakt missing). */
enum class M29Verdict { OVER, SAVING, EQUAL, UNKNOWN }

fun verdictOf(d: Double?): M29Verdict = when {
    d == null -> M29Verdict.UNKNOWN
    d > 1e-9 -> M29Verdict.OVER
    d < -1e-9 -> M29Verdict.SAVING
    else -> M29Verdict.EQUAL
}
