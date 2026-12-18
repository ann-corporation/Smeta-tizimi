package uz.anncorp.qurai.ui.kadr

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.XATO_UMUMIY
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str
import kotlin.math.roundToLong

/*
 * «Kadrlar» - Tabel, KPI paneli, Jarima va bonus, Ish haqi of the site's HR page (frontend/src/admin/hr/HrTabelKalendar.tsx, HrPul.tsx, api/t2-hr.ts)
 * as ONE implementation for Windows and Android. Nothing here is a new endpoint: reads are /api/sb `hr_xodimlar_v1` | `hr_oy_v1` | `hr_kpi_v1`, writes are
 * /api/sb-yoz `hr_tabel_saqla_v1` | `hr_tuzatma_saqla_v1` | `hr_tuzatma_qaror_v1` | `hr_oylik_v1` with the SAME bodies the site sends.
 *
 * The payroll / KPI arithmetic is the SERVER's (SQL `_t2_hr_hisob_v1`): this file never computes a wage, a KPI ball, a tax or a net amount. A value the server did not
 * send (or hid) is null = unknown, shown as a dash, never 0. What native sends is input only: tabel marks, a bonus/fine entry, a decision, a "calculate/confirm/revert" command.
 * Step-up (STEP_UP_KERAK) is handled by the app's ApiClient inside [KTransport]; online only, nothing is queued.
 */

// ---------------------------------------------------------------- models

data class KadrXodim(val kadrId: Long, val ism: String, val lavozim: String?, val rol: String?, val grafik: Int, val hrBor: Boolean)
data class KadrObyekt(val id: Long, val nom: String)
/** KPI scheme (F2 bonus) as stored; the percent is the company's setting, not a computed value. */
data class KadrSxema(val id: Long, val nom: String, val f2Foiz: Double?, val f2Baza: String, val f2Rejim: String, val faol: Boolean)
/** Withholding rates (null = not entered: the server then keeps tax / net unknown). */
data class KadrSozlama(val ndflFoiz: Double?, val inpsFoiz: Double?, val kunSoat: Double)
data class KadrXodimlar(
    val xodimlar: List<KadrXodim>, val obyektlar: List<KadrObyekt>, val sxemalar: List<KadrSxema> = emptyList(), val sozlama: KadrSozlama? = null,
) {
    /** Only employees with an HR card are in tabel / bonus lists (site: `x.hr_bor`). */
    val hrXodimlar get() = xodimlar.filter { it.hrBor }
    fun nom(id: Long) = xodimlar.firstOrNull { it.kadrId == id }?.ism ?: "#$id"
}

data class KadrKun(val sana: String, val hafta: Int, val tur5: String, val tur6: String, val nom: String?) {
    val kun: Int get() = sana.substring(8, 10).toInt()
    fun turi(grafik: Int) = if (grafik == 6) tur6 else tur5
}

data class KadrTabelQator(val kadrId: Long, val kunlar: Map<String, String>, val holat: String, val versiya: Int?, val yopiq: Boolean)
data class KadrTatil(val id: Long, val kadrId: Long, val tur: String, val dan: String, val gacha: String, val holat: String, val izoh: String?)
data class KadrTuzatma(
    val id: Long, val kadrId: Long, val tur: String, val sabab: String, val izoh: String?, val summa: Double?, val foiz: Double?,
    val aktId: Long?, val sifatId: Long?, val holat: String, val versiya: Int?,
)

/** `norma` = the server's month norma per schedule (days, hours): shown, never recomputed. */
data class KadrNorma(val kun: Int?, val soat: Double?)
data class KadrOy(
    val oy: String, val kunlar: List<KadrKun>, val norma5: KadrNorma, val norma6: KadrNorma,
    val tabel: List<KadrTabelQator>, val tatillar: List<KadrTatil>, val tuzatmalar: List<KadrTuzatma>,
    /** The company's calendar exceptions of the month: (date, bayram | dam | ish, name). */
    val istisnolar: List<Triple<String, String, String?>> = emptyList(),
) {
    fun tabelOf(kadrId: Long) = tabel.firstOrNull { it.kadrId == kadrId }
}

data class KadrKpiKorsatkich(val kod: String, val ogirlik: Double?, val qiymat: Double?, val maqsad: Double?, val ball: Double?, val birlik: String)
data class KadrKpiXulosa(val korsatkichlar: List<KadrKpiKorsatkich>, val ball: Double?, val qamrov: Double?)
data class KadrAkt(val aktId: Long, val raqam: String?, val obyekt: String, val sana: String, val ulush: Double?, val summa: Double?, val kpi: Double?)
data class KadrKpiTuzatma(val id: Long, val tur: String, val sabab: String, val summa: Double?, val foiz: Double?, val izoh: String?)

/** One employee row of `hr_kpi_v1` - every money field is the server's number (null = unknown / hidden). */
data class KadrKpiQator(
    val kadrId: Long, val ism: String, val lavozim: String?, val rol: String?, val sxema: String?, val f2Foiz: Double?, val f2Baza: String?,
    val normaKun: Int?, val kunIshlagan: Int?, val kunKelmadi: Int?, val kunOtpusk: Int?, val kunKasal: Int?, val kunOtgul: Int?,
    val baza: Double?, val naryadSumma: Double?, val naryadKun: Int?, val kpiF2: Double?, val f2Summa: Double?, val f2Soni: Int, val f2NomalumSoni: Int,
    val bonus: Double?, val jarima: Double?, val hisoblangan: Double?, val ndfl: Double?, val inps: Double?, val sof: Double?,
    val toliq: Boolean, val ogohlantirish: List<String>, val kpiPulgaTasir: Boolean, val kpi: KadrKpiXulosa?, val aktlar: List<KadrAkt>, val tuzatmalar: List<KadrKpiTuzatma>,
    /** Server `baza_summa` (oklad / stavka) - only the Excel vedomost shows it. */
    val bazaSumma: Double? = null,
)
data class KadrSaqlangan(val kadrId: Long, val holat: String)
data class KadrKpi(val oy: String, val qatorlar: List<KadrKpiQator>, val saqlangan: List<KadrSaqlangan>) {
    fun saqlanganOf(kadrId: Long) = saqlangan.firstOrNull { it.kadrId == kadrId }
    val tasdiqlanganSoni get() = saqlangan.count { it.holat == "tasdiqlangan" }
}

/** Tabel marks and their site labels (`TABEL_BELGILAR` / `TABEL_NOMI`). */
val TABEL_BELGILAR = listOf("K", "N", "O", "B", "D")
val TABEL_NOMI = mapOf("K" to "Keldi", "N" to "Kelmadi", "O" to "Otpusk", "B" to "Kasal", "D" to "Otgul")

/** Server warning codes -> the site's sentences (`OGOH_MATN`). Unknown code shows itself. */
val KADR_OGOH_MATN = mapOf(
    "tabel_yoq" to "Tabel kiritilmagan", "tabel_tasdiqlanmagan" to "Tabel tasdiqlanmagan", "ish_kun_norma_dan_oshdi" to "Ishlangan kun normadan oshgan",
    "baza_nomalum" to "Maosh bazasi kiritilmagan", "f2_summa_nomalum" to "Ba’zi F2 aktlarda summa noma’lum", "tuzatma_nomalum" to "Jarima/bonus summasi noma’lum",
    "tuzatma_kutilmoqda" to "Tasdiq kutayotgan jarima/bonus bor", "stavka_kiritilmagan" to "NDFL/INPS stavkalari kiritilmagan", "manfiy" to "Hisoblangan summa manfiy",
    "naryad_kunlari_chiqarildi" to "Naryad davriga tushgan kunlar tabel bo‘yicha to‘lanmadi",
)
val KPI_NOMI = mapOf(
    "f2_hajm" to "Tasdiqlangan F2 hajmi", "f2_vaqtida" to "F2 vaqtida tayyorlangan", "aosr_vaqtida" to "АОСР vaqtida tayyorlangan",
    "naryad_qabul" to "Qabul qilingan naryadlar", "davomat" to "Davomat",
)
val TUZATMA_SABAB_NOMI = mapOf("nuqson" to "Nuqsonli ish", "kechikish" to "Kechikish", "xavfsizlik" to "Xavfsizlik buzilishi", "ragbat" to "Rag‘batlantirish", "boshqa" to "Boshqa")
val TUZATMA_HOLAT_NOMI = mapOf("qoralama" to "Tasdiq kutmoqda", "tasdiqlangan" to "Tasdiqlangan", "rad" to "Rad etilgan", "bekor" to "Bekor")
val TUZATMA_JARIMA_SABAB = listOf("nuqson", "kechikish", "xavfsizlik", "boshqa")
val TUZATMA_BONUS_SABAB = listOf("ragbat", "boshqa")

// ---------------------------------------------------------------- tabel input helpers (display / entry only, no payroll)

/** Tap cycle of one tabel cell: empty -> K -> N -> O -> B -> D -> empty (site `bos`). */
fun tabelKeyingi(joriy: String?): String? {
    val i = if (joriy == null) -1 else TABEL_BELGILAR.indexOf(joriy)
    return if (i + 1 >= TABEL_BELGILAR.size) null else TABEL_BELGILAR[i + 1]
}

fun tabelJamlari(kunlar: Map<String, String>): Map<String, Int> = TABEL_BELGILAR.associateWith { b -> kunlar.values.count { it == b } }

/** "Hamma ish kuniga K" (site `ishKunlariK`): the working days of the employee's schedule per the server's calendar. */
fun ishKunlariK(kunlar: List<KadrKun>, grafik: Int): Map<String, String> = kunlar.filter { it.turi(grafik) == "ish" }.associate { it.kun.toString() to "K" }

private val TATIL_BELGI = mapOf("otpusk" to "O", "kasal" to "B", "otgul" to "D")

/** Suggestion from the CONFIRMED leaves (site `tatildanTaklif`): only working days, never over an existing mark. Nothing is written until saved. */
fun tatildanTaklif(tatillar: List<KadrTatil>, kadrId: Long, kunlar: List<KadrKun>, grafik: Int, mavjud: Map<String, String>): Map<String, String> {
    val r = linkedMapOf<String, String>()
    for (k in kunlar) {
        val kun = k.kun.toString()
        if (mavjud[kun] != null || k.turi(grafik) != "ish") continue
        val t = tatillar.firstOrNull { it.kadrId == kadrId && it.holat == "tasdiqlangan" && it.dan <= k.sana && it.gacha >= k.sana } ?: continue
        TATIL_BELGI[t.tur]?.let { r[kun] = it }
    }
    return r
}

/** Parses a typed number for a bonus/fine ("1 500 000", "12,5"); blank / not a number -> null (site `num`). */
fun kadrSon(s: String): Double? = s.replace(Regex("[\\s ]"), "").replace(',', '.').takeIf { it.isNotEmpty() }?.toDoubleOrNull()?.takeIf { it.isFinite() }

/** `YYYY-MM` of the previous / next month (site `oyOffset`). */
fun oyOffset(oy: String, n: Int): String {
    val y = oy.substring(0, 4).toInt(); val m = oy.substring(5, 7).toInt()
    val idx = y * 12 + (m - 1) + n
    return (idx / 12).toString().padStart(4, '0') + "-" + (idx % 12 + 1).toString().padStart(2, '0')
}

fun oyYaroqli(oy: String): Boolean = Regex("^\\d{4}-(0[1-9]|1[0-2])$").matches(oy)

// ---------------------------------------------------------------- display totals (sum of the SERVER's per-employee numbers; null = unknown, counted apart, never 0)

data class KadrJami(
    val soni: Int, val baza: Double, val naryad: Double, val kpi: Double, val bonus: Double, val jarima: Double, val hisoblangan: Double, val ndfl: Double, val inps: Double, val sof: Double,
    val f2Summa: Double, val nomalumHisoblangan: Int, val toliqEmas: Int,
)

private fun yig(v: List<Double?>): Double = (v.filterNotNull().sumOf { (it * 100).roundToLong() }) / 100.0

/** The site's `kpiJamlari`: a column total of the server's values (rounded to tiyin); employees with an unknown value are only counted. */
fun kadrJamlari(q: List<KadrKpiQator>) = KadrJami(
    q.size, yig(q.map { it.baza }), yig(q.map { it.naryadSumma }), yig(q.map { it.kpiF2 }), yig(q.map { it.bonus }), yig(q.map { it.jarima }),
    yig(q.map { it.hisoblangan }), yig(q.map { it.ndfl }), yig(q.map { it.inps }), yig(q.map { it.sof }), yig(q.map { it.f2Summa }),
    q.count { it.hisoblangan == null }, q.count { !it.toliq },
)

/** Ranking criterion of the KPI panel and the order rule (descending, unknown last, ties by name) - the site's `reyting`. */
enum class KadrMezon { KPI, F2, HISOBLANGAN }

fun kadrReyting(q: List<KadrKpiQator>, mezon: KadrMezon): List<KadrKpiQator> {
    fun v(x: KadrKpiQator) = when (mezon) { KadrMezon.KPI -> x.kpiF2; KadrMezon.F2 -> x.f2Summa; KadrMezon.HISOBLANGAN -> x.hisoblangan }
    return q.sortedWith { a, b ->
        val va = v(a); val vb = v(b)
        when {
            va == null && vb == null -> a.ism.compareTo(b.ism, ignoreCase = true)
            va == null -> 1
            vb == null -> -1
            else -> vb.compareTo(va).takeIf { it != 0 } ?: a.ism.compareTo(b.ism, ignoreCase = true)
        }
    }
}

// ---------------------------------------------------------------- requests (ONE place: tests pin the site's exact shapes)

object KadrBody {
    fun xodimlar(kid: Long) = buildJsonObject { put("soro", "hr_xodimlar_v1"); put("kompaniya_id", kid) }
    fun oy(kid: Long, oy: String) = buildJsonObject { put("soro", "hr_oy_v1"); put("kompaniya_id", kid); put("oy", oy) }
    fun kpi(kid: Long, oy: String) = buildJsonObject { put("soro", "hr_kpi_v1"); put("kompaniya_id", kid); put("oy", oy) }

    /** `hrTabelSaqla`: rows = the employees whose marks changed (plus all of them when confirming); [holat] per row. */
    fun tabel(kid: Long, oy: String, qatorlar: List<Triple<Long, Map<String, String>, String>>, opId: String) = buildJsonObject {
        put("amal", "hr_tabel_saqla_v1"); put("kompaniya_id", kid); put("oy", oy)
        put("qatorlar", buildJsonArray {
            qatorlar.forEach { (id, kunlar, holat) ->
                add(buildJsonObject { put("kadr_id", id); put("kunlar", buildJsonObject { kunlar.forEach { (k, v) -> put(k, v) } }); put("holat", holat) })
            }
        })
        put("operation_id", opId)
    }

    /** `hrTuzatmaSaqla` (new draft). Exactly one of [summa] / [foiz] is sent (the other is null); the server also checks it (SUMMA_YOKI_FOIZ). */
    fun tuzatmaYarat(kid: Long, oy: String, kadrId: Long, tur: String, sabab: String, izoh: String?, summa: Double?, foiz: Double?, obyektId: Long?, aktId: Long?, sifatId: Long?, faylId: String?, opId: String) = buildJsonObject {
        put("amal", "hr_tuzatma_saqla_v1"); put("kompaniya_id", kid); put("kutilgan_versiya", JsonNull)
        put("tuzatma", buildJsonObject {
            put("kadr_id", kadrId); put("oy", oy); put("tur", tur); put("sabab", sabab)
            nul("izoh", izoh); nul("summa", summa); nul("foiz", foiz); nul("obyekt_id", obyektId); nul("akt_id", aktId); nul("sifat_id", sifatId); nul("fayl_id", faylId)
        })
        put("operation_id", opId)
    }

    fun tuzatmaBekor(kid: Long, id: Long, versiya: Int?, opId: String) = buildJsonObject {
        put("amal", "hr_tuzatma_saqla_v1"); put("kompaniya_id", kid); if (versiya == null) put("kutilgan_versiya", JsonNull) else put("kutilgan_versiya", versiya)
        put("tuzatma", buildJsonObject { put("id", id); put("bekor", true) }); put("operation_id", opId)
    }

    fun tuzatmaQaror(kid: Long, id: Long, qaror: String, izoh: String?, versiya: Int?, opId: String) = buildJsonObject {
        put("amal", "hr_tuzatma_qaror_v1"); put("kompaniya_id", kid); put("id", id); put("qaror", qaror); nul("izoh", izoh)
        if (versiya == null) put("kutilgan_versiya", JsonNull) else put("kutilgan_versiya", versiya)
        put("operation_id", opId)
    }

    /** `hrOylikAmal`: [amal] is hisobla | tasdiqla | qaytar - the SERVER does the calculation / confirmation; `kadr_ids` null = everyone. */
    fun oylik(kid: Long, oy: String, amal: String, opId: String) = buildJsonObject {
        put("amal", "hr_oylik_v1"); put("kompaniya_id", kid); put("oy", oy); put("oylik_amal", amal); put("kadr_ids", JsonNull); put("operation_id", opId)
    }

    fun qoida(kid: Long) = buildJsonObject { put("soro", "hr_qoida_v1"); put("kompaniya_id", kid) }
    /** `hrMenOl`: [oy] optional (the server defaults to the current month). */
    fun men(kid: Long, oy: String?) = buildJsonObject { put("soro", "hr_men_v1"); put("kompaniya_id", kid); if (oy != null) put("oy", oy) }

    /** `hrKalendarSaqla` day exceptions: (date, kind = bayram | dam | ish | null for standard, name). Both `kunlar` and `tatillar` keys are always present, as on the site. */
    fun kalendarKunlar(kid: Long, kunlar: List<Triple<String, String?, String?>>, opId: String) = buildJsonObject {
        put("amal", "hr_kalendar_saqla_v1"); put("kompaniya_id", kid)
        put("kunlar", buildJsonArray { kunlar.forEach { (s, tur, nom) -> add(buildJsonObject { put("sana", s); nul("tur", tur); nul("nom", nom) }) } })
        put("tatillar", JsonNull); put("operation_id", opId)
    }

    /** New leave: no `id`, no `holat`. */
    fun tatilYangi(kid: Long, kadrId: Long, tur: String, dan: String, gacha: String, izoh: String?, opId: String) = buildJsonObject {
        put("amal", "hr_kalendar_saqla_v1"); put("kompaniya_id", kid); put("kunlar", JsonNull)
        put("tatillar", buildJsonArray { add(buildJsonObject { put("kadr_id", kadrId); put("tur", tur); put("dan", dan); put("gacha", gacha); nul("izoh", izoh) }) })
        put("operation_id", opId)
    }

    /** Leave decision: holat = tasdiqlangan | bekor. */
    fun tatilHolat(kid: Long, t: KadrTatil, holat: String, opId: String) = buildJsonObject {
        put("amal", "hr_kalendar_saqla_v1"); put("kompaniya_id", kid); put("kunlar", JsonNull)
        put("tatillar", buildJsonArray { add(buildJsonObject { put("id", t.id); put("kadr_id", t.kadrId); put("tur", t.tur); put("dan", t.dan); put("gacha", t.gacha); put("holat", holat); nul("izoh", t.izoh) }) })
        put("operation_id", opId)
    }

    fun stavkalar(kid: Long, ndfl: Double?, inps: Double?, kunSoat: Double, opId: String) = buildJsonObject {
        put("amal", "hr_sxema_saqla_v1"); put("kompaniya_id", kid); put("sxema", JsonNull)
        put("sozlama", buildJsonObject { nul("ndfl_foiz", ndfl); nul("inps_foiz", inps); put("kun_soat", kunSoat) }); put("operation_id", opId)
    }

    fun sxemaYangi(kid: Long, nom: String, foiz: Double?, baza: String, rejim: String, opId: String) = buildJsonObject {
        put("amal", "hr_sxema_saqla_v1"); put("kompaniya_id", kid)
        put("sxema", buildJsonObject { put("nom", nom); nul("f2_foiz", foiz); put("f2_baza", baza); put("f2_rejim", rejim) }); put("sozlama", JsonNull); put("operation_id", opId)
    }

    fun sxemaFaol(kid: Long, id: Long, faol: Boolean, opId: String) = buildJsonObject {
        put("amal", "hr_sxema_saqla_v1"); put("kompaniya_id", kid)
        put("sxema", buildJsonObject { put("id", id); put("faol", faol) }); put("sozlama", JsonNull); put("operation_id", opId)
    }

    fun kpiPulga(kid: Long, pulga: Boolean, opId: String) = buildJsonObject {
        put("amal", "hr_kpi_qoida_saqla_v1"); put("kompaniya_id", kid); put("qoidalar", JsonNull); put("kpi_pulga", pulga); put("operation_id", opId)
    }

    /** One role's weights / targets (`rolSaqla(rol, false)`): every indicator of the role, weight and target as typed. */
    fun kpiQoidalar(kid: Long, qs: List<KadrQoidaQator>, opId: String) = buildJsonObject {
        put("amal", "hr_kpi_qoida_saqla_v1"); put("kompaniya_id", kid)
        put("qoidalar", buildJsonArray { qs.forEach { q -> add(buildJsonObject { put("rol", q.rol); put("korsatkich", q.korsatkich); put("ogirlik", q.ogirlik); nul("maqsad", q.maqsad); nul("chegara_kun", q.chegaraKun) }) } })
        put("kpi_pulga", JsonNull); put("operation_id", opId)
    }

    /** Back to the default rules of a role (`rolSaqla(rol, true)`). */
    fun kpiQoidaSukut(kid: Long, rol: String, opId: String) = buildJsonObject {
        put("amal", "hr_kpi_qoida_saqla_v1"); put("kompaniya_id", kid)
        put("qoidalar", buildJsonArray { add(buildJsonObject { put("rol", rol); put("qayta_sukut", true) }) }); put("kpi_pulga", JsonNull); put("operation_id", opId)
    }

    private fun kotlinx.serialization.json.JsonObjectBuilder.nul(k: String, v: String?) { if (v == null) put(k, JsonNull) else put(k, v) }
    private fun kotlinx.serialization.json.JsonObjectBuilder.nul(k: String, v: Double?) { if (v == null) put(k, JsonNull) else put(k, v) }
    private fun kotlinx.serialization.json.JsonObjectBuilder.nul(k: String, v: Long?) { if (v == null) put(k, JsonNull) else put(k, v) }
}

// ---------------------------------------------------------------- errors

/** The site's `hrXato` sentences (api/t2-hr.ts) keyed on the server code / message. null = not a known HR code. */
fun kadrXatoKaliti(code: String?, message: String? = null): String? {
    val m = "${code.orEmpty()} ${message.orEmpty()}"
    return when {
        "STALE_VERSION" in m -> "Yozuv shu orada o‘zgargan — yangilab qayta urinib ko‘ring."
        "ISH_HAQI_TASDIQLANGAN" in m -> "Bu oy uchun ish haqi tasdiqlangan — avval «Qaytarish» kerak."
        "OZ_YOZUVINI_TASDIQLAMAYDI" in m -> "O‘zingiz yaratgan yozuvni o‘zingiz tasdiqlay olmaysiz."
        "SUMMA_YOKI_FOIZ" in m -> "Summa yoki foizdan aynan bittasini kiriting."
        "SABAB_IZOH_KERAK" in m -> "Jarima sababini yozing."
        "PERMISSION_DENIED" in m || "42501" in m -> "Bu amal uchun ruxsatingiz yo‘q."
        "FAQAT_QORALAMA_TAHRIR" in m -> "Faqat qoralama yozuvni tahrirlash mumkin."
        "PROVODKA_YOZILGAN" in m -> "Buxgalteriyaga o‘tkazilgan — qaytarib bo‘lmaydi."
        "KUN_INVALID" in m || "KUNLAR_INVALID" in m -> "Tabel kunlari noto‘g‘ri."
        else -> null
    }
}

fun KOut.Fail.kadrMatn(t: (String) -> String): String = when (kind) {
    KFail.OFFLINE -> t("Internet yo‘q. O‘zgartirish faqat onlayn rejimda ishlaydi. Kiritilganlar ekranda saqlanib turibdi.")
    KFail.STEP_UP -> t("Tasdiqlash (PIN yoki barmoq izi) bajarilmadi. Amal yuborilmadi.")
    KFail.STALE -> t(kadrXatoKaliti("STALE_VERSION")!!)
    KFail.FORBIDDEN -> t("Bu amal uchun ruxsatingiz yo‘q.")
    KFail.OTHER -> kadrXatoKaliti(code, message)?.let(t) ?: message ?: t(XATO_UMUMIY)
}

/** A write answer: ok only when the server says ok and sends no error code (site `yozNatija`: `r.ok && r.code == null`). */
private fun KRes.yozNatija(): KOut<JsonObject> {
    val o = body.obj()
    if (status in 200..299 && o != null && o["ok"].bool() != false && o["code"].str() == null) return KOut.Ok(o)
    if (status == 0) return KOut.Fail(KFail.OFFLINE)
    val c = code ?: o?.get("code").str()
    val msg = o?.get("xabar").str() ?: o?.get("error").str()
    val kind = when {
        c == "STEP_UP_KERAK" -> KFail.STEP_UP
        c?.contains("STALE_VERSION") == true || msg?.contains("STALE_VERSION") == true || status == 409 -> KFail.STALE
        c == "AUTHORIZATION_DENIED" || c?.contains("PERMISSION_DENIED") == true || msg?.contains("PERMISSION_DENIED") == true || status == 403 -> KFail.FORBIDDEN
        else -> KFail.OTHER
    }
    return KOut.Fail(kind, c, msg)
}

/** The result of a `hr_oylik_v1` command: how many employees the server refused to confirm (incomplete calculation or accounting entry written). */
data class KadrOylikNatija(val radEtilgan: Int)

// ---------------------------------------------------------------- readers

class KadrApi(private val tr: KTransport, val kompaniyaId: Long, private val newOp: () -> String) {
    private suspend fun oqi(body: JsonObject) = tr.call("/api/sb", "POST", body)
    private suspend fun yoz(body: JsonObject) = tr.call("/api/sb-yoz", "POST", body).yozNatija()

    suspend fun xodimlar(): KOut<KadrXodimlar> = oqi(KadrBody.xodimlar(kompaniyaId)).out { o -> parseKadrXodimlar(o) }
    suspend fun oy(oy: String): KOut<KadrOy> = oqi(KadrBody.oy(kompaniyaId, oy)).out { o -> parseKadrOy(o) }
    suspend fun kpi(oy: String): KOut<KadrKpi> = oqi(KadrBody.kpi(kompaniyaId, oy)).out { o -> parseKadrKpi(o) }

    suspend fun qoida(): KOut<KadrQoida> = oqi(KadrBody.qoida(kompaniyaId)).out { o -> parseKadrQoida(o) }
    suspend fun men(oy: String?): KOut<KadrMen> = oqi(KadrBody.men(kompaniyaId, oy)).out { o -> parseKadrMen(o) }

    suspend fun kalendarKunlar(kunlar: List<Triple<String, String?, String?>>, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.kalendarKunlar(kompaniyaId, kunlar, opId)).map { Unit }
    suspend fun tatilYangi(kadrId: Long, tur: String, dan: String, gacha: String, izoh: String?, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.tatilYangi(kompaniyaId, kadrId, tur, dan, gacha, izoh, opId)).map { Unit }
    suspend fun tatilHolat(t: KadrTatil, holat: String, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.tatilHolat(kompaniyaId, t, holat, opId)).map { Unit }
    suspend fun stavkalar(ndfl: Double?, inps: Double?, kunSoat: Double, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.stavkalar(kompaniyaId, ndfl, inps, kunSoat, opId)).map { Unit }
    suspend fun sxemaYangi(nom: String, foiz: Double?, baza: String, rejim: String, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.sxemaYangi(kompaniyaId, nom, foiz, baza, rejim, opId)).map { Unit }
    suspend fun sxemaFaol(id: Long, faol: Boolean, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.sxemaFaol(kompaniyaId, id, faol, opId)).map { Unit }
    suspend fun kpiPulga(pulga: Boolean, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.kpiPulga(kompaniyaId, pulga, opId)).map { Unit }
    suspend fun kpiQoidalar(qs: List<KadrQoidaQator>, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.kpiQoidalar(kompaniyaId, qs, opId)).map { Unit }
    suspend fun kpiQoidaSukut(rol: String, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.kpiQoidaSukut(kompaniyaId, rol, opId)).map { Unit }

    suspend fun tabelSaqla(oy: String, qatorlar: List<Triple<Long, Map<String, String>, String>>, opId: String = newOp()): KOut<Unit> =
        yoz(KadrBody.tabel(kompaniyaId, oy, qatorlar, opId)).map { Unit }

    suspend fun tuzatmaYarat(oy: String, kadrId: Long, tur: String, sabab: String, izoh: String?, summa: Double?, foiz: Double?, obyektId: Long?, aktId: Long?, sifatId: Long?, faylId: String?, opId: String = newOp()): KOut<Unit> =
        yoz(KadrBody.tuzatmaYarat(kompaniyaId, oy, kadrId, tur, sabab, izoh, summa, foiz, obyektId, aktId, sifatId, faylId, opId)).map { Unit }

    suspend fun tuzatmaBekor(t: KadrTuzatma, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.tuzatmaBekor(kompaniyaId, t.id, t.versiya, opId)).map { Unit }
    suspend fun tuzatmaQaror(t: KadrTuzatma, qaror: String, izoh: String?, opId: String = newOp()): KOut<Unit> = yoz(KadrBody.tuzatmaQaror(kompaniyaId, t.id, qaror, izoh, t.versiya, opId)).map { Unit }

    /** hisobla | tasdiqla | qaytar. The answer's `rad_etilgan` is how many employees were not confirmed. */
    suspend fun oylik(oy: String, amal: String, opId: String = newOp()): KOut<KadrOylikNatija> =
        yoz(KadrBody.oylik(kompaniyaId, oy, amal, opId)).map { o -> KadrOylikNatija(o["rad_etilgan"].arr()?.size ?: 0) }
}

private inline fun <T, R> KOut<T>.map(f: (T) -> R): KOut<R> = when (this) { is KOut.Ok -> KOut.Ok(f(v)); is KOut.Fail -> this }

private fun JsonObject.natija(): JsonObject? = this["natija"].obj()
private fun JsonElement?.int(): Int? = lng()?.toInt()

fun parseKadrXodimlar(root: JsonObject): KadrXodimlar? {
    val n = root.natija() ?: return null
    val list = n["xodimlar"].arr() ?: return null
    val xodimlar = list.mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        KadrXodim(o["kadr_id"].lng() ?: return@mapNotNull null, o["ism"].str().orEmpty(), o["lavozim"].str(), o["rol"].str(), if (o["grafik"].int() == 6) 6 else 5, o["hr_bor"].bool() == true)
    }
    val ob = n["obyektlar"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { KadrObyekt(it["id"].lng() ?: return@mapNotNull null, it["nom"].str().orEmpty()) } }
    val sx = n["sxemalar"].arr().orEmpty().mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        KadrSxema(o["id"].lng() ?: return@mapNotNull null, o["nom"].str().orEmpty(), o["f2_foiz"].dbl(), o["f2_baza"].str() ?: "ustamasiz", o["f2_rejim"].str() ?: "obyekt", o["faol"].bool() != false)
    }
    val sz = n["sozlama"].obj()?.let { KadrSozlama(it["ndfl_foiz"].dbl(), it["inps_foiz"].dbl(), it["kun_soat"].dbl() ?: 8.0) }
    return KadrXodimlar(xodimlar, ob, sx, sz)
}

data class KadrQoidaQator(val rol: String, val korsatkich: String, val ogirlik: Double, val maqsad: Double?, val chegaraKun: Double?, val manba: String)
data class KadrQoida(val kpiPulgaTasir: Boolean, val qoidalar: List<KadrQoidaQator>) {
    val roller get() = qoidalar.map { it.rol }.distinct()
}

fun parseKadrQoida(root: JsonObject): KadrQoida? {
    val n = root.natija() ?: return null
    val q = (n["qoidalar"].arr() ?: return null).mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        KadrQoidaQator(o["rol"].str() ?: return@mapNotNull null, o["korsatkich"].str() ?: return@mapNotNull null, o["ogirlik"].dbl() ?: 0.0, o["maqsad"].dbl(), o["chegara_kun"].dbl(), o["manba"].str() ?: "sukut")
    }
    return KadrQoida(n["kpi_pulga_tasir"].bool() == true, q)
}

/** «Mening oyligim va KPI»: the signed-in employee's OWN row only (server `t2_hr_men_v1` takes no other employee). Every figure is the server's. */
data class KadrMenQator(
    val rol: String?, val bazaTuri: String?, val qolga: Double?, val sof: Double?, val naryadSumma: Double?, val naryadSoni: Int?, val naryadKun: Int?, val jamiDaromad: Double?,
    val baza: Double?, val kunIshlagan: Int?, val normaKun: Int?, val kpiF2Qollandi: Double?, val kpiPulgaTasir: Boolean, val bonus: Double?, val jarima: Double?,
    val hisoblangan: Double?, val ndfl: Double?, val inps: Double?, val ogohlantirish: List<String>, val kpi: KadrKpiXulosa?,
)
data class KadrMen(val oy: String, val bogLangan: Boolean, val hrKarta: Boolean, val holat: String?, val oylar: List<String>, val qator: KadrMenQator?)

fun parseKadrMen(root: JsonObject): KadrMen? {
    val n = root.natija() ?: return null
    val q = n["qator"].obj()?.let { o ->
        KadrMenQator(
            o["rol"].str(), o["baza_turi"].str(), o["qolga"].dbl(), o["sof"].dbl(), o["naryad_summa"].dbl(), o["naryad_soni"].int(), o["naryad_kun"].int(), o["jami_daromad"].dbl(),
            o["baza"].dbl(), o["kun_ishlagan"].int(), o["norma_kun"].int(), o["kpi_f2_qollandi"].dbl(), o["kpi_pulga_tasir"].bool() == true, o["bonus"].dbl(), o["jarima"].dbl(),
            o["hisoblangan"].dbl(), o["ndfl"].dbl(), o["inps"].dbl(), o["ogohlantirish"].arr().orEmpty().mapNotNull { it.str() }, kadrKpiXulosa(o["kpi"]),
        )
    }
    return KadrMen(n["oy"].str().orEmpty(), n["bog_langan"].bool() == true, n["hr_karta"].bool() == true, n["holat"].str(), n["oylar"].arr().orEmpty().mapNotNull { it.str() }, q)
}

/** Standard fixed-date holidays of the site (`lib/hr/bayram-uz.json`): a suggestion to write into the company calendar, editable afterwards. */
val KADR_BAYRAMLAR: List<Triple<Int, Int, String>> = listOf(
    Triple(1, 1, "Yangi yil"), Triple(3, 8, "Xalqaro xotin-qizlar kuni"), Triple(3, 21, "Navro'z bayrami"), Triple(5, 9, "Xotira va qadrlash kuni"),
    Triple(9, 1, "Mustaqillik kuni"), Triple(10, 1, "O'qituvchi va murabbiylar kuni"), Triple(12, 8, "O'zbekiston Respublikasi Konstitutsiyasi kuni"),
)

/** `bayramlarYil`: the holidays of [yil] as (date, name) pairs. */
fun kadrBayramlarYil(yil: Int): List<Pair<String, String>> =
    KADR_BAYRAMLAR.map { (m, k, nom) -> "${yil.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}-${k.toString().padStart(2, '0')}" to nom }

fun kadrSanaYaroqli(s: String): Boolean = Regex("^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$").matches(s)

val TATIL_TUR_NOMI = mapOf("otpusk" to "Otpusk", "otgul" to "Otgul", "kasal" to "Kasal")
val KUN_TUR_NOMI = mapOf("ish" to "Ish", "dam" to "Dam", "bayram" to "Bayram")
val KADR_ROL_NOMI = mapOf("prorab" to "Prorab", "brigadir" to "Brigadir", "usta" to "Usta", "ishchi" to "Ishchi", "muhandis" to "Muhandis", "pto" to "PTO", "boshqa" to "Boshqa")
val KADR_BAZA_TURI_NOMI = mapOf("oylik" to "Oklad (oyiga)", "kunlik" to "Kunlik stavka", "donabay" to "Donabay (naryad bo‘yicha)")

private fun kadrNorma(e: JsonElement?): KadrNorma = e.obj()?.let { KadrNorma(it["kun"].int(), it["soat"].dbl()) } ?: KadrNorma(null, null)

fun parseKadrOy(root: JsonObject): KadrOy? {
    val n = root.natija() ?: return null
    val oy = n["oy"].str() ?: return null
    val kunlar = (n["kunlar"].arr() ?: return null).mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        val sana = o["sana"].str()?.takeIf { it.length >= 10 } ?: return@mapNotNull null
        KadrKun(sana, o["hafta"].int() ?: 0, o["tur5"].str() ?: "ish", o["tur6"].str() ?: "ish", o["nom"].str())
    }
    val tabel = n["tabel"].arr().orEmpty().mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        val kn = o["kunlar"].obj()?.mapNotNull { (k, v) -> v.str()?.let { k to it } }?.toMap().orEmpty()
        KadrTabelQator(o["kadr_id"].lng() ?: return@mapNotNull null, kn, o["holat"].str() ?: "qoralama", o["versiya"].int(), o["yopiq"].bool() == true)
    }
    val tatillar = n["tatillar"].arr().orEmpty().mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        KadrTatil(o["id"].lng() ?: return@mapNotNull null, o["kadr_id"].lng() ?: return@mapNotNull null, o["tur"].str().orEmpty(), o["dan"].str().orEmpty(), o["gacha"].str().orEmpty(), o["holat"].str().orEmpty(), o["izoh"].str())
    }
    val tuzatmalar = n["tuzatmalar"].arr().orEmpty().mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        KadrTuzatma(
            o["id"].lng() ?: return@mapNotNull null, o["kadr_id"].lng() ?: return@mapNotNull null, o["tur"].str().orEmpty(), o["sabab"].str().orEmpty(), o["izoh"].str(),
            o["summa"].dbl(), o["foiz"].dbl(), o["akt_id"].lng(), o["sifat_id"].lng(), o["holat"].str().orEmpty(), o["versiya"].int(),
        )
    }
    val norma = n["norma"].obj()
    val ist = n["istisnolar"].arr().orEmpty().mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        Triple(o["sana"].str() ?: return@mapNotNull null, o["tur"].str() ?: return@mapNotNull null, o["nom"].str())
    }
    return KadrOy(oy, kunlar, kadrNorma(norma?.get("5")), kadrNorma(norma?.get("6")), tabel, tatillar, tuzatmalar, ist)
}

private fun kadrKpiXulosa(e: JsonElement?): KadrKpiXulosa? {
    val o = e.obj() ?: return null
    val k = o["korsatkichlar"].arr().orEmpty().mapNotNull { x ->
        val p = x.obj() ?: return@mapNotNull null
        KadrKpiKorsatkich(p["kod"].str() ?: return@mapNotNull null, p["ogirlik"].dbl(), p["qiymat"].dbl(), p["maqsad"].dbl(), p["ball"].dbl(), p["birlik"].str().orEmpty())
    }
    return KadrKpiXulosa(k, o["ball"].dbl(), o["qamrov"].dbl())
}

fun parseKadrKpi(root: JsonObject): KadrKpi? {
    val n = root.natija() ?: return null
    val q = (n["qatorlar"].arr() ?: return null).mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        KadrKpiQator(
            o["kadr_id"].lng() ?: return@mapNotNull null, o["ism"].str().orEmpty(), o["lavozim"].str(), o["rol"].str(), o["sxema"].str(), o["f2_foiz"].dbl(), o["f2_baza"].str(),
            o["norma_kun"].int(), o["kun_ishlagan"].int(), o["kun_kelmadi"].int(), o["kun_otpusk"].int(), o["kun_kasal"].int(), o["kun_otgul"].int(),
            o["baza"].dbl(), o["naryad_summa"].dbl(), o["naryad_kun"].int(), o["kpi_f2"].dbl(), o["f2_summa"].dbl(), o["f2_soni"].int() ?: 0, o["f2_nomalum_soni"].int() ?: 0,
            o["bonus"].dbl(), o["jarima"].dbl(), o["hisoblangan"].dbl(), o["ndfl"].dbl(), o["inps"].dbl(), o["sof"].dbl(),
            o["toliq"].bool() == true, o["ogohlantirish"].arr().orEmpty().mapNotNull { it.str() }, o["kpi_pulga_tasir"].bool() == true, kadrKpiXulosa(o["kpi"]),
            o["aktlar"].arr().orEmpty().mapNotNull { a ->
                val p = a.obj() ?: return@mapNotNull null
                KadrAkt(p["akt_id"].lng() ?: return@mapNotNull null, p["raqam"].str(), p["obyekt"].str().orEmpty(), p["sana"].str().orEmpty(), p["ulush"].dbl(), p["summa"].dbl(), p["kpi"].dbl())
            },
            o["tuzatmalar"].arr().orEmpty().mapNotNull { a ->
                val p = a.obj() ?: return@mapNotNull null
                KadrKpiTuzatma(p["id"].lng() ?: return@mapNotNull null, p["tur"].str().orEmpty(), p["sabab"].str().orEmpty(), p["summa"].dbl(), p["foiz"].dbl(), p["izoh"].str())
            },
            bazaSumma = o["baza_summa"].dbl(),
        )
    }
    val s = n["saqlangan"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { KadrSaqlangan(it["kadr_id"].lng() ?: return@mapNotNull null, it["holat"].str().orEmpty()) } }
    return KadrKpi(n["oy"].str().orEmpty(), q, s)
}
