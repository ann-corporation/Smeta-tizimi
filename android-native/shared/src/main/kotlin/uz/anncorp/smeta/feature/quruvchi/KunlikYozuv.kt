package uz.anncorp.smeta.feature.quruvchi

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str

/*
 * The prorab's daily report, write side (site: admin/quruvchi/maydon-yozuv.tsx «HisobotShakl», POST /api/sb-yoz `maydon_kunlik_hisobot_v1`).
 * The server gathers attendance, stoppages and material requests itself. The client sends the day's facts; what a phone cannot gather
 * (transport trips, photo count) is carried over from today's earlier report, never invented. The queued entry holds only the intent, so
 * facts that wait in the queue in front of it are already on the server when the report is composed. The same operation_id is replayed on
 * retry, which the server answers with the stored result.
 */
const val KIND_KUNLIK = "maydon_kunlik_hisobot_v1"

fun kunlikNiyat(kompaniyaId: Long, obyektId: Long, sana: String, izoh: String?, operationId: String): JsonObject = buildJsonObject {
    put("amal", KIND_KUNLIK); put("kompaniya_id", kompaniyaId); put("obyekt_id", obyektId); put("sana", sana)
    put("izoh", izoh?.trim()?.takeIf { it.isNotEmpty() }?.take(2000)); put("operation_id", operationId)
}

/** Work rows of the day, one per estimate row (r3, zero dropped), ordered by code then name, like the site's `kunlikBolimlar`. */
fun kunlikFakt(q: List<FaktIsh>): List<JsonObject> = q.groupBy { it.qatorId }.values.mapNotNull { g ->
    val hajm = r3(g.sumOf { it.hajm })
    if (hajm == 0.0) null else g.first() to hajm
}.sortedWith(compareBy({ it.first.kod.orEmpty() }, { it.first.nom })).map { (f, hajm) ->
    buildJsonObject { put("kod", f.kod); put("nom", f.nom); put("birlik", f.birlik); put("hajm", hajm) }
}

private fun qabulmi(body: JsonElement?): Boolean {
    val o = body.obj() ?: return false
    return (o["ok"] as? JsonPrimitive)?.booleanOrNull == true && o["code"].str() == null
}

/** Sends one queued intent. The answer is judged by the outbox: network/5xx are retried, a business rejection becomes 422 with the server code. */
suspend fun kunlikYubor(api: BffApi, niyat: JsonElement): ApiResult {
    val n = niyat.obj() ?: return ApiResult(422, null, "SHAKL")
    val kid = n["kompaniya_id"].num()?.toLong(); val oid = n["obyekt_id"].num()?.toLong()
    val sana = n["sana"].str(); val op = n["operation_id"].str()
    if (kid == null || oid == null || sana == null || op == null) return ApiResult(422, null, "SHAKL")

    var yiqildi: ApiResult? = null
    val kuzatuvchi = object : BffApi by api {
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult =
            api.bff(path, method, body, etag).also { if (!it.ok) yiqildi = it }
    }
    val fakt = faktKuni(kuzatuvchi, oid, sana)
    // An unread fact list is never sent as an empty one.
    if (fakt !is Manba.Bor) return yiqildi ?: ApiResult(422, null, "FAKT_OQILMADI")

    suspend fun ol(bolim: String, filtr: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit): Pair<JsonObject?, ApiResult> {
        val r = api.bff("/api/sb", "POST", buildJsonObject { put("soro", "maydon_ol_v1"); put("kompaniya_id", kid); put("bolim", bolim); putJsonObject("filtr", filtr) })
        val natija = r.body.obj()?.get("natija").obj()
        return natija?.takeIf { r.ok && qabulmi(r.body) && (it["ok"] as? JsonPrimitive)?.booleanOrNull == true } to r
    }
    fun xato(r: ApiResult) = if (r.ok) ApiResult(422, r.body, r.body.obj()?.get("natija").obj()?.get("code").str() ?: "SHAKL") else r

    val (royxat, r1) = ol("hisobotlar") { put("obyekt_id", oid); put("dan", sana); put("gacha", sana) }
    val qatorlar = royxat?.get("qatorlar").arr() ?: return xato(r1)
    val oldingiId = qatorlar.mapNotNull { it.obj() }.filter { it["sana"].str() == sana }
        .maxByOrNull { it["yaratildi"].str().orEmpty() }?.get("id").num()?.toLong()
    var tarkib: JsonObject? = null
    if (oldingiId != null) {
        val (h, r2) = ol("hisobot") { put("id", oldingiId) }
        tarkib = h?.get("hisobot").obj()?.get("tarkib").obj() ?: return xato(r2)
    }

    val r = api.bff("/api/sb-yoz", "POST", buildJsonObject {
        put("amal", KIND_KUNLIK); put("kompaniya_id", kid); put("obyekt_id", oid); put("sana", sana); put("operation_id", op)
        putJsonObject("bolimlar") {
            put("fakt", JsonArray(kunlikFakt(fakt.qatorlar)))
            put("texnika", tarkib?.get("texnika").arr() ?: JsonArray(emptyList()))
            putJsonObject("foto") { put("soni", tarkib?.get("foto_soni") ?: JsonNull) }
            put("izoh", n["izoh"].str() ?: tarkib?.get("izoh").str())
        }
    })
    if (!r.ok || qabulmi(r.body)) return r
    return r.copy(status = 422, code = r.body.obj()?.get("code").str() ?: r.code ?: "XATO")
}

/** Server code -> site message (frontend/src/api/t2-maydon.ts KOD_MATNI). */
fun kunlikXatoKaliti(kod: String?): String {
    val m = kod.orEmpty()
    return when {
        Regex("FUNKSIYA_YOQ|SERVER_YANGILANMAGAN").containsMatchIn(m) -> "Server hali yangilanmagan: bu yozuv bazada yoqilmagan. Administrator migratsiyani qo‘llagach ishlaydi."
        m.contains("DOIRA_YOQ") -> "Bu obyekt sizga biriktirilmagan."
        Regex("PERMISSION_DENIED|RUXSAT|42501|HTTP 403").containsMatchIn(m) -> "Bu amal uchun huquqingiz yo‘q."
        m.contains("SANA_NOTOGRI") -> "Sana noto‘g‘ri: hisobot faqat so‘nggi 62 kun uchun saqlanadi."
        m.contains("FAKT_OQILMADI") -> "Bugungi fakt o‘qilmadi — hisobot yuborilmadi."
        else -> "Saqlanmadi. Qayta urinib ko‘ring."
    }
}
