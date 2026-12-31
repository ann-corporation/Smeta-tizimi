package uz.anncorp.smeta.feature.omborasbob

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.db.OutboxState

/*
 * Tools and equipment of a warehouse: who has what, issue and return (migration 20270303161000, PR #1361). Same route and rules as the site
 * (frontend/src/api/t2-ombor-asbob.ts, lib/ombor-asbob/model.ts): POST /api/ombor-buyruq { amal: asbob_royxat | asbob_kimda | asbob_yoz }.
 * The device gateway (functions/api/mobil/bff.ts MOBIL_OMBOR_AMAL) does not let these actions through yet: the answer is then TARGET_INVALID and
 * the app does not show the section at all ([asbobYopiq]). Nothing here opens it. Balances and rules are the server's; no money. Pure: unit-tested.
 */

const val OMBOR_BUYRUQ = "/api/ombor-buyruq"
const val KIND_OMBOR_ASBOB = "ombor_asbob_v1"

fun isOmborAsbobKind(kind: String) = kind == KIND_OMBOR_ASBOB

/** warehouse.write (storekeeper) or warehouse.receive (foreman) roles; the server checks again. */
fun asbobYozadi(rol: String?): Boolean = rol.orEmpty().trim().lowercase() in setOf("superadmin", "admin", "boss", "omborchi", "prorab")

data class AsbobOmbori(val id: Long, val nomi: String)

data class OmborAsbob(
    val id: Long, val nom: String, val invRaqam: String?, /** true = every piece has its own card; false = counted in pieces */ val donalab: Boolean, val birlik: String,
    val omborda: Int, val qolda: Int, val yaroqsiz: Int, /** calibration date passed: true/false, null = date not entered (unknown) */ val qiyoslashOtgan: Boolean?, val qiyoslashMuddat: String?,
) { val toliqNom get() = if (invRaqam != null) "$nom · № $invRaqam" else nom }

data class AsbobQolda(
    val asbobId: Long, val nom: String, val invRaqam: String?, val birlik: String, val kadrId: Long, val ism: String, val lavozim: String?, val obyektId: Long?, val obyekt: String?,
    val soni: Int, val sana: String?, val muddat: String?, val kechikkan: Int,
) { val toliqNom get() = if (invRaqam != null) "$nom · № $invRaqam" else nom; val kalit get() = "$asbobId:${obyektId ?: ""}" }

data class AsbobXodimi(val kadrId: Long, val ism: String, val lavozim: String?)

/** [jami] may exceed the rows received. [shaxs] false = the server hides who holds what from this person (never «nobody has it»). */
data class AsbobRoyxati(val bugun: String?, val jami: Int, val qatorlar: List<OmborAsbob>)
data class AsbobKimdaRoyxati(val bugun: String?, val shaxs: Boolean, val yashirin: Int, val qatorlar: List<AsbobQolda>, val xodimlar: List<AsbobXodimi>)

private fun id(e: JsonElement?): Long? = e.num()?.takeIf { it > 0 && it == Math.floor(it) }?.toLong()
private fun son(e: JsonElement?): Int = e.num()?.toInt() ?: 0
private fun matn(e: JsonElement?): String? = e.str()?.trim()?.takeIf { it.isNotEmpty() }
private fun ok(o: JsonObject?) = (o?.get("ok") as? JsonPrimitive)?.booleanOrNull == true

fun kontekstBody(): JsonObject = buildJsonObject { put("amal", "kontekst") }
fun royxatBody(companyId: Long, skladId: Long): JsonObject = buildJsonObject {
    put("amal", "asbob_royxat"); put("kompaniya_id", companyId); put("sklad_id", skladId); put("filtr", buildJsonObject { }); put("limit", 500); put("offset", 0)
}
fun kimdaBody(companyId: Long, skladId: Long): JsonObject = buildJsonObject { put("amal", "asbob_kimda"); put("kompaniya_id", companyId); put("sklad_id", skladId) }

/** Warehouses of [companyId]; null = not the expected answer. */
fun parseOmborlar(body: JsonElement?, companyId: Long): List<AsbobOmbori>? {
    val o = body.obj()?.takeIf { ok(it) } ?: return null
    return o["omborlar"].arr()?.mapNotNull { e -> e.obj()?.takeIf { id(it["kompaniya_id"]) == companyId }?.let { AsbobOmbori(id(it["id"]) ?: return@mapNotNull null, matn(it["nomi"]) ?: return@mapNotNull null) } }
}

fun parseAsboblar(body: JsonElement?): AsbobRoyxati? {
    val o = body.obj()?.takeIf { ok(it) } ?: return null
    val l = o["qatorlar"].arr() ?: return null
    return AsbobRoyxati(o["bugun"].str(), o["jami"].num()?.toInt() ?: l.size, l.mapNotNull { e ->
        val a = e.obj() ?: return@mapNotNull null
        val s = a["soni"].obj() ?: return@mapNotNull null
        OmborAsbob(id(a["id"]) ?: return@mapNotNull null, matn(a["nom"]) ?: return@mapNotNull null, matn(a["inv_raqam"]), a["hisob_turi"].str() == "dona", matn(a["birlik"]).orEmpty(),
            son(s["ombor"]), son(s["kadr"]), son(s["yaroqsiz"]), (a["qiyoslash_otgan"] as? JsonPrimitive)?.booleanOrNull, matn(a["qiyoslash_muddat"]))
    })
}

fun parseKimda(body: JsonElement?): AsbobKimdaRoyxati? {
    val o = body.obj()?.takeIf { ok(it) } ?: return null
    val l = o["qatorlar"].arr() ?: return null
    val x = o["xodimlar"].arr() ?: return null
    return AsbobKimdaRoyxati(o["bugun"].str(), (o["shaxs"] as? JsonPrimitive)?.booleanOrNull != false, son(o["yashirin_soni"]), l.mapNotNull { e ->
        val q = e.obj() ?: return@mapNotNull null
        AsbobQolda(id(q["asbob_id"]) ?: return@mapNotNull null, matn(q["nom"]) ?: return@mapNotNull null, matn(q["inv_raqam"]), matn(q["birlik"]).orEmpty(), id(q["kadr_id"]) ?: return@mapNotNull null, matn(q["ism"]).orEmpty(),
            matn(q["lavozim"]), id(q["obyekt_id"]), matn(q["obyekt"]), son(q["soni"]).takeIf { it > 0 } ?: return@mapNotNull null, matn(q["sana"]), matn(q["muddat"]), son(q["kechikkan"]))
    }, x.mapNotNull { e -> e.obj()?.let { AsbobXodimi(id(it["kadr_id"]) ?: return@mapNotNull null, matn(it["ism"]) ?: return@mapNotNull null, matn(it["lavozim"])) } })
}

/** The section cannot be used from this phone: the gateway does not pass the action, the database has no such function yet, or the role has no right. Not a network problem. */
fun asbobYopiq(r: ApiResult): Boolean = !r.networkError && (r.code in setOf("TARGET_INVALID", "AMAL_NOTOGRI", "AMAL_NOMALUM", "MIGRATSIYA_YOQ", "PERMISSION_DENIED", "MODULE_DISABLED") || r.status == 501 || r.status == 403)

/** Whole positive number, as on the site («1,5», «0», «abc» are not). */
fun butunSon(s: String): Int? = s.trim().takeIf { Regex("^[1-9]\\d{0,6}$").matches(it) }?.toInt()?.takeIf { it <= 1_000_000 }

private val SANA = Regex("^\\d{4}-\\d{2}-\\d{2}$")

/** Issue: tools with counts -> person -> object -> return day. */
data class Berish(val soni: Map<Long, String> = emptyMap(), val kadrId: Long? = null, val obyektId: Long? = null, val sana: String = "", val muddat: String = "")

/** null = can be sent, otherwise the site key of what is wrong. [asboblar] must already have the queued issues taken off ([navbatBilan]). */
fun berishSababi(b: Berish, asboblar: List<OmborAsbob>, bugun: String): String? {
    val m = asboblar.associateBy { it.id }
    return when {
        b.soni.isEmpty() -> "Kamida bitta asbobni belgilang."
        b.soni.any { (k, v) -> val a = m[k]; val n = butunSon(v); a == null || n == null || n > a.omborda } -> "Sonini tekshiring: omborda bor sonidan oshmasin."
        b.soni.keys.any { m[it]?.qiyoslashOtgan == true } -> "Qiyoslash muddati o‘tgan asbob berilmaydi."
        b.kadrId == null -> "Xodimni ro‘yxatdan tanlang."
        !SANA.matches(b.sana) || b.sana > bugun -> "Sana noto‘g‘ri yoki kelajakda."
        b.muddat.isNotEmpty() && (!SANA.matches(b.muddat) || b.muddat < b.sana) -> "Qaytarish kuni berilgan kundan oldin bo‘lishi mumkin emas."
        else -> null
    }
}

fun berishYuki(b: Berish): JsonObject = buildJsonObject {
    put("kadr_id", b.kadrId!!); b.obyektId?.let { put("obyekt_id", it) }; put("sana", b.sana); b.muddat.takeIf { it.isNotEmpty() }?.let { put("qaytarish_muddati", it) }
    put("qatorlar", buildJsonArray { b.soni.forEach { (k, v) -> add(buildJsonObject { put("asbob_id", k); put("soni", butunSon(v)!!) }) } })
}

val QAYTARISH_HOLATLARI: Map<String, String> = linkedMapOf("yaroqli" to "Yaroqli", "shikastlangan" to "Shikastlangan", "yoqolgan" to "Yo‘qolgan")

data class QaytarishSatri(val olindi: Boolean, val soni: String, val holat: String = "yaroqli", val sabab: String = "")

fun qaytarishSababi(lotlar: List<AsbobQolda>, tanlov: Map<String, QaytarishSatri>): String? {
    val t = lotlar.mapNotNull { q -> tanlov[q.kalit]?.takeIf { it.olindi }?.let { q to it } }
    return when {
        t.isEmpty() -> "Kamida bitta asbobni belgilang."
        t.any { (q, x) -> butunSon(x.soni).let { it == null || it > q.soni } } -> "Sonini tekshiring: odamda bor sonidan oshmasin."
        t.any { (_, x) -> x.holat !in QAYTARISH_HOLATLARI } -> "Holatini tanlang."
        t.any { (_, x) -> x.holat != "yaroqli" && x.sabab.trim().length < 3 } -> "Nima bo‘lganini yozing (kamida 3 belgi)."
        else -> null
    }
}

fun qaytarishYuki(lotlar: List<AsbobQolda>, tanlov: Map<String, QaytarishSatri>, sana: String): JsonObject = buildJsonObject {
    put("kadr_id", lotlar.first().kadrId); put("sana", sana)
    put("qatorlar", buildJsonArray {
        lotlar.forEach { q ->
            val x = tanlov[q.kalit]?.takeIf { it.olindi } ?: return@forEach
            add(buildJsonObject { put("asbob_id", q.asbobId); put("soni", butunSon(x.soni)!!); q.obyektId?.let { put("obyekt_id", it) }; put("holat", x.holat); x.sabab.trim().takeIf { it.isNotEmpty() }?.let { put("sabab", it.take(500)) } })
        }
    })
}

/** The whole request body = the queue payload; [operationId] is also the queue id, so a replay writes nothing twice. */
fun asbobYozBody(companyId: Long, skladId: Long, harakat: String, yuk: JsonObject, operationId: String): JsonObject = buildJsonObject {
    put("amal", "asbob_yoz"); put("kompaniya_id", companyId); put("sklad_id", skladId); put("harakat", harakat); put("yuk", yuk); put("operation_id", operationId)
}

data class AsbobNavbat(
    val id: String, val skladId: Long, val harakat: String, val kadrId: Long, /** asbob_id, obyekt_id -> count */ val qatorlar: List<Triple<Long, Long?, Int>>, val holat: String, val kod: String?, val sabab: String?,
) {
    val kutmoqda get() = holat == OutboxState.PENDING || holat == OutboxState.PAUSED
    val rad get() = holat == OutboxState.FAILED
}

fun asbobNavbatdan(rowId: String, kind: String, payload: String, holat: String, info: String?, sabab: String?): AsbobNavbat? {
    if (!isOmborAsbobKind(kind)) return null
    val o = runCatching { Json.parseToJsonElement(payload) }.getOrNull().obj() ?: return null
    val y = o["yuk"].obj() ?: return null
    val bosh = id(y["obyekt_id"])
    return AsbobNavbat(rowId, id(o["sklad_id"]) ?: return null, o["harakat"].str() ?: return null, id(y["kadr_id"]) ?: return null,
        y["qatorlar"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { Triple(id(it["asbob_id"]) ?: return@mapNotNull null, id(it["obyekt_id"]) ?: bosh, son(it["soni"])) } },
        holat, info?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull().obj()?.get("kod").str() }, sabab)
}

/**
 * What is really left to hand out: undelivered issues are taken off the warehouse count, so the same drill is not given to two people while the
 * phone has no network. Undelivered returns are NOT added back: until the server accepts them the tool is still on the person.
 */
fun navbatBilan(l: List<OmborAsbob>, navbat: List<AsbobNavbat>): List<OmborAsbob> {
    val band = navbat.filter { it.kutmoqda && it.harakat == "berish" }.flatMap { it.qatorlar }.groupBy { it.first }.mapValues { (_, v) -> v.sumOf { it.third } }
    return if (band.isEmpty()) l else l.map { a -> band[a.id]?.let { a.copy(omborda = maxOf(0, a.omborda - it)) } ?: a }
}

/** What a person can still give back: undelivered returns are taken off, a fully returned line disappears. */
fun qoldaNavbatsiz(l: List<AsbobQolda>, navbat: List<AsbobNavbat>): List<AsbobQolda> {
    val q = navbat.filter { it.kutmoqda && it.harakat == "qaytarish" }.flatMap { n -> n.qatorlar.map { Triple(n.kadrId, it.first, it.second) to it.third } }.groupBy({ it.first }, { it.second }).mapValues { it.value.sum() }
    return if (q.isEmpty()) l else l.mapNotNull { x -> val b = q[Triple(x.kadrId, x.asbobId, x.obyektId)] ?: return@mapNotNull x; x.copy(soni = x.soni - b).takeIf { it.soni > 0 } }
}

/** People who hold something: overdue first, then by name (site: kimdaGuruhla). */
fun odamBoyicha(l: List<AsbobQolda>): List<Pair<AsbobXodimi, List<AsbobQolda>>> =
    l.groupBy { it.kadrId }.map { (k, v) -> AsbobXodimi(k, v.first().ism, v.first().lavozim) to v }.sortedWith(compareByDescending<Pair<AsbobXodimi, List<AsbobQolda>>> { p -> p.second.any { it.kechikkan > 0 } }.thenBy { it.first.ism.lowercase() })

fun asbobQidir(l: List<OmborAsbob>, s: String): List<OmborAsbob> { val q = s.trim(); return if (q.isEmpty()) l else l.filter { it.nom.contains(q, true) || it.invRaqam.orEmpty().contains(q, true) } }

/** Refusal -> site key. null = show the raw reason. */
fun asbobXatoKaliti(kod: String?): String? = when (kod) {
    "OMBORDA_YETMAYDI", "HOLATDA_YETMAYDI" -> "Omborda shuncha yo‘q: boshqa odamga berilgan bo‘lishi mumkin. Ro‘yxatni yangilang."
    "QOLIDA_YETMAYDI" -> "Bu odamda shuncha yo‘q. Ro‘yxatni yangilang."
    "ASBOB_ODAMDA" -> "Asbob hozir odamda. Avval qaytarib oling."
    "ASBOB_YAROQSIZ", "ASBOB_TAMIRDA", "ASBOB_YOQOLGAN", "ASBOB_CHIQARILGAN" -> "Asbob shikastlangan, ta’mirda, yo‘qolgan yoki hisobdan chiqqan: berib bo‘lmaydi."
    "QIYOSLASH_OTGAN" -> "Qiyoslash muddati o‘tgan asbob berilmaydi."
    "KADR_BOSHAGAN" -> "Bu xodim ishdan bo‘shagan, unga asbob berilmaydi."
    "KADR_BEGONA", "KADR_KERAK" -> "Xodimni ro‘yxatdan tanlang."
    "DATE_IN_FUTURE" -> "Sana noto‘g‘ri yoki kelajakda."
    "MUDDAT_NOTOGRI" -> "Qaytarish kuni berilgan kundan oldin bo‘lishi mumkin emas."
    "OBYEKT_BEGONA" -> "Avval obyektni tanlang."
    "ASBOB_TOPILMADI", "ASBOB_BOSHQA_OMBOR", "ASBOB_OMBORI_YOPIQ", "WAREHOUSE_SCOPE_MISMATCH" -> "Bu asbob shu omborda emas. Ro‘yxatni yangilang."
    "SANA_TARTIBI" -> "Bu sanadan keyin boshqa harakat yozilgan. Sanani tekshiring."
    "SABAB_KERAK" -> "Nima bo‘lganini yozing (kamida 3 belgi)."
    "PERMISSION_DENIED" -> "Bu amal uchun ruxsatingiz yo‘q."
    "BOSHQA_ODAM" -> "Buni shu telefonda boshqa odam yozgan. U o‘z nomidan kirib, qayta yuborsin."
    "TARGET_INVALID", "MIGRATSIYA_YOQ" -> "Asboblar hisobi telefon uchun hali ochilmagan."
    else -> null
}
