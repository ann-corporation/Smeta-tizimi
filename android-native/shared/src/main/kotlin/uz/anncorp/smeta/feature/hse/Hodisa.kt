package uz.anncorp.smeta.feature.hse

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.sha256Hex
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.data.uploadForm
import uz.anncorp.smeta.feature.naryad.toshkentVaqti
import java.util.UUID

/*
 * Hazard reports and incidents on site (site: frontend/src/api/t2-hse-xabar.ts, admin/hr/HseKengaytma.tsx «Hodisalar»; migrations 20270303204000/204200):
 *   read    /api/sb     { soro: hse_xabarlar_v1, kompaniya_id, obyekt_id? }                              hazard reports of the guard and the workers
 *   answer  /api/sb-yoz { amal: hse_xabar_yoz_v1, yozuv_id, xabar_amal: korildi|bartaraf }                 only who the server says may (yopa_oladi)
 *   write   /api/sb-yoz { amal: hse_hodisa_yoz_v1, hodisa } or hse_xabar_yoz_v1 xabar_amal=hodisa          the incident itself (document.write)
 *   photo   /api/mobil/yukla (turi hse_hodisa_surat) -> /api/sb-yoz { amal: hse_hodisa_foto_v1, hodisa_id, hujjat_id }
 * An incident with its photos is ONE queue entry: the steps are resumable (progress is saved in the entry), so a lost connection between them never
 * creates a second incident and never loses the photo. Nothing is computed or guessed here. Pure: unit-tested.
 */

const val KIND_XAVF_JAVOB = "hse_xabar_yoz_v1"
const val KIND_HODISA = "hse_hodisa_surat_v1"
const val HODISA_SURAT_TURI = "hse_hodisa_surat"

fun isHodisaKind(kind: String) = kind == KIND_XAVF_JAVOB || kind == KIND_HODISA

/** document.write roles that work on an object (server: t2_role_permissions_v2); the server is the authority. */
fun hodisaYozadi(rol: String?): Boolean = rol.orEmpty().trim().lowercase() in setOf("superadmin", "admin", "boss", "prorab", "pto", "bosh_muhandis", "mehnat_muhofaza")

data class XavfXabari(
    val yozuvId: Long, val obyektId: Long, val obyekt: String, val vaqt: String, val matn: String, val foto: Boolean, /** null = hidden from this person */ val kim: String?,
    val holat: String, val hodisaRaqam: String?, val izoh: String?,
) { val ochiq get() = holat == "yangi" || holat == "korildi" }

data class XavfRoyxat(val yopaOladi: Boolean, val ochiqSoni: Int, val xabarlar: List<XavfXabari>)

private val HOLATLAR = setOf("yangi", "korildi", "bartaraf", "hodisa")
private fun id(e: JsonElement?): Long? = e.num()?.takeIf { it > 0 && it == Math.floor(it) }?.toLong()
private fun matn(e: JsonElement?): String? = e.str()?.trim()?.takeIf { it.isNotEmpty() }

fun xavfBody(companyId: Long, obyektId: Long?): JsonObject = buildJsonObject { put("soro", "hse_xabarlar_v1"); put("kompaniya_id", companyId); obyektId?.let { put("obyekt_id", it) } }

/** null = not the expected answer. Rows without an id, time or a known state are skipped, never shown half-read. */
fun parseXavf(body: JsonElement?): XavfRoyxat? {
    val o = body.obj() ?: return null
    if ((o["ok"] as? JsonPrimitive)?.booleanOrNull != true) return null
    val n = o["natija"].obj() ?: return null
    if ((n["ok"] as? JsonPrimitive)?.booleanOrNull != true) return null
    val l = n["xabarlar"].arr() ?: return null
    return XavfRoyxat((n["yopa_oladi"] as? JsonPrimitive)?.booleanOrNull == true, n["ochiq_soni"].num()?.toInt() ?: 0, l.mapNotNull { e ->
        val x = e.obj() ?: return@mapNotNull null
        XavfXabari(id(x["yozuv_id"]) ?: return@mapNotNull null, id(x["obyekt_id"]) ?: return@mapNotNull null, matn(x["obyekt"]).orEmpty(), matn(x["vaqt"]) ?: return@mapNotNull null, matn(x["matn"]).orEmpty(),
            (x["foto"] as? JsonPrimitive)?.booleanOrNull == true, matn(x["kim"]), x["holat"].str()?.takeIf { it in HOLATLAR } ?: return@mapNotNull null, matn(x["hodisa_raqam"]), matn(x["izoh"]))
    })
}

/** Why the list was not read: the refusal may be the endpoint's or the function's own. */
fun xavfKodi(r: ApiResult): String? = r.code ?: r.body.obj()?.let { it["code"].str() ?: it["natija"].obj()?.get("code").str() }

/** null = can be sent; otherwise the site key of what is missing. «Fixed» needs a short explanation (server: 3..500). */
fun javobSababi(amal: String, izoh: String): String? = if (amal == "bartaraf" && izoh.trim().length < 3) "Sababni yozing (kamida 3 belgi)." else null

fun javobPayload(companyId: Long, yozuvId: Long, amal: String, izoh: String?, operationId: String): JsonObject = buildJsonObject {
    put("amal", KIND_XAVF_JAVOB); put("kompaniya_id", companyId); put("yozuv_id", yozuvId); put("xabar_amal", amal)
    put("izoh", izoh?.trim()?.takeIf { it.isNotEmpty() }?.take(500)); put("operation_id", operationId)
}

/** Kinds of an incident (server `turi`), least to most serious, with the site's key. */
val HODISA_TURLARI: Map<String, String> = linkedMapOf("yaqin_xavf" to "Xavfli holat (jarohatsiz)", "mikrotravma" to "Mikrojarohat", "baxtsiz" to "Baxtsiz hodisa")

/** What happened (server `hodisa_turi`; site HODISA_VIDLARI, same order). A unit test compares the codes with the site catalogue. */
val HODISA_VIDLARI: Map<String, String> = linkedMapOf(
    "yiqilish_balandlik" to "Balandlikdan yiqilish", "yiqilish_tekis" to "Tekislikda yiqilish, sirpanish", "buyum_tushishi" to "Buyum, yuk tushishi", "konstruksiya_qulashi" to "Konstruksiya qulashi",
    "tuproq_qulashi" to "Tuproq qulashi", "mexanizm" to "Harakatlanuvchi mexanizm qismlari", "transport" to "Transport hodisasi", "elektr" to "Elektr toki urishi", "harorat" to "Yuqori / past harorat, kuyish",
    "kimyoviy" to "Zararli moddalar ta’siri", "yongin_portlash" to "Yong‘in, portlash", "zorriqish" to "Jismoniy zo‘riqish", "boshqa" to "Boshqa",
)

data class HodisaForma(
    val turi: String = "yaqin_xavf", val sana: String = "", val soat: String = "", val joy: String = "", val vid: String = "", val tavsif: String = "",
    /** One person per line: «name, position, injury». Required for an accident. */ val jabrlanuvchilar: String = "",
)

private val SOAT = Regex("^([01]\\d|2[0-3]):[0-5]\\d$")
private fun odamQatorlari(s: String): List<List<String>> = s.lines().map { it.trim() }.filter { it.length >= 2 }.take(20).map { l -> l.split(',').map { it.trim() } }

/** Same checks and texts as the site form; null = can be sent. */
fun hodisaSababi(f: HodisaForma, obyektId: Long?, bugun: String): String? = when {
    obyektId == null -> "Avval obyektni tanlang."
    !Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(f.sana) || f.sana > bugun -> "Hodisa sanasi bugundan keyin bo‘lishi mumkin emas."
    f.soat.isNotEmpty() && !SOAT.matches(f.soat) -> "Vaqt SS:DD ko‘rinishida bo‘lsin."
    f.joy.trim().length < 2 -> "Hodisa joyini yozing."
    f.vid !in HODISA_VIDLARI -> "Hodisa turini tanlang."
    f.turi == "baxtsiz" && odamQatorlari(f.jabrlanuvchilar).none { it[0].length >= 2 } -> "Baxtsiz hodisada jabrlanuvchini kiriting."
    else -> null
}

/** The incident as the server takes it. The severity, causes and commission are the engineer's work on the site: they are not sent, not guessed. */
fun hodisaYuki(f: HodisaForma, obyektId: Long): JsonObject = buildJsonObject {
    put("obyekt_id", obyektId); put("turi", f.turi); put("sana", f.sana); put("soat", f.soat.takeIf { it.isNotEmpty() }); put("joy", f.joy.trim().take(300)); put("hodisa_turi", f.vid)
    put("tavsif", f.tavsif.trim().takeIf { it.isNotEmpty() }?.take(4000))
    // People are only sent for a kind that has injured people: a half-typed name of a near miss is not stored about anyone.
    put("jabrlanuvchilar", if (f.turi == "yaqin_xavf") JsonArray(emptyList()) else buildJsonArray {
        odamQatorlari(f.jabrlanuvchilar).filter { it[0].length >= 2 }.forEach { q ->
            add(buildJsonObject { put("ism", q[0].take(120)); q.getOrNull(1)?.takeIf { it.isNotEmpty() }?.let { put("lavozim", it.take(120)) }; q.drop(2).joinToString(", ").takeIf { it.isNotEmpty() }?.let { put("tashxis", it.take(300)) } })
        }
    })
    put("holat", "tergov")
}

/** One photo of the incident; [hujjatId] is filled after the upload, [ulandi] after it is linked to the incident. */
data class HodisaSurati(val fayl: String, val sha256: String, val uploadOp: String, val ulashOp: String, val hujjatId: Long? = null, val ulandi: Boolean = false)

/** The unfinished form, kept on the phone after every change: opening the camera may close the app on a weak phone. */
data class HodisaQoralama(/** operation id of the incident, fixed when the form opens: however often «Save» reaches the queue, it is one incident */ val op: String, val obyektId: Long? = null, val yozuvId: Long? = null, val forma: HodisaForma = HodisaForma(), val suratlar: List<HodisaSurati> = emptyList()) {
    fun toJson(): JsonObject = buildJsonObject {
        put("op", op); obyektId?.let { put("obyekt_id", it) }; yozuvId?.let { put("yozuv_id", it) }
        put("turi", forma.turi); put("sana", forma.sana); put("soat", forma.soat); put("joy", forma.joy); put("vid", forma.vid); put("tavsif", forma.tavsif); put("odamlar", forma.jabrlanuvchilar)
        put("suratlar", buildJsonArray { suratlar.forEach { add(suratJson(it)) } })
    }
}

fun parseQoralama(s: String?): HodisaQoralama? {
    val o = s?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull() }.obj() ?: return null
    fun m(k: String) = o[k].str().orEmpty()
    return HodisaQoralama(o["op"].str() ?: return null, id(o["obyekt_id"]), id(o["yozuv_id"]), HodisaForma(m("turi").takeIf { it in HODISA_TURLARI } ?: "yaqin_xavf", m("sana"), m("soat"), m("joy"), m("vid"), m("tavsif"), m("odamlar")), o["suratlar"].arr().orEmpty().mapNotNull(::suratOqi))
}

/** Opens the form from a hazard report: place and text are carried over, the day is the day of the report (Tashkent). Kind and type stay the engineer's choice. */
fun xabardanQoralama(x: XavfXabari, op: String): HodisaQoralama {
    val v = Regex("^(\\d{2})\\.(\\d{2})\\.(\\d{4}) (\\d{2}:\\d{2})$").find(toshkentVaqti(x.vaqt))?.groupValues
    return HodisaQoralama(op, x.obyektId, x.yozuvId, HodisaForma(sana = v?.let { "${it[3]}-${it[2]}-${it[1]}" }.orEmpty(), soat = v?.get(4).orEmpty(), tavsif = x.matn))
}

private fun suratJson(s: HodisaSurati): JsonObject = buildJsonObject { put("fayl", s.fayl); put("sha256", s.sha256); put("upload_op", s.uploadOp); put("ulash_op", s.ulashOp); s.hujjatId?.let { put("hujjat_id", it) }; put("ulandi", s.ulandi) }
private fun suratOqi(e: JsonElement): HodisaSurati? {
    val s = e.obj() ?: return null
    return HodisaSurati(s["fayl"].str() ?: return null, s["sha256"].str() ?: return null, s["upload_op"].str() ?: return null, s["ulash_op"].str() ?: return null, id(s["hujjat_id"]), (s["ulandi"] as? JsonPrimitive)?.booleanOrNull == true)
}

/** An entry of this section on the phone: an incident (with its report, when opened from one) or an answer to a report. */
data class HodisaNavbat(val id: String, val kind: String, val yozuvId: Long?, val holat: String, val kod: String?, val suratSoni: Int, /** raw last error */ val xato: String? = null)

fun hodisaNavbatdan(rowId: String, kind: String, payload: String, holat: String, info: String?, xato: String?): HodisaNavbat? {
    if (!isHodisaKind(kind)) return null
    val o = runCatching { Json.parseToJsonElement(payload) }.getOrNull().obj() ?: return null
    val kod = info?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull().obj()?.get("kod").str() } ?: xato
    return HodisaNavbat(rowId, kind, id(o["yozuv_id"]), holat, kod, o["suratlar"].arr()?.size ?: 0, xato)
}

/** The whole queue entry. [yozuvId]: the incident is opened from this hazard report (report and incident are then closed in one server step). */
data class HodisaIshi(val companyId: Long, val obyektId: Long, val yozuvId: Long?, val hodisa: JsonObject, val suratlar: List<HodisaSurati>, val hodisaId: Long? = null) {
    fun toJson(): JsonObject = buildJsonObject {
        put("kompaniya_id", companyId); put("obyekt_id", obyektId); yozuvId?.let { put("yozuv_id", it) }; put("hodisa", hodisa); hodisaId?.let { put("hodisa_id", it) }
        put("suratlar", buildJsonArray { suratlar.forEach { add(suratJson(it)) } })
    }
}

fun parseHodisaIshi(payload: String): HodisaIshi? {
    val o = runCatching { Json.parseToJsonElement(payload) }.getOrNull().obj() ?: return null
    val rasmlar = o["suratlar"].arr().orEmpty().map { suratOqi(it) ?: return null }
    return HodisaIshi(id(o["kompaniya_id"]) ?: return null, id(o["obyekt_id"]) ?: return null, id(o["yozuv_id"]), o["hodisa"].obj() ?: return null, rasmlar, id(o["hodisa_id"]))
}

fun yangiSurat(fayl: String, sha256: String, newId: () -> String = { UUID.randomUUID().toString() }) = HodisaSurati(fayl, sha256, newId(), newId())

const val HODISA_SURAT_MAX = 5

private fun xato(status: Int, kod: String) = ApiResult(status, buildJsonObject { put("ok", false); put("code", kod); put("error", kod) }, kod)

/** sb-yoz answers 200 also for a refusal: such an answer (or one without an id we need) becomes a visible rejection with the server's code. */
private fun radmi(r: ApiResult): ApiResult? {
    if (!r.ok) return r
    val o = r.body.obj() ?: return xato(502, "BAD_SHAPE")
    val kod = o["code"].str()
    return if ((o["ok"] as? JsonPrimitive)?.booleanOrNull == true && kod == null) null else r.copy(status = 422, code = kod ?: o["error"].str() ?: "XATO")
}

/**
 * Sends one incident with its photos, continuing where the last attempt stopped. [operationId] is the entry id = the incident's operation id.
 * [saqla] stores the progress after every step; [ochir] removes a local file only after the server has the photo linked.
 */
suspend fun hodisaYubor(api: BffApi, operationId: String, payload: String, oqi: (String) -> ByteArray?, ochir: (String) -> Unit, saqla: suspend (String) -> Unit): ApiResult {
    var ish = parseHodisaIshi(payload) ?: return xato(422, "BAD_PAYLOAD")
    if (ish.hodisaId == null) {
        val y = ish.yozuvId
        val r = api.bff("/api/sb-yoz", "POST", buildJsonObject {
            put("kompaniya_id", ish.companyId); put("operation_id", operationId); put("hodisa", ish.hodisa)
            if (y != null) { put("amal", "hse_xabar_yoz_v1"); put("yozuv_id", y); put("xabar_amal", "hodisa"); put("izoh", JsonNull) }
            else { put("amal", "hse_hodisa_yoz_v1"); put("id", JsonNull); put("kutilgan_versiya", JsonNull) }
        })
        radmi(r)?.let { return it }
        ish = ish.copy(hodisaId = id(r.body.obj()?.get("id")) ?: return xato(502, "BAD_SHAPE")); saqla(ish.toJson().toString())
    }
    ish.suratlar.indices.forEach { i ->
        suspend fun qoy(s: HodisaSurati) { ish = ish.copy(suratlar = ish.suratlar.mapIndexed { k, x -> if (k == i) s else x }); saqla(ish.toJson().toString()) }
        val s = ish.suratlar[i]
        if (s.ulandi) return@forEach
        if (s.hujjatId == null) {
            val b = oqi(s.fayl) ?: return xato(422, "FILE_MISSING")
            if (sha256Hex(b) != s.sha256) return xato(422, "FILE_CORRUPT")
            val r = api.upload(ish.companyId, ish.obyektId, uploadForm(ish.companyId, ish.obyektId, HODISA_SURAT_TURI, s.uploadOp, "hodisa-${s.uploadOp.take(8)}.jpg", b))
            if (!r.ok) return r
            if ((r.body.obj()?.get("ok") as? JsonPrimitive)?.booleanOrNull == false) return r
            qoy(s.copy(hujjatId = id(r.body.obj()?.get("document_id")) ?: return xato(502, "BAD_SHAPE")))
        }
        val r = api.bff("/api/sb-yoz", "POST", buildJsonObject {
            put("amal", "hse_hodisa_foto_v1"); put("kompaniya_id", ish.companyId); put("hodisa_id", ish.hodisaId!!); put("hujjat_id", ish.suratlar[i].hujjatId!!); put("operation_id", s.ulashOp)
        })
        radmi(r)?.let { return it }
        qoy(ish.suratlar[i].copy(ulandi = true)); ochir(s.fayl)
    }
    return ApiResult(200, buildJsonObject { put("ok", true) })
}

/** Answer to a hazard report or a signature: a refusal inside a 200 becomes a visible rejection with the server's code. */
fun sbYozNatijasi(r: ApiResult): ApiResult = radmi(r) ?: r

/** Local files of an entry the person removes from the queue. */
fun hodisaFayllari(kind: String, payload: String): List<String> = if (kind == KIND_HODISA) parseHodisaIshi(payload)?.suratlar?.filter { !it.ulandi }?.map { it.fayl }.orEmpty() else emptyList()

/** Server code -> the site's key (hseXato in t2-hse.ts); null = show the raw reason. */
fun hodisaXatoKaliti(kod: String?): String? {
    val m = kod.orEmpty()
    fun bor(vararg k: String) = k.any { m.contains(it) }
    return when {
        bor("PERMISSION_DENIED", "42501") -> "Bu amal uchun ruxsatingiz yo‘q."
        bor("OBYEKT_DOIRA", "OBYEKT_YOQ") -> "Bu obyekt sizga biriktirilmagan."
        bor("XABAR_YOPILGAN") -> "Bu xabar allaqachon yopilgan yoki hodisa ochilgan — ro‘yxatni yangilang."
        bor("XABAR_YOQ", "XABAR_TUZATILGAN") -> "Xabar topilmadi yoki yuborgan odam uni qaytarib olgan."
        bor("JABRLANUVCHI_KERAK", "ODAMLAR_NOTOGRI") -> "Baxtsiz hodisada jabrlanuvchini kiriting."
        bor("BOSHQA_ODAM") -> "Buni shu telefonda boshqa odam yozgan. U o‘z nomidan kirib, qayta yuborsin."
        bor("SABAB_KERAK") -> "Sababni yozing (kamida 3 belgi)."
        bor("FILE_MISSING", "FILE_CORRUPT") -> "Hodisa yozildi, lekin surat telefonda topilmadi. Suratni saytda qo‘shing."
        else -> null
    }
}
