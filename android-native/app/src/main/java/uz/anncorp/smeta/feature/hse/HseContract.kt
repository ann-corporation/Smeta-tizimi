package uz.anncorp.smeta.feature.hse

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.db.OutboxState
import java.time.LocalDate
import java.time.format.DateTimeParseException
import java.util.UUID

/*
 * Mehnat muhofazasi (охрана труда) — instruktaj sign-off on site. Same server calls as the web section `frontend/src/admin/hr/HrMehnat.tsx`
 * (client `frontend/src/api/t2-hse.ts`, rules `frontend/src/lib/hse/hisob.ts`):
 *   read  POST /api/sb      { soro: "hr_hse_royxat_v1", kompaniya_id, obyekt_id? }  -> { ok, natija: { obyektlar, odamlar, yozuvlar } }
 *   write POST /api/sb-yoz  { amal: "hse_instruktaj_yoz_v1", kompaniya_id, obyekt_id, tur, sana, instruktor, mavzu, kadr_ids, operation_id }
 * Both paths are already on the mobile gateway (no new server function). Nothing is invented: a person without a record is «no data», not
 * «overdue»; the repeat period has NO default (the company enters it), so without it no deadline is computed. Pure (no Android): unit-tested.
 * Texts are the site's own Uzbek keys (translated by `SiteI18n` from the shared site-i18n resources).
 */

const val HSE_SORO = "hr_hse_royxat_v1"
const val HSE_YOZ_AMAL = "hse_instruktaj_yoz_v1"

/** Outbox kind of a queued instruktaj write. The row id IS the server operation_id; the payload is the whole sb-yoz body. */
const val KIND_HSE = "hse_instruktaj_v1"

fun isHseKind(kind: String) = kind == KIND_HSE

/** Server values, in the site's order, with the site's Uzbek label key (`INSTRUKTAJ_NOMI`). */
val INSTRUKTAJ_TURLARI: List<String> = listOf("kirish", "birlamchi", "takroriy", "rejadan_tashqari", "maqsadli")
val INSTRUKTAJ_NOMI: Map<String, String> = linkedMapOf(
    "kirish" to "Kirish instruktaji", "birlamchi" to "Ish joyida birlamchi", "takroriy" to "Takroriy",
    "rejadan_tashqari" to "Rejadan tashqari", "maqsadli" to "Maqsadli",
)

enum class HseHolat(val kalit: String) {
    YOQ("Ma’lumot yo‘q"), DAVR_YOQ("Muddat hisoblanmaydi: davr kiritilmagan"), OTGAN("Muddati o‘tgan"), YAQIN("Yaqinda tugaydi"), JOYIDA("Muddati bor"),
}

data class HseObyekt(val id: Long, val nom: String)
data class HseOdam(val kadrId: Long, val ism: String, val lavozim: String?, val dan: String?, val gacha: String?)
data class HseYozuv(val id: Long, val kadrId: Long, val obyektId: Long, val tur: String, val sana: String, val instruktor: String, val mavzu: String?, val bekor: Boolean)

/** [odamlar]/[yozuvlar] are null when no object was asked for (the list of objects only). */
data class HseRoyxat(val obyektlar: List<HseObyekt>, val odamlar: List<HseOdam>?, val yozuvlar: List<HseYozuv>?)

private val ISO = Regex("^\\d{4}-\\d{2}-\\d{2}$")

/** A real calendar date in yyyy-MM-dd (31 Feb is not). Same as the site's `isoMi`. */
fun isoMi(s: String?): Boolean = s != null && ISO.matches(s) && try { LocalDate.parse(s); true } catch (_: DateTimeParseException) { false }

private fun id(e: JsonElement?): Long? = e.num()?.let { if (it == Math.floor(it) && it > 0 && it < 9.0e15) it.toLong() else null }
    ?: e.str()?.trim()?.toLongOrNull()?.takeIf { it > 0 }
private fun matn(e: JsonElement?): String? = e.str()?.trim()?.takeIf { it.isNotEmpty() }

/**
 * Checks the read answer at the boundary (`hseJavobniTekshir`). Null = not the expected shape (never read a list of an unchecked answer):
 * `obyektlar` must be an array; when an object was asked for, `odamlar` and `yozuvlar` must be arrays too. Bad rows are skipped.
 */
fun parseHse(body: JsonElement?, obyektTanlangan: Boolean): HseRoyxat? {
    val o = body.obj() ?: return null
    if ((o["ok"] as? JsonPrimitive)?.booleanOrNull != true) return null
    val n = o["natija"].obj() ?: return null
    val ob = n["obyektlar"].arr() ?: return null
    val obyektlar = ob.mapNotNull { e -> val x = e.obj() ?: return@mapNotNull null; HseObyekt(id(x["id"]) ?: return@mapNotNull null, matn(x["nom"]) ?: return@mapNotNull null) }
    if (!obyektTanlangan) return HseRoyxat(obyektlar, null, null)
    val od = n["odamlar"].arr() ?: return null
    val yz = n["yozuvlar"].arr() ?: return null
    val odamlar = od.mapNotNull { e ->
        val x = e.obj() ?: return@mapNotNull null
        HseOdam(id(x["kadr_id"]) ?: return@mapNotNull null, matn(x["ism"]) ?: return@mapNotNull null, matn(x["lavozim"]),
            x["dan"].str()?.takeIf(::isoMi), x["gacha"].str()?.takeIf(::isoMi))
    }
    val yozuvlar = yz.mapNotNull { e ->
        val x = e.obj() ?: return@mapNotNull null
        val tur = x["tur"].str()?.takeIf { it in INSTRUKTAJ_TURLARI } ?: return@mapNotNull null
        val sana = x["sana"].str()?.takeIf(::isoMi) ?: return@mapNotNull null
        HseYozuv(id(x["id"]) ?: return@mapNotNull null, id(x["kadr_id"]) ?: return@mapNotNull null, id(x["obyekt_id"]) ?: return@mapNotNull null,
            tur, sana, matn(x["instruktor"]).orEmpty(), matn(x["mavzu"]), (x["bekor"] as? JsonPrimitive)?.booleanOrNull == true)
    }
    return HseRoyxat(obyektlar, odamlar, yozuvlar)
}

/** The server error text of a failed read (for [hseQollanmagan]). */
fun hseXatoMatni(body: JsonElement?): String? = body.obj()?.get("error").str()

private val QOLLANMAGAN = Regex("PGRST202|42883|Could not find the function|function [\\w.]*hse_\\w+(\\([^)]*\\))? does not exist|noma['‘’]?lum so['‘’]?rov|unknown query|ruxsat etilmagan so['‘’]?rov", RegexOption.IGNORE_CASE)

/** The HSE migration is not applied on this server yet (same patterns as the site's `hseQollanmagan`): the screen says so instead of failing silently. */
fun hseQollanmagan(xato: String?): Boolean = !xato.isNullOrBlank() && QOLLANMAGAN.containsMatchIn(xato)

/** yyyy-MM-dd + months; the day is clipped to the month end (31 Jan + 1 = 28/29 Feb). Same as the site's `oyQosh`. */
fun oyQosh(iso: String, oy: Int): String? = if (!isoMi(iso) || oy < 0 || oy > 120) null else LocalDate.parse(iso).plusMonths(oy.toLong()).toString()
fun kunQosh(iso: String, kun: Int): String? = if (!isoMi(iso)) null else LocalDate.parse(iso).plusDays(kun.toLong()).toString()

data class OdamHolati(val holat: HseHolat, val asos: HseYozuv?, val keyingi: String?, val kirishBor: Boolean, val oxirgi: HseYozuv?)

const val YAQIN_KUN = 14

private fun kattaroq(a: HseYozuv, b: HseYozuv) = if (a.sana == b.sana) (if (a.id > b.id) a else b) else if (a.sana > b.sana) a else b

/** Port of the site's `odamHolati`: repeat deadline from the last primary/repeat record; cancelled records do not count. */
fun odamHolati(kadrId: Long, yozuvlar: List<HseYozuv>, bugun: String, davrOy: Int?): OdamHolati {
    val o = yozuvlar.filter { it.kadrId == kadrId && !it.bekor && isoMi(it.sana) }
    val asos = o.filter { it.tur == "birlamchi" || it.tur == "takroriy" }.reduceOrNull(::kattaroq)
    val kirishBor = o.any { it.tur == "kirish" }
    val oxirgi = o.reduceOrNull(::kattaroq)
    if (asos == null) return OdamHolati(HseHolat.YOQ, null, null, kirishBor, oxirgi)
    if (davrOy == null || davrOy < 1) return OdamHolati(HseHolat.DAVR_YOQ, asos, null, kirishBor, oxirgi)
    val keyingi = oyQosh(asos.sana, davrOy) ?: return OdamHolati(HseHolat.DAVR_YOQ, asos, null, kirishBor, oxirgi)
    if (keyingi < bugun) return OdamHolati(HseHolat.OTGAN, asos, keyingi, kirishBor, oxirgi)
    val chegara = kunQosh(bugun, YAQIN_KUN)
    return OdamHolati(if (chegara != null && keyingi <= chegara) HseHolat.YAQIN else HseHolat.JOYIDA, asos, keyingi, kirishBor, oxirgi)
}

/** Assignment period overlaps [dan]..[gacha]; a missing bound is open. Same as `davrdaMi`. */
fun davrdaMi(o: HseOdam, dan: String, gacha: String): Boolean = !(isoMi(o.dan) && o.dan!! > gacha) && !(isoMi(o.gacha) && o.gacha!! < dan)

/** People whose repeat briefing is overdue or due within 14 days (the «select those due» button). */
fun kerakIdlar(odamlar: List<HseOdam>, yozuvlar: List<HseYozuv>, bugun: String, davrOy: Int?): Set<Long> =
    odamlar.filter { odamHolati(it.kadrId, yozuvlar, bugun, davrOy).holat.let { h -> h == HseHolat.OTGAN || h == HseHolat.YAQIN } }.map { it.kadrId }.toSet()

/** Repeat period field: blank or an integer 1..60; anything else = not entered. */
fun davrOyOqi(v: String?): Int? = v?.trim()?.toIntOrNull()?.takeIf { it in 1..60 }

/** Why «Instruktaj o‘tkazildi» cannot be sent yet (site key), null = can send. Same checks and order as the site's `sabab()`. */
fun yozishSababi(qollanmagan: Boolean, obyektId: Long?, tanlangan: Set<Long>, instruktor: String, sana: String, bugun: String): String? = when {
    qollanmagan -> "Mehnat muhofazasi bazasi hali yoqilmagan (migratsiya qo‘llanmagan) — instruktajni hozircha saqlab bo‘lmaydi."
    obyektId == null -> "Avval obyektni tanlang."
    tanlangan.isEmpty() -> "Kamida bitta xodimni belgilang."
    instruktor.trim().length < 2 -> "Instruktaj o‘tkazgan odamning ismini yozing."
    !isoMi(sana) || sana > bugun -> "Instruktaj sanasi kelajakda bo‘lishi mumkin emas."
    else -> null
}

fun royxatBody(kompaniyaId: Long, obyektId: Long?): JsonObject = buildJsonObject {
    put("soro", HSE_SORO); put("kompaniya_id", kompaniyaId); if (obyektId != null) put("obyekt_id", obyektId)
}

/** A fresh write always gets a fresh operation id (one press = one group record), exactly like the site's `yangiOperationId()`. */
fun yangiOperationId(): String = UUID.randomUUID().toString()

fun yozBody(kompaniyaId: Long, obyektId: Long, tur: String, sana: String, instruktor: String, mavzu: String?, kadrIds: List<Long>, operationId: String): JsonObject = buildJsonObject {
    put("amal", HSE_YOZ_AMAL); put("kompaniya_id", kompaniyaId); put("obyekt_id", obyektId); put("tur", tur); put("sana", sana)
    put("instruktor", instruktor.trim()); put("mavzu", mavzu?.trim()?.takeIf { it.isNotEmpty() })
    putJsonArray("kadr_ids") { kadrIds.distinct().forEach { add(JsonPrimitive(it)) } }
    put("operation_id", operationId)
}

/** Server code of a business rejection (`{ok:false, code|error}` or the site's `ok && code != null` case), null when accepted. */
fun hseRadKodi(body: JsonElement?): String? {
    val o = body.obj() ?: return "BAD_SHAPE"
    val ok = (o["ok"] as? JsonPrimitive)?.booleanOrNull
    val code = o["code"].str()
    return when {
        ok == true && code == null -> null
        code != null -> code
        else -> o["error"].str() ?: "XATO"
    }
}

/**
 * sb-yoz answers 200 even for a business rejection. The outbox judges by HTTP status, so a rejection becomes a 422 carrying the server code
 * (a visible FAILED entry, never a silent «sent»). Network / auth / 5xx pass through untouched, so they are retried.
 */
fun hseNatijasi(r: ApiResult): ApiResult {
    if (!r.ok) return r
    val kod = hseRadKodi(r.body) ?: return r
    return r.copy(status = 422, code = kod)
}

/** Server code / error text -> site key of the message (`hseXato`). Unknown -> the generic site key. */
fun hseXatoKaliti(kod: String?): String {
    val m = kod.orEmpty()
    return when {
        Regex("PERMISSION_DENIED|42501").containsMatchIn(m) -> "Bu amal uchun ruxsatingiz yo‘q."
        m.contains("SANA_KELAJAK") -> "Instruktaj sanasi kelajakda bo‘lishi mumkin emas."
        m.contains("KADR_OBYEKTDA_EMAS") -> "Tanlangan xodimlardan biri bu obyektga biriktirilmagan."
        m.contains("INSTRUKTOR_KERAK") -> "Instruktaj o‘tkazgan odamning ismini yozing."
        Regex("KADR_YOQ|KADRLAR_KERAK").containsMatchIn(m) -> "Kamida bitta xodim tanlang."
        hseQollanmagan(m) -> "Mehnat muhofazasi bazasi hali yoqilmagan (migratsiya qo‘llanmagan) — instruktajni hozircha saqlab bo‘lmaydi."
        else -> "Rad etildi"
    }
}

/** One queued instruktaj write as the screen sees it (outbox row of kind [KIND_HSE]). */
data class HseNavbat(val id: String, val obyektId: Long, val kadrIds: Set<Long>, val tur: String, val sana: String, val holat: String, val xato: String?) {
    val yuborilmagan: Boolean get() = holat == OutboxState.PENDING || holat == OutboxState.PAUSED
    val radEtilgan: Boolean get() = holat == OutboxState.FAILED
}

fun hseNavbatdan(id: String, kind: String, payloadJson: String, holat: String, lastError: String?): HseNavbat? {
    if (!isHseKind(kind)) return null
    val o = runCatching { kotlinx.serialization.json.Json.parseToJsonElement(payloadJson).obj() }.getOrNull() ?: return null
    val ids = o["kadr_ids"].arr()?.mapNotNull { id(it) }?.toSet() ?: return null
    return HseNavbat(id, id(o["obyekt_id"]) ?: return null, ids, o["tur"].str().orEmpty(), o["sana"].str().orEmpty(), holat, lastError)
}

/** Every site key the HSE screen shows (the unit test checks each has a Russian and English translation in site-i18n). */
val HSE_KALITLARI: List<String> = INSTRUKTAJ_NOMI.values + HseHolat.entries.map { it.kalit } + listOf(
    "Mehnat muhofazasi", "Obyekt", "Obyektni tanlang", "Xodimlar", "Instruktaj kerak", "Instruktaj o‘tkazildi", "Turi", "Sana",
    "Instruktaj o‘tkazgan (F.I.Sh.)", "Mavzu / instruksiya (ixtiyoriy)", "Instruktaj yozildi", "Instruktaj yozuvi yo‘q", "lavozim kiritilmagan",
    "Bu obyektga biriktirilgan xodim topilmadi. Xodimni «Xodimlar» bo‘limida obyektga biriktiring.", "Muddati kelganlarni belgilash",
    "Hammasini belgilash", "Belgini olib tashlash", "Takroriy instruktaj davri (oy)", "Korxona qoidangiz bo‘yicha kiriting; tizim o‘zi taxmin qilmaydi.",
    "kiritilmagan", "Avval obyektni tanlang.", "Kamida bitta xodimni belgilang.", "Instruktaj o‘tkazgan odamning ismini yozing.",
    "Instruktaj sanasi kelajakda bo‘lishi mumkin emas.", "Bu amal uchun ruxsatingiz yo‘q.", "Tanlangan xodimlardan biri bu obyektga biriktirilmagan.",
    "Kamida bitta xodim tanlang.", "Mehnat muhofazasi bazasi hali yoqilmagan (migratsiya qo‘llanmagan) — instruktajni hozircha saqlab bo‘lmaydi.",
    "Rad etildi", "Navbatda", "Yuborilmoqda…", "Qayta yuborish", "Bekor qilish", "Bugun", "Oflayn", "Yangilash",
    "Internet yo‘q. Saqlab qo‘yildi — ulanganda o‘zi yuboriladi.", "Internet yo‘q va ro‘yxat saqlanmagan. Avval internetda bir marta oching.",
)
