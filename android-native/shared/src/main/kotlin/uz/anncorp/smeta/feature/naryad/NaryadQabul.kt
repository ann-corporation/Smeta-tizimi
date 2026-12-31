package uz.anncorp.smeta.feature.naryad

import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.feature.maydon.sbJadval
import uz.anncorp.smeta.feature.maydon.sbQatorlar
import java.math.BigDecimal
import java.math.MathContext

/*
 * Foreman's acceptance of a work order (site admin/sahifalar/Naryad.tsx `onQabul` -> api/t2-naryad.ts `naryadQabul`): first the current fact of
 * every row is read (t2_qator_holat), then `/api/sb-yoz naryad_yoz_v1` with naryad_amal=qabul. The server stamps who accepted and computes the
 * fact difference itself; nothing is added to the fact here. Online only: a queued acceptance would carry a stale current fact.
 */

const val AMAL_NARYAD_QABUL = "naryad_yoz_v1"

/** smeta.write roles (server permission-policy); the server is the authority. */
fun canAcceptNaryad(role: String?): Boolean = role.orEmpty().trim().lowercase() in setOf("superadmin", "admin", "boss", "prorab", "pto")

/** States the server accepts from; "bajarildi" is the one that is waiting for the foreman. */
fun acceptable(holat: String): Boolean = holat == "berildi" || holat == "bajarildi"

/** Prefill in the worker's unit: what was reported, else the plan. Plain text without grouping, comma decimal. */
fun acceptPrefill(l: NaryadLine): String = BigDecimal.valueOf(l.bajarilgan ?: l.hajm).stripTrailingZeros().toPlainString().replace('.', ',')

/** Zero is a valid accepted volume (nothing accepted); negative, blank and non-numbers are not. */
fun acceptVolume(s: String): BigDecimal? {
    val t = s.filterNot { it.isWhitespace() || it == ' ' || it == ' ' }.replace(',', '.')
    if (!Regex("^(\\d+(\\.\\d{1,6})?|\\.\\d{1,6})$").matches(t)) return null
    return BigDecimal(if (t.startsWith(".")) "0$t" else t)
}

/** What the field means for this row: the untouched prefill is the reported volume with all its digits, anything typed goes through [acceptVolume]. */
fun acceptValue(l: NaryadLine, s: String): BigDecimal? = if (s == acceptPrefill(l)) BigDecimal.valueOf(l.bajarilgan ?: l.hajm).takeIf { it.signum() >= 0 } else acceptVolume(s)

/** Volumes go in the estimate unit (worker volume x koef, 8 significant digits like the web). Unknown current fact stays null. */
fun acceptPayload(companyId: Long, naryadId: Long, versiya: Int, lines: List<Pair<NaryadLine, BigDecimal>>, faktHozir: Map<Long, Double?>, operationId: String): JsonObject = buildJsonObject {
    put("amal", AMAL_NARYAD_QABUL); put("kompaniya_id", companyId); put("naryad_amal", "qabul"); put("naryad_id", naryadId)
    put("kutilgan_versiya", versiya); put("operation_id", operationId)
    put("yuk", buildJsonObject {
        put("qatorlar", buildJsonArray {
            lines.forEach { (l, q) ->
                add(buildJsonObject {
                    put("id", l.id)
                    // Untouched row: the signed volume may have more digits than the field can hold, so the server takes its own reported volume.
                    if (l.bajarilgan == null || BigDecimal.valueOf(l.bajarilgan).compareTo(q) != 0) put("qabul_hajm", q.multiply(BigDecimal.valueOf(l.koef)).round(MathContext(8)).toDouble())
                    val f = l.qatorId?.let { faktHozir[it] }
                    put("fakt_hozir", if (f == null) JsonNull else JsonPrimitive(f))
                })
            }
        })
    })
}

/** null = accepted; otherwise a server code, "NETWORK" or "HTTP n". */
fun acceptCode(r: ApiResult): String? {
    if (r.networkError) return "NETWORK"
    val o = r.body.obj()
    val inner = o?.get("natija").obj() ?: o
    val ok = r.ok && o != null && (o["ok"] as? JsonPrimitive)?.booleanOrNull != false && (inner?.get("ok") as? JsonPrimitive)?.booleanOrNull != false
    return if (ok) null else inner?.get("code").str() ?: o?.get("code").str() ?: r.code ?: "HTTP ${r.status}"
}

/** [code] null = done. [faktNomalum]: the current fact could not be read, the server used the fact from the day the order was given. */
data class QabulNatija(val code: String?, val faktNomalum: Boolean)

class NaryadQabul(private val api: BffApi) {
    /** Current fact per estimate row; null = not readable (never guessed). */
    suspend fun faktHozir(obyektId: Long, qatorIds: List<Long>): Map<Long, Double?>? {
        val ids = qatorIds.filter { it > 0 }.distinct().take(200)
        if (ids.isEmpty()) return emptyMap()
        val r = api.bff("/api/sb", "POST", sbJadval("t2_qator_holat", "obyekt_id=eq.$obyektId&qator_id=in.(${ids.joinToString(",")})", "qator_id,fakt_hajm,smeta_hajm", 1000))
        val rows = sbQatorlar(r.body) ?: return null
        return rows.mapNotNull { x -> x["qator_id"].num()?.toLong()?.let { it to x["fakt_hajm"].num() } }.toMap()
    }

    suspend fun qabul(companyId: Long, d: NaryadDetail, hajm: Map<Long, BigDecimal>, operationId: String): QabulNatija {
        val lines = d.lines.map { l -> l to (hajm[l.id] ?: return QabulNatija("NARYAD_HAJM_NOTOGRI", false)) }
        val f = faktHozir(d.obyektId, d.lines.mapNotNull { it.qatorId })
        val r = api.bff("/api/sb-yoz", "POST", acceptPayload(companyId, d.id, d.versiya, lines, f.orEmpty(), operationId))
        return QabulNatija(acceptCode(r), f == null)
    }
}

/** One operation id per (order, version, volumes): a repeat of the same tap after a lost answer never accepts twice. */
class QabulOp(private val newId: () -> String) {
    private var key: String? = null; private var id: String? = null
    fun idFor(naryadId: Long, versiya: Int, hajm: Map<Long, BigDecimal>): String {
        val k = "$naryadId|$versiya|" + hajm.entries.sortedBy { it.key }.joinToString(";") { "${it.key}=${it.value.stripTrailingZeros().toPlainString()}" }
        if (key != k) { key = k; id = newId() }
        return id!!
    }
}
