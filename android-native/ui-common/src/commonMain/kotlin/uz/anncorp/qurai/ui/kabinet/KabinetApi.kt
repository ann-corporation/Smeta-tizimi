package uz.anncorp.qurai.ui.kabinet

import kotlin.math.abs
import kotlin.math.roundToLong
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.STEP_UP_CODE
import uz.anncorp.qurai.ui.kompaniya.str
import uz.anncorp.qurai.ui.kompaniya.urlKod
import uz.anncorp.qurai.ui.kompaniya.XATO_UMUMIY

/*
 * Bitim kabinetlari (saytdagi /admin/nazorat, /nazorat/tekshiruv, /nazorat/jurnal, /zakazchik, /laboratoriya) Windows va Android uchun BITTA amalda.
 * Yangi endpoint YO'Q: hamma chaqiriq ilovaning mavjud BFF yo'li (`/api/tomon`, `/api/laboratoriya`) orqali, saytning `t2-tomon.ts` / `t2-nazorat.ts` /
 * `t2-lab-sorov.ts` mijozlari yuboradigan AYNAN tanalar bilan. Ruxsat va hisob-kitob serverda; bu yerda faqat so'rov shakllanadi va javob o'qiladi
 * (pul: null = noma'lum, «—», 0 emas). Tarmoq [KTransport] orqali beriladi, shuning uchun mantiq unit-testlanadi.
 */

private fun JsonElement?.int(): Int? = lng()?.toInt()
private fun JsonObject?.natija(): JsonObject? = this?.get("natija").obj() ?: this

// ---------------------------------------------------------------- modellar: nazorat
data class KbNazoratObyekt(val obyektId: Long, val ochiqPred: Int?, val tekshirishda: Int?, val kechikkan: Int?, val aosrKutayotgan: Int?, val f2Kutayotgan: Int?, val oxirgiTekshiruv: String?)
data class KbNazoratJami(val aosrKutayotgan: Int?, val f2Kutayotgan: Int?, val predOchiq: Int?, val predQayta: Int?, val predKechikkan: Int?, val bugungi: Int?, val qoralama: Int?)
data class KbNazoratUy(val obyektlar: List<KbNazoratObyekt>, val jami: KbNazoratJami?)

data class KbObyekt(
    val aloqaId: Long, val qarshiId: Long?, val qarshiNom: String, val qarshiRol: String, val obyektId: Long, val obyektNom: String,
    val shartnomaRaqam: String?, val shartnomaJami: Double?, val f2Soni: Int?, val f2Jami: Double?, val f2OxirgiOy: String?, val kutayotgan: Int,
)

data class KbLabNatija(val id: Long, val sinovNom: String, val natija: String, val protokolRaqam: String?, val protokolSana: String?, val xulosa: String?, val obyektNom: String?)
data class KbOlgan(val id: Long, val nomidanNom: String, val obyektNom: String, val yakuniy: Boolean)

data class KbBand(val kod: String, val nom: String, val natija: String, val izoh: String, val muhimlik: String, val hujjatlar: List<Long>)
data class KbTekshiruv(
    val id: Long, val sana: String, val obyektId: Long, val obyektNom: String?, val aloqaId: Long?, val ishTuri: String, val joy: String?, val holat: String,
    val natija: String?, val izoh: String?, val bandlar: List<KbBand>, val predpisaniyaSoni: Int,
)
data class KbPred(val id: Long, val sarlavha: String, val holat: String, val raund: Int, val muddat: String?, val kechikkan: Boolean)
data class KbTekshiruvTafsilot(val tekshiruv: KbTekshiruv, val fotolar: List<Long>, val predpisaniyalar: List<KbPred>)
data class KbTekshiruvYozuv(
    val id: Long?, val aloqaId: Long?, val obyektId: Long, val sana: String, val ishTuri: String, val joy: String, val bandlar: List<KbBand>,
    val izoh: String, val yakunla: Boolean, val muddatKun: Int?,
)
data class KbYozNatija(val id: Long, val holat: String, val natija: String?, val predpisaniyalar: Int, val yaratilmadi: Boolean)

data class KbTaqdim(
    val id: Long, val aloqaId: Long?, val resurs: String, val nom: String, val oy: String?, val summa: Double?, val holat: String,
    val qarshiNom: String?, val obyektNom: String?, val obyektId: Long?, val vaqt: String?, val qarorIzoh: String?,
) {
    val kutmoqda: Boolean get() = holat == "yuborilgan" || holat == "ko_rilmoqda"
}
data class KbMuammo(val kod: String?, val nom: String?, val birlik: String?, val f2Hajm: Double?, val faktHajm: Double?, val turi: String)
data class KbF2Tekshiruv(val qator: Int, val yashirin: Int, val aktYoq: Int, val aktKutmoqda: Int, val hajmOshgan: Int?, val muammolar: List<KbMuammo>) {
    val toza: Boolean get() = muammolar.isEmpty() && aktYoq == 0 && (hajmOshgan ?: 0) == 0
}

// ---------------------------------------------------------------- modellar: buyurtmachi
data class KbAloqa(val id: Long, val holat: String, val qarshiNom: String, val qarshiRol: String)
data class KbBugunObyekt(
    val aloqaId: Long, val obyektId: Long, val obyektNom: String, val qarshiNom: String, val shartnomaRaqam: String?, val shartnoma: Double?, val smeta: Double?, val fakt: Double?,
    val f2: Double?, val f3: Double?, val tolangan: Double?, val qarz: Double?, val xabarKutilmoqda: Double?, val kutayotgan: Int, val ochiqMurojaat: Int,
    /** Oylik Excel hisobot uchun: smeta/fakt/F2 paketlarining uchala darajasi (server bergan, qayta hisoblanmaydi) va `tolangan` obyekti bormi (null emas). */
    val smetaP: KbPaket? = null, val faktP: KbPaket? = null, val f2P: KbPaket? = null, val tolanganBor: Boolean = false,
)
/** Server paketi: QQS bilan / ustamali (QQS siz) / ustamasiz (QQS siz). */
data class KbPaket(val qqs: Double?, val ustamali: Double?, val ustamasiz: Double?)
data class KbKutish(val hujjat: Int, val murojaatJavob: Int, val murojaatTekshiruv: Int, val kechikkan: Int, val tolovXabar: Int) { val jami: Int get() = hujjat + murojaatJavob + murojaatTekshiruv }
data class KbBugun(val obyektlar: List<KbBugunObyekt>, val kutish: KbKutish, val sana: String?)

// ---------------------------------------------------------------- modellar: laboratoriya
data class KbMaydon(val kalit: String, val nom: String, val tur: String, val birlik: String?, val majburiy: Boolean)
data class KbSinovTuri(val kalit: String, val nom: String, val standart: String?, val maydonlar: List<KbMaydon>)
data class KbSorov(
    val id: Long, val sinovNom: String, val holat: String, val natija: String, val muddat: String?, val kechikkan: Boolean, val majburiy: Boolean, val qayta: Boolean,
    val obyektId: Long, val obyektNom: String?, val aosrRaqam: String?, val qarshiNom: String?, val protokolRaqam: String?, val konstruksiya: String?,
    val aosrId: Long? = null, val qatorId: Long? = null,
)

/** Sayt `sorovYubor` (t2-lab-sorov.ts) kiritmasi: [aslSorovId] != null = qayta sinov (sinov turi yuborilmaydi). */
data class KbSorovYuborish(
    val aloqaId: Long, val sinovTuri: String?, val obyektId: Long?, val aosrId: Long?, val qatorId: Long?, val konstruksiya: String, val joy: String,
    val namunaSoni: Int?, val muddat: String, val izoh: String, val majburiy: Boolean, val aslSorovId: Long?,
)
data class KbSorovTafsilot(
    val id: Long, val sinovNom: String, val standart: String?, val maydonlar: List<KbMaydon>, val holat: String, val natija: String, val matn: String?, val joy: String?, val muddat: String?,
    val konstruksiya: String?, val namunaSoni: Int?, val obyektId: Long?, val obyektNom: String?, val aosrRaqam: String?, val protokolRaqam: String?, val protokolSana: String?,
    val natijaMaydon: Map<String, String>, val xulosa: String?, val versiya: Long, val menLaboratoriyaman: Boolean, val beruvchiNom: String?, val predpisaniya: Boolean, val hujjatlar: List<Long>,
) {
    /** Sayt: `yopiq = holat != ochiq && holat != bajarildi`. */
    val yopiq: Boolean get() = holat != "ochiq" && holat != "bajarildi"
}
data class KbLabNatijaYuborish(
    val murojaatId: Long, val versiya: Long, val natija: String, val protokolRaqam: String, val protokolSana: String, val maydon: Map<String, String>, val maydonTurlari: Map<String, String>,
    val xulosa: String, val summa: String, val invoysRaqam: String, val invoysSana: String, val bartarafMuddati: String, val hujjatlar: List<Long>,
)
data class KbStolQator(
    val id: Long, val sinovNom: String, val natija: String, val protokolRaqam: String?, val protokolSana: String?, val obyektId: Long, val obyektNom: String?, val aosrId: Long?, val aosrRaqam: String?,
    val qayta: Boolean, val taqdimId: Long?, val taqdimHolat: String?, val qarorIzoh: String?,
)
data class KbStol(val filtr: String, val jami: Map<String, Int>, val qatorlar: List<KbStolQator>)
data class KbLabAosr(val id: Long, val raqam: String?, val ishNomi: String?)
data class KbLabObyekt(val aloqaId: Long, val obyektId: Long, val obyektNom: String, val pudratchiNom: String, val aosrlar: List<KbLabAosr>)
data class KbSorovObyekt(val id: Long, val nom: String)
/** Yangi sinov so'rovi formasi uchun: faol aloqalar (laboratoriya roli), sinov turlari, obyektlar. */
data class KbSorovForma(val aloqalar: List<KbAloqa>, val turlar: List<KbSinovTuri>, val obyektlar: List<KbSorovObyekt>)

/** Sayt `SinovSorovYubor`: «Kimga» faqat faol aloqadagi «laboratoriya» roli. */
fun kbLabAloqalari(royxat: List<KbAloqa>): List<KbAloqa> = royxat.filter { it.holat == "faol" && it.qarshiRol.trim().lowercase() == "laboratoriya" }

/** Sayt «So'rov yuborish» tugmasi qoidasi: aloqa tanlangan va (qayta sinov yoki sinov turi tanlangan). Obyekt har doim kerak (server `obyekt_id` ni sayt kontekstidan oladi). */
fun kbSorovTayyor(aloqaId: Long?, obyektId: Long?, sinovTuri: String?, qayta: Boolean): Boolean = aloqaId != null && obyektId != null && (qayta || !sinovTuri.isNullOrBlank())

data class KbProtokolYuklash(
    val aloqaId: Long, val obyektId: Long, val sinovTuri: String?, val aosrId: Long?, val namuna: String, val natija: String, val protokolRaqam: String, val protokolSana: String,
    val xulosa: String, val maydon: Map<String, String>, val maydonTurlari: Map<String, String>, val namunaSoni: Int?, val bartarafMuddati: String?, val hujjatlar: List<Long>, val aslSorovId: Long?,
)

/** Sayt `maydonYuki`: bo'sh qiymat tushadi, `son` maydon raqam bo'lib ketadi (o'qib bo'lmasa matn qoladi). */
internal fun maydonJson(qiymat: Map<String, String>, turlar: Map<String, String>): JsonObject = buildJsonObject {
    for ((k, v0) in qiymat) {
        val v = v0.trim()
        if (v.isEmpty()) continue
        if (turlar[k] == "son") { val d = v.replace(" ", "").replace(',', '.').toDoubleOrNull(); if (d != null) { put(k, if (d % 1.0 == 0.0 && abs(d) < 1e15) JsonPrimitive(d.toLong()) else JsonPrimitive(d)) } else put(k, v) } else put(k, v)
    }
}

/** Sayt `maydonXatosi`: majburiy bo'sh yoki `son` maydon raqam emas. Birinchi xato matni yoki null. */
fun kbMaydonXatosi(maydonlar: List<KbMaydon>, qiymat: Map<String, String>): String? {
    for (m in maydonlar) {
        val v = (qiymat[m.kalit] ?: "").trim()
        if (m.majburiy && v.isEmpty()) return "To‘ldirilmagan: ${m.nom}"
        if (v.isNotEmpty() && m.tur == "son" && v.replace(" ", "").replace(',', '.').toDoubleOrNull() == null) return "Son kerak: ${m.nom}"
    }
    return null
}

/** Sayt `tekshiruvXulosa`: yakunlashdan oldingi tekshiruv (serverdagi qoidaning nusxasi — foydalanuvchiga oldindan aytish uchun). */
data class KbXulosa(val mos: Int, val mosEmas: Int, val yoq: Int, val muammolar: List<String>) { val tayyor: Boolean get() = muammolar.isEmpty() }
fun kbXulosa(bandlar: List<KbBand>): KbXulosa {
    var mos = 0; var mosEmas = 0; var yoq = 0
    val m = mutableListOf<String>()
    for (x in bandlar) when (x.natija) {
        "mos" -> mos++
        "mos_emas" -> { mosEmas++; if (x.izoh.trim().length < 3) m += "«${x.nom}»: nima to‘g‘ri emasligini yozing"; if (x.hujjatlar.isEmpty()) m += "«${x.nom}»: foto qo‘shing" }
        else -> yoq++
    }
    if (mos + mosEmas == 0) m += "Hech bo‘lmasa bitta bandni tekshiring"
    return KbXulosa(mos, mosEmas, yoq, m)
}

/** Taklif qilinadigan bartaraf muddati (kun): kritik 3, qolgani 7 (sayt `muddatKunTaklif`). */
fun kbMuddatTaklif(muhimlik: String?): Int = if (muhimlik == "kritik") 3 else 7

/** Pul/son ko'rinishi: null = noma'lum -> «—» (0 emas). Mingliklar bo'shliq bilan, kasr (agar bor) 2 xona. */
fun kbPul(v: Double?): String {
    if (v == null || v.isNaN() || v.isInfinite()) return "—"
    val c = (abs(v) * 100).roundToLong()
    val butun = (c / 100).toString()
    val guruh = butun.reversed().chunked(3).joinToString(" ").reversed()
    val kasr = (c % 100).toInt()
    return (if (v < 0 && c != 0L) "-" else "") + guruh + (if (kasr == 0) "" else "," + kasr.toString().padStart(2, '0').trimEnd('0'))
}

/** A volume or a quantity: thousands with a space, up to [kasr] decimals, unknown = «—». Never the money format: it cuts 0.004 t to 0. */
fun kbHajm(v: Double?, kasr: Int = 6): String {
    if (v == null || v.isNaN() || v.isInfinite()) return "—"
    var birlik = 1L
    repeat(kasr) { birlik *= 10 }
    val c = (abs(v) * birlik).roundToLong()
    val butun = (c / birlik).toString().reversed().chunked(3).joinToString(" ").reversed()
    val qoldiq = (c % birlik).toString().padStart(kasr, '0').trimEnd('0')
    return (if (v < 0 && c != 0L) "-" else "") + butun + (if (qoldiq.isEmpty() || c % birlik == 0L) "" else ",$qoldiq")
}

// ---------------------------------------------------------------- so'rov tanalari (sayt bilan bir xil)
object KbBody {
    private fun band(b: KbBand) = buildJsonObject {
        put("kod", b.kod); put("nom", b.nom); put("natija", b.natija); put("izoh", b.izoh); put("muhimlik", b.muhimlik)
        put("document_ids", buildJsonArray { b.hujjatlar.forEach { add(JsonPrimitive(it)) } })
    }
    private fun JsonObjectBuilderPutNull(b: kotlinx.serialization.json.JsonObjectBuilder, k: String, v: String?) { if (v.isNullOrEmpty()) b.put(k, JsonNull) else b.put(k, v) }

    fun tekshiruvYoz(kid: Long, y: KbTekshiruvYozuv, opId: String): JsonObject = buildJsonObject {
        put("amal", "tekshiruv_yoz"); put("kompaniya_id", kid)
        if (y.id != null) put("id", y.id) else put("id", JsonNull)
        if (y.aloqaId != null) put("aloqa_id", y.aloqaId) else put("aloqa_id", JsonNull)
        put("obyekt_id", y.obyektId); JsonObjectBuilderPutNull(this, "sana", y.sana); put("ish_turi", y.ishTuri); JsonObjectBuilderPutNull(this, "joy", y.joy)
        put("bandlar", buildJsonArray { y.bandlar.forEach { add(band(it)) } })
        JsonObjectBuilderPutNull(this, "izoh", y.izoh); put("yakunla", y.yakunla)
        if (y.muddatKun != null) put("muddat_kun", y.muddatKun) else put("muddat_kun", JsonNull)
        put("operation_id", opId)
    }
    fun nazoratQaror(kid: Long, taqdimId: Long, qaror: String, izoh: String?, opId: String? = null) = buildJsonObject {
        put("amal", "nazorat_qaror"); put("kompaniya_id", kid); put("taqdim_id", taqdimId); put("qaror", qaror)
        izoh?.trim()?.takeIf { it.isNotEmpty() }?.let { put("izoh", it.take(2000)) }; if (opId != null) put("operation_id", opId)
    }
    fun tolovXabar(kid: Long, obyektId: Long, summa: Double, sana: String, forma3Id: Long?, hujjatRaqam: String?, izoh: String?, opId: String) = buildJsonObject {
        put("amal", "tolov_xabar"); put("kompaniya_id", kid); put("obyekt_id", obyektId); put("summa", summa); put("sana", sana)
        if (forma3Id != null) put("forma3_id", forma3Id) else put("forma3_id", JsonNull)
        JsonObjectBuilderPutNull(this, "hujjat_raqam", hujjatRaqam); JsonObjectBuilderPutNull(this, "izoh", izoh); put("operation_id", opId)
    }
    fun tolovXabarBekor(kid: Long, tolovId: Long) = buildJsonObject { put("amal", "tolov_xabar_bekor"); put("kompaniya_id", kid); put("tolov_id", tolovId) }

    fun labNatija(kid: Long, p: KbLabNatijaYuborish) = buildJsonObject {
        put("amal", "natija"); put("kompaniya_id", kid); put("murojaat_id", p.murojaatId); put("versiya", p.versiya); put("natija", p.natija)
        put("protokol_raqam", p.protokolRaqam); JsonObjectBuilderPutNull(this, "protokol_sana", p.protokolSana)
        put("maydon", maydonJson(p.maydon, p.maydonTurlari))
        JsonObjectBuilderPutNull(this, "xulosa", p.xulosa); JsonObjectBuilderPutNull(this, "summa", p.summa)
        JsonObjectBuilderPutNull(this, "invoys_raqam", p.invoysRaqam); JsonObjectBuilderPutNull(this, "invoys_sana", p.invoysSana); JsonObjectBuilderPutNull(this, "bartaraf_muddati", p.bartarafMuddati)
        put("document_ids", buildJsonArray { p.hujjatlar.forEach { add(JsonPrimitive(it)) } })
    }
    fun protokolYukla(kid: Long, p: KbProtokolYuklash, opId: String) = buildJsonObject {
        put("amal", "protokol_yukla"); put("kompaniya_id", kid); put("aloqa_id", p.aloqaId); put("obyekt_id", p.obyektId)
        JsonObjectBuilderPutNull(this, "sinov_turi", p.sinovTuri)
        if (p.aosrId != null) put("aosr_id", p.aosrId) else put("aosr_id", JsonNull)
        put("qator_id", JsonNull); JsonObjectBuilderPutNull(this, "namuna", p.namuna); put("natija", p.natija)
        put("protokol_raqam", p.protokolRaqam); JsonObjectBuilderPutNull(this, "protokol_sana", p.protokolSana); JsonObjectBuilderPutNull(this, "xulosa", p.xulosa)
        put("maydon", maydonJson(p.maydon, p.maydonTurlari))
        if (p.namunaSoni != null) put("namuna_soni", p.namunaSoni) else put("namuna_soni", JsonNull)
        JsonObjectBuilderPutNull(this, "bartaraf_muddati", p.bartarafMuddati)
        put("document_ids", buildJsonArray { p.hujjatlar.forEach { add(JsonPrimitive(it)) } })
        if (p.aslSorovId != null) put("asl_sorov_id", p.aslSorovId) else put("asl_sorov_id", JsonNull)
        put("izoh", JsonNull); put("operation_id", opId)
    }
    /** Sayt `sorovYubor`: bo'sh matn maydonlari `null`; qayta sinovda `sinov_turi` yo'q (server asl so'rovdan oladi). */
    fun sorovYarat(kid: Long, p: KbSorovYuborish, opId: String) = buildJsonObject {
        put("amal", "sorov_yarat"); put("kompaniya_id", kid); put("aloqa_id", p.aloqaId)
        JsonObjectBuilderPutNull(this, "sinov_turi", if (p.aslSorovId != null) null else p.sinovTuri)
        if (p.obyektId != null) put("obyekt_id", p.obyektId) else put("obyekt_id", JsonNull)
        if (p.aosrId != null) put("aosr_id", p.aosrId) else put("aosr_id", JsonNull)
        if (p.qatorId != null) put("qator_id", p.qatorId) else put("qator_id", JsonNull)
        JsonObjectBuilderPutNull(this, "konstruksiya", p.konstruksiya); JsonObjectBuilderPutNull(this, "joy", p.joy)
        if (p.namunaSoni != null) put("namuna_soni", p.namunaSoni) else put("namuna_soni", JsonNull)
        JsonObjectBuilderPutNull(this, "muddat", p.muddat); JsonObjectBuilderPutNull(this, "izoh", p.izoh)
        put("majburiy", p.majburiy)
        if (p.aslSorovId != null) put("asl_sorov_id", p.aslSorovId) else put("asl_sorov_id", JsonNull)
        put("operation_id", opId)
    }
    fun protokolQayta(kid: Long, murojaatId: Long, opId: String) = buildJsonObject {
        put("amal", "protokol_qayta_yubor"); put("kompaniya_id", kid); put("murojaat_id", murojaatId); put("izoh", JsonNull); put("operation_id", opId)
    }
}

/** Server xato kodlari -> sayt matnlari (`t2-nazorat.ts` XATO); qolganini serverning o'z matni yoki umumiy matn beradi. */
fun kbXatoKaliti(code: String?): String? = when (code) {
    "FOTO_KERAK" -> "Nomuvofiq band uchun foto va izoh shart"
    "FOTO_BEGONA" -> "Foto sizning kompaniyangizniki emas yoki hali saqlanmagan"
    "OBYEKT_YOPIQ" -> "Bu obyekt sizga ochilmagan"
    "ALOQA_YOQ" -> "Faol aloqa topilmadi"
    "IZOH_KERAK" -> "Nomuvofiq band uchun nima to‘g‘ri emasligini yozing"
    "BOSH" -> "Hech bo‘lmasa bitta bandni tekshiring"
    else -> null
}

// ---------------------------------------------------------------- API

/*
 * Bitim kabinetlari (subpudratchi, subpudrat, yetkazuvchi, tender, tender-ochiq) uchun yagona API qatlami: Windows va Android bir xil kodni ishlatadi.
 * Yangi endpoint YO'Q: hammasi saytning o'z manzillari (/api/tomon, /api/sb, /api/sb-yoz, /api/tender-p1) va SAYT yuboradigan aynan shu so'rov tanalari.
 * Bu fayl pul/hajm HISOBLAMAYDI: faqat server bergan qiymatni ko'rsatish uchun o'qiydi (null = noma'lum, "—").
 */

/** Server `code` -> sayt matni (t2-tender.ts TENDER_XATO_XABARI va t2-buyurtma.ts BUYURTMA_XATO_XABARI bilan bir xil so'zlar, tarjima kaliti sifatida). */
val KABINET_XATO: Map<String, String> = mapOf(
    "STIR_TASDIQ_KERAK" to "Tender faqat STIR i tasdiqlangan kompaniyalar uchun. Kompaniya profilida STIR ni kiriting — administrator tekshiradi.",
    "VERSIYA_ESKI" to "Ma’lumot boshqa joyda o‘zgartirilgan. Sahifani yangilang.",
    "HOLAT" to "Holat bu amalga mos emas.",
    "MUDDAT_OTGAN" to "Muddat o‘tgan.",
    "MUDDAT_OTMAGAN" to "Takliflarni ochish uchun muddat tugashi kerak.",
    "MUDDAT_KERAK" to "Avval taklif qabul qilish muddatini kiriting.",
    "IZOH_KERAK" to "Sababni yozing.",
    "ASOS_KERAK" to "G‘olib tanlash asosini yozing (kamida 10 belgi).",
    "MEYOR_YIGINDI" to "Ball usulida mezon vaznlari yig‘indisi 100 bo‘lishi va narx mezoni bo‘lishi kerak.",
    "QATORLAR_YOQ" to "Kamida bitta pozitsiya kerak.",
    "ALOQA_YOQ" to "Tanlangan yetkazuvchi bilan faol aloqa yo‘q.",
    "ALOQA_KERAK" to "G‘olib bilan avval aloqa o‘rnating.",
    "ALOQA_YOPIQ" to "Yetkazuvchi bilan aloqa yopilgan.",
    "QATOR_BAND" to "Bu pozitsiya allaqachon g‘olibga berilgan.",
    "QATOR_NARX" to "Har pozitsiya uchun narxni kiriting (narxsiz pozitsiya yuborilmaydi).",
    "SAVOL_YOPIQ" to "Savol berish muddati tugagan.",
    "JAVOB_BOR" to "Bu savolga javob berilgan.",
    "BAHO_BOR" to "Bu buyurtma baholangan.",
    "RAUND_CHEGARA" to "Qayta raundlar soni cheklangan.",
    "SHARTNOMA_BEGONA" to "Shartnoma topilmadi.",
    "OLISH_KERAK" to "Qayerdan olib ketilishini kiriting.",
    "OTISH_TAQIQ" to "Bu qadamni hozir bajarib bo‘lmaydi.",
    "TOPILMADI" to "Topilmadi yoki sizga ochiq emas.",
    "PERMISSION_DENIED" to "Bu amal uchun ruxsat yo‘q.",
)

/** Foydalanuvchiga ko'rinadigan xato matni: avval sayt jadvali, so'ng serverning o'z xabari, so'ng umumiy. */
fun KOut.Fail.kabMatn(t: (String) -> String): String = when (kind) {
    KFail.OFFLINE, KFail.STEP_UP -> matn(t)
    else -> code?.let { KABINET_XATO[it] }?.let(t) ?: (if (kind == KFail.OTHER) message else null) ?: matn(t).ifBlank { t(XATO_UMUMIY) }
}

/**
 * HTTP javobi -> turli javob. [yassi] = sb-yoz/tomon yozuvlari: tekis javob, sayt `!r.ok || r.code` ni xato deb biladi.
 * O'qishlar: `natija.ok:false` ham xato (kodi natijadan olinadi).
 */
internal fun <T> KRes.kabOut(yassi: Boolean = false, parse: (JsonObject) -> T?): KOut<T> {
    if (status == 0) return KOut.Fail(KFail.OFFLINE)
    val o = body.obj()
    val nat = o?.get("natija").obj()
    val kod = o?.get("code").str() ?: nat?.get("code").str() ?: code
    val yomon = !ok || o == null || o["ok"].bool() == false || nat?.get("ok").bool() == false || (yassi && o["code"].str() != null)
    if (!yomon) return parse(o!!)?.let { KOut.Ok(it) } ?: KOut.Fail(KFail.OTHER, "BAD_ANSWER")
    val msg = o?.get("xabar").str() ?: o?.get("error").str() ?: o?.get("sabab").str()
    val kind = when {
        kod == STEP_UP_CODE -> KFail.STEP_UP
        kod == "VERSIYA_ESKI" || kod == "STALE_VERSION" || status == 409 -> KFail.STALE
        kod == "PERMISSION_DENIED" || kod == "AUTHORIZATION_DENIED" || status == 403 -> KFail.FORBIDDEN
        else -> KFail.OTHER
    }
    return KOut.Fail(kind, kod, msg)
}

// ------------------------------------------------------------------ ko'rsatish yordamchilari (hisob emas)

/** Server bergan sonni ko'rsatish: null = "—" (0 emas). Faqat ming ajratgich va ortiqcha nollarsiz kasr. */
fun son(d: Double?): String {
    if (d == null) return "—"
    val tiyin = (abs(d) * 100).roundToLong()
    val butun = (tiyin / 100).toString()
    val kasr = (tiyin % 100).toInt()
    val g = buildString { butun.forEachIndexed { i, c -> if (i > 0 && (butun.length - i) % 3 == 0) append(' '); append(c) } }
    val k = if (kasr == 0) "" else "," + kasr.toString().padStart(2, '0').trimEnd('0')
    return (if (d < 0 && tiyin != 0L) "-" else "") + g + k
}

/** Epoch kun -> `YYYY-MM-DD` (grigorian). */
fun epochKunIso(z0: Long): String {
    val z = z0 + 719468
    val era = (if (z >= 0) z else z - 146096) / 146097
    val doe = z - era * 146097
    val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val d = doy - (153 * mp + 2) / 5 + 1
    val m = if (mp < 10) mp + 3 else mp - 9
    val y = yoe + era * 400 + (if (m <= 2) 1 else 0)
    return y.toString().padStart(4, '0') + "-" + m.toString().padStart(2, '0') + "-" + d.toString().padStart(2, '0')
}

/** Sayt `lokaldanIso` o'rniga: sana (YYYY-MM-DD) -> O'zbekiston vaqti (+05:00) bilan kun oxiri. */
fun muddatIso(sana: String): String? = sana.takeIf { Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(it) }?.let { "${it}T23:59:00+05:00" }

/** Matn -> manfiy bo'lmagan son (saytdagi `son()`); vergul nuqta. */
fun sonOqi(v: String): Double? = v.trim().replace(',', '.').takeIf { it.isNotEmpty() }?.toDoubleOrNull()?.takeIf { it >= 0 && it.isFinite() }

// ------------------------------------------------------------------ modellar

data class Aloqa(val id: Long, val holat: String, val menRol: String, val qarshiRol: String, val qarshiNom: String, val qarshiKompaniyaId: Long?)
data class Obyekt(val id: Long, val nom: String)
data class Shartnoma(val id: Long, val raqam: String)

data class SubIsh(
    val id: Long, val aloqaId: Long, val gcNom: String, val obyektId: Long, val obyektNom: String, val kod: String?, val nom: String?, val birlik: String?,
    val hajm: Double?, val narx: Double?, val qqsFoiz: Double?, val qabulHajm: Double?, val kutilayotgan: Double?, val qoralama: Double?,
)
data class SubAkt(
    val id: Long, val aloqaId: Long, val obyektId: Long, val obyektNom: String, val oy: String, val raqam: String?, val holat: String, val taqdimId: Long?,
    val qarorIzoh: String?, val subNom: String, val gcNom: String, val qatorSoni: Long?, val jamiQqsSiz: Double?,
)
data class SubTolov(val aktId: Long, val oy: String, val obyektNom: String, val gcNom: String, val ruxsat: Boolean, val jamiQqsSiz: Double?, val shartnomaQabulQqsSiz: Double?, val tolangan: Double?)
data class SubTopshiriq(
    val id: Long, val aloqaId: Long, val subNom: String, val kod: String?, val nom: String?, val birlik: String?, val hajm: Double?, val narx: Double?,
    val qabulHajm: Double?, val kutilayotgan: Double?,
)
data class SubKunAkt(val aktId: Long, val oy: String, val holat: String, val obyektNom: String, val subNom: String, val gcNom: String, val tomon: String, val kutilmoqda: Long, val qabul: Long, val rad: Long)
data class SubKunYozuv(val operationId: String, val sana: String, val hajm: Double?, val izoh: String?, val qaror: String, val sabab: String?)
data class SubKunQator(val id: Long, val topshiriqId: Long, val kod: String?, val nom: String?, val birlik: String?, val aktHajm: Double?, val kunlar: List<SubKunYozuv>, val qabulJami: Double?)
data class SubOyXulosa(val oy: String, val aktlar: List<SubKunAkt>, val pudratchilar: List<Triple<String, Long, Double?>>)

data class TRoyxat(
    val id: Long, val raqam: String?, val nom: String, val tur: String, val holat: String, val effektivHolat: String, val doira: String, val muddat: String?,
    val raund: Long, val versiya: Long, val valyuta: String, val egasi: Boolean, val egasiNom: String?, val byudjetQqsBilan: Double?,
    val qatorSoni: Long, val takliflarSoni: Long?, val meningTaklifHolat: String?,
)
data class TRoyxatSahifa(val qatorlar: List<TRoyxat>, val keyingiId: Long?)
data class TQator(
    val id: Long, val qatorNo: Long, val lotNo: Long, val nom: String, val birlik: String, val miqdor: Double?, val yetkazishJoyi: String?, val yutganim: Boolean?, val golibTaklifQatorId: Long?,
    val talabSana: String? = null, val spets: String? = null, val zayavkaId: Long? = null, val resursKodi: String? = null,
)
data class TTaklifQator(val rfqQatorId: Long, val taklifQatorId: Long, val narx: Double?, val muddatKun: Long?, val mavjudMiqdor: Double? = null)
data class TTaklif(
    val id: Long, val nom: String?, val holat: String, val versiya: Long, val yetkazishNarx: Double?, val qqsFoiz: Double?, val tolovSharti: String?, val amalKun: Long?,
    val kafolatOy: Long?, val izoh: String?, val qatorlar: List<TTaklifQator>,
    val yetkazuvchiKompaniyaId: Long = 0L, val reyting: Double? = null,
)
/** Server bergan qo'lda/avto baho (tender_tafsilot_v2 `baholar`): faqat to'lov sharti balli qayta ishlatiladi (saytdagi TenderTaqqos `qolda`). */
data class TBaho(val taklifId: Long, val raund: Long, val ballar: Map<String, Double>)
data class TYetkazuvchi(val kompaniyaId: Long, val nom: String, val reytingBall: Double?)
data class TSavol(val id: Long, val savol: String, val javob: String?, val ommaviy: Boolean, val meniki: Boolean, val savolNom: String?)
data class TBuyurtma(val id: Long, val holat: String, val ijrochiNom: String?, val summaNdsSiz: Double?, val baho: Double?)
data class TTafsilot(
    val egasi: Boolean, val ochilgan: Boolean, val ruxsatYoz: Boolean, val ruxsatTasdiq: Boolean,
    val id: Long, val raqam: String?, val nom: String, val tur: String, val holat: String, val effektivHolat: String, val doira: String, val muddat: String?,
    val izoh: String?, val tolovSharti: String?, val valyuta: String, val qqsFoiz: Double?, val raund: Long, val versiya: Long, val byudjetQqsBilan: Double?,
    val golibAsos: String?, val shartnomaId: Long?, val obyektId: Long?, val baholashUsuli: String,
    val qatorlar: List<TQator>, val takliflarSoni: Long?, val takliflar: List<TTaklif>, val savollar: List<TSavol>, val buyurtmalar: List<TBuyurtma>,
    val savolMuddat: String? = null, val byudjetKorsatish: Boolean = false, val meyor: Map<String, Double> = emptyMap(), val qabulKompaniyaIdlar: List<Long> = emptyList(),
    val baholar: List<TBaho> = emptyList(),
)

data class BRoyxat(
    val id: Long, val holat: String, val bosqich: String?, val summaNdsSiz: Double?, val versiya: Long, val xaridorId: Long, val ijrochiId: Long, val qatorSoni: Long,
)
data class BQator(val id: Long, val nom: String, val birlik: String, val miqdor: Double?, val qabulMiqdor: Double?)
data class BTolov(val buyurtmaId: Long, val xaridorNom: String, val ruxsat: Boolean, val qarzQqsBilan: Double?, val tolovHolati: String?)

/** Yozishning javobi: yangi id/versiya (saytdagi `r.id`, `r.versiya`). */
data class YozNatija(val id: Long?, val versiya: Long?)

// ------------------------------------------------------------------ holat mashinalari (sayt bilan bir xil jadvallar, pul emas)

object TenderHolatlar {
    val OTISHLAR: List<Pair<String, String>> = listOf(
        "qoralama" to "tasdiqlashda", "tasdiqlashda" to "qoralama", "tasdiqlashda" to "elon",
        "elon" to "takliflar_yopildi", "elon" to "baholash", "takliflar_yopildi" to "baholash",
        "baholash" to "elon", "baholash" to "golib_tanlandi", "baholash" to "yopildi",
        "golib_tanlandi" to "shartnoma", "golib_tanlandi" to "bajarilmoqda", "shartnoma" to "bajarilmoqda",
        "bajarilmoqda" to "yopildi", "golib_tanlandi" to "yopildi",
        "qoralama" to "bekor", "tasdiqlashda" to "bekor", "elon" to "bekor", "takliflar_yopildi" to "bekor", "baholash" to "bekor",
        "golib_tanlandi" to "bekor", "shartnoma" to "bekor", "bajarilmoqda" to "bekor",
    )
    fun otishMumkin(dan: String, ga: String) = OTISHLAR.any { it.first == dan && it.second == ga }
    fun izohKerak(dan: String, ga: String) = ga == "qoralama" || ga == "takliflar_yopildi" || ga == "bekor" || (ga == "yopildi" && dan == "baholash")

    /** Muddati o'tgan `elon` = `takliflar_yopildi` (server ham shunday ko'rsatadi). [muddatOtdi] = muddat <= hozir, qurilma soati bilan. */
    fun effektiv(holat: String, muddatOtdi: Boolean) = if (holat == "elon" && muddatOtdi) "takliflar_yopildi" else holat

    /** Xaridor tugmalari (TenderTafsilot `harakatlar`). */
    fun harakatlar(holat: String, yoz: Boolean, tasdiq: Boolean, muddatOtdi: Boolean): List<String> {
        val r = mutableListOf<String>()
        fun y(h: String) { if (yoz) r += h }
        fun t(h: String) { if (tasdiq) r += h }
        when (holat) {
            "qoralama" -> { y("tahrir"); y("tasdiqga"); t("bekor") }
            "tasdiqlashda" -> { t("elon"); t("qaytarish"); t("bekor") }
            "elon" -> { if (muddatOtdi) t("ochish") else t("erta_yopish"); t("bekor") }
            "takliflar_yopildi" -> { t("ochish"); t("bekor") }
            "baholash" -> { y("baholash_saqlash"); t("raund"); t("golib"); t("yopish"); t("bekor") }
            "golib_tanlandi" -> { y("shartnoma"); y("bajarilmoqda"); t("yopish"); t("bekor") }
            "shartnoma" -> { y("bajarilmoqda"); t("bekor") }
            "bajarilmoqda" -> { t("yopish"); t("bekor") }
        }
        return r
    }

    /** harakat -> `tender_otish_v1.ga` (g'olib / raund / tahrir / baholash alohida oqim). */
    val HARAKAT_GA: Map<String, String> = mapOf(
        "tasdiqga" to "tasdiqlashda", "qaytarish" to "qoralama", "elon" to "elon", "erta_yopish" to "takliflar_yopildi", "ochish" to "baholash",
        "shartnoma" to "shartnoma", "bajarilmoqda" to "bajarilmoqda", "yopish" to "yopildi", "bekor" to "bekor",
    )
    fun taklifBerishMumkin(holat: String, muddatOtdi: Boolean) = effektiv(holat, muddatOtdi) == "elon"
}

object BuyurtmaHolatlar {
    /** Yetkazuvchi kabineti: har holatda bitta asosiy tugma. holat -> (ga, tugma matni). */
    val IJROCHI_QADAM: Map<String, Pair<String, String>> = mapOf(
        "yuborildi" to ("qabul_qilindi" to "Qabul qilish"),
        "qabul_qilindi" to ("bajarilmoqda" to "Bajarishni boshlash"),
        "bajarilmoqda" to ("tayyor" to "Tayyor"),
        "tayyor" to ("topshirildi" to "Topshirdim"),
    )
    val NOMI: Map<String, String> = mapOf(
        "yuborildi" to "Yuborildi", "qabul_qilindi" to "Qabul qilindi", "rad" to "Rad etildi", "bajarilmoqda" to "Bajarilmoqda", "tayyor" to "Tayyor",
        "topshirildi" to "Topshirildi", "qabul_qilindi_yakuniy" to "Xaridor qabul qildi", "qisman" to "Qisman qabul qilindi", "nizo" to "Nizo", "bekor" to "Bekor qilindi",
    )
}

/** Qatorlar yozuvi: tender yaratish/tahrirlash. */
data class TQatorYozuv(
    val nom: String, val birlik: String, val miqdor: Double, val lotNo: Int? = null,
    val talabSana: String? = null, val yetkazishJoyi: String? = null, val spets: String? = null, val zayavkaId: Long? = null, val resursKodi: String? = null,
)
/** `tender_saqla_v1` to'liq so'rovi (saytdagi TenderTahrir.saqla): yangi va tahrir bitta shakl. [qabul] faqat doira=taklif bo'lganda yuboriladi, aks holda null. */
data class TSaqla(
    val rfqId: Long?, val kutilgan: Long?, val tur: String, val doira: String, val qabul: List<Long>?, val obyektId: Long?, val muddat: String?,
    val sarlavha: String, val izoh: String?, val byudjet: Double?, val byudjetKorsat: Boolean, val qqsFoiz: Double, val valyuta: String, val usuli: String,
    val meyor: Map<Mezon, Double>, val savolMuddat: String?, val tolovSharti: String?, val qatorlar: List<TQatorYozuv>,
)
data class TTaklifYozuvQator(val rfqQatorId: Long, val narx: Double, val muddatKun: Int?)
data class TTaklifShart(val qqsFoiz: Double, val yetkazishNarx: Double?, val tolovSharti: String?, val amalKun: Int?, val kafolatOy: Int?)

// ------------------------------------------------------------------ so'rov tanalari (BITTA joyda: testlar saytdagi shaklni qotiradi)

object KabBody {
    private fun yoz(amal: String, kid: Long, opId: String?, blok: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit = {}) = buildJsonObject {
        put("amal", amal); put("kompaniya_id", kid); if (opId != null) put("operation_id", opId); blok()
    }
    fun soro(soro: String, kid: Long, blok: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit = {}) = buildJsonObject { put("soro", soro); put("kompaniya_id", kid); blok() }

    // ---- tomon (subpudrat)
    fun subAktYoz(kid: Long, aloqaId: Long, obyektId: Long, oy: String, aktId: Long?, izoh: String?, qatorlar: List<Pair<Long, Double>>, opId: String) = buildJsonObject {
        put("amal", "sub_akt_yoz"); put("kompaniya_id", kid)
        put("aloqa_id", aloqaId); put("obyekt_id", obyektId); put("oy", oy)
        put("qatorlar", buildJsonArray { qatorlar.forEach { (t, h) -> add(buildJsonObject { put("topshiriq_id", t); put("hajm", h) }) } })
        put("akt_id", aktId); put("raqam", null as String?); put("izoh", izoh?.ifBlank { null }); put("operation_id", opId)
    }
    fun subAktYubor(kid: Long, aktId: Long, izoh: String?, opId: String) = buildJsonObject {
        put("amal", "sub_akt_yubor"); put("kompaniya_id", kid); put("sub_akt_id", aktId); put("izoh", izoh?.ifBlank { null }); put("operation_id", opId)
    }
    fun subAktQaytar(kid: Long, aktId: Long, sabab: String?) = buildJsonObject {
        put("amal", "sub_akt_qaytar"); put("kompaniya_id", kid); put("sub_akt_id", aktId); put("sabab", sabab?.ifBlank { null })
    }
    fun subQaror(kid: Long, taqdimId: Long, qaror: String, izoh: String?) = buildJsonObject {
        put("amal", "sub_qaror"); put("kompaniya_id", kid); put("taqdim_id", taqdimId); put("qaror", qaror); put("izoh", izoh?.ifBlank { null })
    }
    fun subTopshiriqBekor(kid: Long, topshiriqId: Long) = buildJsonObject { put("amal", "sub_topshiriq_bekor"); put("kompaniya_id", kid); put("topshiriq_id", topshiriqId) }
    fun subKunHisobot(kid: Long, topshiriqId: Long, sana: String, hajm: Double, izoh: String?, opId: String) = buildJsonObject {
        put("amal", "sub_kun_hisobot"); put("kompaniya_id", kid); put("topshiriq_id", topshiriqId); put("sana", sana); put("hajm", hajm)
        put("izoh", izoh?.ifBlank { null }); put("foto_idlar", buildJsonArray { }); put("operation_id", opId)
    }
    fun subKunQaror(kid: Long, qatorId: Long, kunOpId: String, qaror: String, sabab: String?) = buildJsonObject {
        put("amal", "sub_kun_qaror"); put("kompaniya_id", kid); put("qator_id", qatorId); put("kun_operation_id", kunOpId); put("qaror", qaror); put("sabab", sabab?.ifBlank { null })
    }
    fun subAktQabulli(kid: Long, aktId: Long) = buildJsonObject { put("amal", "sub_akt_qabulli"); put("kompaniya_id", kid); put("sub_akt_id", aktId); put("bosh_olib_tashla", false) }

    // ---- tender (/api/sb o'qish)
    fun tenderRoyxat(kid: Long, yonalish: String, tur: String?, holat: String?, limit: Int?, keyinId: Long?) = soro("tender_royxat_v1", kid) {
        put("yonalish", yonalish); if (!tur.isNullOrBlank()) put("tur", tur); if (!holat.isNullOrBlank()) put("holat", holat)
        if (limit != null) put("limit", limit); if (keyinId != null) put("keyin_id", keyinId)
    }
    fun tenderTafsilot(kid: Long, rfqId: Long) = soro("tender_tafsilot_v2", kid) { put("rfq_id", rfqId) }
    fun obyektlar(kid: Long) = buildJsonObject { put("jadval", "t2_obyekt_jami"); put("filtr", "kompaniya_id=eq.$kid"); put("tartib", "nom.asc"); put("limit", 5000) }
    fun shartnomalar(kid: Long) = buildJsonObject { put("jadval", "t2_shartnoma"); put("filtr", "kompaniya_id=eq.$kid&holat=eq.faol"); put("tartib", "raqam.asc"); put("limit", 5000) }

    // ---- tender (/api/sb-yoz yozish)
    /** Saytdagi `tenderSaqla` (api/t2-tender.ts) tanasi: JSON.stringify `undefined` ni tashlaydi, `null` ni qoldiradi — shu qoida. */
    fun tenderSaqla(kid: Long, s: TSaqla, opId: String) = yoz("tender_saqla_v1", kid, opId) {
        put("rfq_id", s.rfqId); put("kutilgan_versiya", s.kutilgan); put("tur", s.tur); put("doira", s.doira)
        if (s.qabul != null) put("qabul_kompaniya_idlar", buildJsonArray { s.qabul.forEach { add(JsonPrimitive(it)) } }) else put("qabul_kompaniya_idlar", null as String?)
        put("obyekt_id", s.obyektId); put("muddat", s.muddat)
        put("maydonlar", buildJsonObject {
            put("sarlavha", s.sarlavha); if (!s.izoh.isNullOrBlank()) put("izoh", s.izoh)
            put("byudjet_qqs_bilan", s.byudjet); put("byudjet_korsatish", s.byudjetKorsat); put("qqs_foiz", s.qqsFoiz); put("valyuta", s.valyuta); put("baholash_usuli", s.usuli)
            put("meyor", buildJsonObject { MEZONLAR.forEach { m -> s.meyor[m]?.let { v -> put(m.kod, v) } } })
            put("savol_muddat", s.savolMuddat); if (!s.tolovSharti.isNullOrBlank()) put("tolov_sharti", s.tolovSharti)
        })
        put("qatorlar", buildJsonArray { s.qatorlar.forEach { q -> add(buildJsonObject {
            put("nom", q.nom); put("birlik", q.birlik); put("miqdor", q.miqdor); if (q.lotNo != null) put("lot_no", q.lotNo)
            if (q.talabSana != null) put("talab_sana", q.talabSana); if (q.yetkazishJoyi != null) put("yetkazish_joyi", q.yetkazishJoyi); if (q.spets != null) put("spets", q.spets)
            if (q.zayavkaId != null) put("zayavka_id", q.zayavkaId); if (q.resursKodi != null) put("resurs_kodi", q.resursKodi)
        }) } })
    }
    fun tenderYetkazuvchilar(kid: Long) = soro("tender_yetkazuvchilar_v1", kid)
    /** Saytdagi `sbZayavkalarOl`: t2_zayavka_royxat, kompaniya bo'yicha, yangisi birinchi. */
    fun zayavkalar(kid: Long) = buildJsonObject { put("jadval", "t2_zayavka_royxat"); put("filtr", "kompaniya_id=eq.$kid"); put("tartib", "created_at.desc"); put("limit", 1000) }
    /** Smeta bo'limlari (t2_daraxt, tur=rz): saytdagi `sbT2DaraxtOl` ustunlari, faqat bo'lim sarlavhalari (lotda narx ko'rsatilmaydi). */
    fun daraxtBolimlar(obyektId: Long) = buildJsonObject {
        put("jadval", "t2_daraxt"); put("filtr", "obyekt_id=eq.$obyektId&tur=eq.rz"); put("tartib", "tartib.asc,id.asc"); put("limit", 5000)
        put("ustunlar", "id,ota_id,daraja,tur,kod,nom,tartib")
    }
    /** `ballar`: taklif_id -> mezon -> ball. Saytdagi `ballSaqla`: faqat vaznli mezonlar yuboriladi. */
    fun tenderBaholashSaqla(kid: Long, rfqId: Long, kutilgan: Long, ballar: List<Pair<Long, Map<Mezon, Double>>>, opId: String) = yoz("tender_baholash_saqla_v1", kid, opId) {
        put("rfq_id", rfqId); put("kutilgan_versiya", kutilgan)
        put("ballar", buildJsonArray { ballar.forEach { (t, b) -> add(buildJsonObject { put("taklif_id", t); put("ballar", buildJsonObject { MEZONLAR.forEach { m -> b[m]?.let { v -> put(m.kod, v) } } }) }) } })
    }
    fun tenderOtish(kid: Long, rfqId: Long, kutilgan: Long, ga: String, izoh: String?, shartnomaId: Long?, opId: String) = yoz("tender_otish_v1", kid, opId) {
        put("rfq_id", rfqId); put("kutilgan_versiya", kutilgan); put("ga", ga); put("izoh", izoh?.ifBlank { null }); put("shartnoma_id", shartnomaId)
    }
    fun tenderRaund(kid: Long, rfqId: Long, kutilgan: Long, muddat: String, izoh: String, opId: String) = yoz("tender_raund_v1", kid, opId) {
        put("rfq_id", rfqId); put("kutilgan_versiya", kutilgan); put("muddat", muddat); put("izoh", izoh)
    }
    fun tenderTaklif(kid: Long, rfqId: Long, qatorlar: List<TTaklifYozuvQator>, izoh: String?, shart: TTaklifShart, opId: String) = yoz("tender_taklif_v2", kid, opId) {
        put("rfq_id", rfqId)
        put("qatorlar", buildJsonArray { qatorlar.forEach { q -> add(buildJsonObject { put("rfq_qator_id", q.rfqQatorId); put("narx", q.narx); put("muddat_kun", q.muddatKun) }) } })
        put("izoh", izoh?.ifBlank { null })
        put("shart", buildJsonObject {
            put("qqs_foiz", shart.qqsFoiz); put("yetkazish_narx", shart.yetkazishNarx)
            if (!shart.tolovSharti.isNullOrBlank()) put("tolov_sharti", shart.tolovSharti)
            put("amal_kun", shart.amalKun); put("kafolat_oy", shart.kafolatOy)
        })
    }
    fun tenderTaklifQaytar(kid: Long, taklifId: Long, kutilgan: Long, opId: String) = yoz("tender_taklif_qaytar_v2", kid, opId) { put("taklif_id", taklifId); put("kutilgan_versiya", kutilgan) }
    fun tenderSavolBer(kid: Long, rfqId: Long, savol: String, opId: String) = yoz("tender_savol_ber_v1", kid, opId) { put("rfq_id", rfqId); put("savol", savol) }
    fun tenderJavob(kid: Long, savolId: Long, javob: String, ommaviy: Boolean, opId: String) = yoz("tender_javob_v1", kid, opId) { put("savol_id", savolId); put("javob", javob); put("ommaviy", ommaviy) }
    /** tanlov: taklif_id -> shu takliflga berilgan pozitsiya idlari. */
    fun tenderGolib(kid: Long, rfqId: Long, kutilgan: Long, tanlov: List<Pair<Long, List<Long>>>, asos: String, yakun: Boolean, opId: String) = yoz("tender_golib_v2", kid, opId) {
        put("rfq_id", rfqId); put("kutilgan_versiya", kutilgan)
        put("tanlov", buildJsonArray { tanlov.forEach { (t, q) -> add(buildJsonObject { put("taklif_id", t); put("qator_idlar", buildJsonArray { q.forEach { add(kotlinx.serialization.json.JsonPrimitive(it)) } }) }) } })
        put("asos", asos); put("yakun", yakun)
    }
    fun tenderBahoBer(kid: Long, buyurtmaId: Long, ball: Double, opId: String) = yoz("tender_baho_ber_v1", kid, opId) { put("buyurtma_id", buyurtmaId); put("ball", ball); put("izoh", null as String?) }

    // ---- buyurtma (yetkazuvchi)
    fun buyurtmaRoyxat(kid: Long, yonalish: String) = yoz("buyurtma_royxat_v1", kid, null) { put("yonalish", yonalish) }
    fun buyurtmaTafsilot(kid: Long, id: Long) = yoz("buyurtma_tafsilot_v1", kid, null) { put("buyurtma_id", id) }
    fun buyurtmaTolov(kid: Long) = yoz("buyurtma_tolov_holati_v1", kid, null)
    fun buyurtmaOtish(kid: Long, id: Long, kutilgan: Long, holat: String, opId: String) = yoz("buyurtma_otish_v1", kid, opId) {
        put("buyurtma_id", id); put("kutilgan_versiya", kutilgan); put("holat", holat); put("bosqich", null as String?); put("izoh", null as String?)
    }
    fun buyurtmaOlish(kid: Long, id: Long, kutilgan: Long, manzil: String, opId: String) = yoz("buyurtma_olish_yoz_v1", kid, opId) {
        put("buyurtma_id", id); put("kutilgan_versiya", kutilgan); put("olish", buildJsonObject { put("manzil", manzil) })
    }

    // ---- /api/tender-p1 (ochiq tender)
    fun p1(amal: String, kid: Long, data: JsonObject, opId: String?) = buildJsonObject {
        put("amal", amal); put("kompaniya_id", kid); put("data", data); if (opId != null) put("operation_id", opId)
    }
    fun lotSmetadan(obyektId: Long, bolimId: Long?, tur: String, doira: String, muddat: String, nom: String?, izoh: String?) = buildJsonObject {
        put("obyekt_id", obyektId); put("bolim_id", bolimId); put("tur", tur); put("doira", doira); put("muddat", muddat)
        if (!nom.isNullOrBlank()) put("nom", nom); if (!izoh.isNullOrBlank()) put("izoh", izoh)
    }
}

// ------------------------------------------------------------------ API


class KabinetApi(private val tr: KTransport, val kompaniyaId: Long, private val newOp: () -> String) {
    private fun q(vararg p: Pair<String, Any?>): String = p.filter { it.second != null && it.second.toString().isNotBlank() }.joinToString("") { "&" + it.first + "=" + urlKod(it.second.toString()) }
    private suspend fun tomon(bolim: String, vararg p: Pair<String, Any?>) = tr.call("/api/tomon?bolim=$bolim&kompaniya_id=$kompaniyaId" + q(*p), "GET", null)
    private suspend fun lab(bolim: String, vararg p: Pair<String, Any?>) = tr.call("/api/laboratoriya?bolim=$bolim&kompaniya_id=$kompaniyaId" + q(*p), "GET", null)
    private suspend fun post(path: String, body: JsonObject) = tr.call(path, "POST", body)

    /** Server matni (`error`) yoki sayt kodi matni bilan: tarmoq/ruxsat/step-up turlari `out` da ajraladi. */
    private fun <T> KOut<T>.kod(): KOut<T> = if (this is KOut.Fail && message == null) copy(message = kbXatoKaliti(code)) else this

    // ---- nazorat pulti
    suspend fun nazoratUy(): KOut<KbNazoratUy> = tomon("nazorat_uy").out { o ->
        val d = o.natija() ?: return@out null
        val j = d["jami"].obj()
        KbNazoratUy(
            d["obyektlar"].arr().orEmpty().mapNotNull { e ->
                val x = e.obj() ?: return@mapNotNull null
                KbNazoratObyekt(x["obyekt_id"].lng() ?: return@mapNotNull null, x["ochiq_pred"].int(), x["tekshirishda"].int(), x["kechikkan"].int(), x["aosr_kutayotgan"].int(), x["f2_kutayotgan"].int(), x["oxirgi_tekshiruv"].str())
            },
            j?.let { KbNazoratJami(it["aosr_kutayotgan"].int(), it["f2_kutayotgan"].int(), it["pred_ochiq"].int(), it["pred_qayta_tekshiruv"].int(), it["pred_kechikkan"].int(), it["bugungi_tekshiruv"].int(), it["qoralama_tekshiruv"].int()) },
        )
    }

    suspend fun obyektlar(): KOut<List<KbObyekt>> = tomon("obyektlar").out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { e ->
            val x = e.obj() ?: return@mapNotNull null
            val sh = x["shartnoma"].obj(); val f2 = x["f2"].obj()
            KbObyekt(
                x["aloqa_id"].lng() ?: return@mapNotNull null, x["qarshi_kompaniya_id"].lng(), x["qarshi_nom"].str().orEmpty(), x["qarshi_rol"].str().orEmpty(), x["obyekt_id"].lng() ?: return@mapNotNull null,
                x["obyekt_nom"].str().orEmpty(), sh?.get("raqam").str(), sh?.get("jami_nds_bilan").dbl(), f2?.get("soni").int(), f2?.get("jami").dbl(), f2?.get("oxirgi_oy").str(), x["kutayotgan_taqdim"].int() ?: 0,
            )
        }
    }

    suspend fun labNatijalari(): KOut<List<KbLabNatija>> = lab("natija_royxat").out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { e ->
            val x = e.obj() ?: return@mapNotNull null
            KbLabNatija(x["id"].lng() ?: return@mapNotNull null, x["sinov_nom"].str().orEmpty(), x["natija"].str().orEmpty(), x["protokol_raqam"].str(), x["protokol_sana"].str(), x["xulosa"].str(), x["obyekt_nom"].str())
        }
    }

    suspend fun nazoratOlgan(): KOut<List<KbOlgan>> = tomon("nazorat_tayinlar").out { o ->
        val d = o.natija() ?: return@out null
        d["olgan"].arr().orEmpty().mapNotNull { e ->
            val x = e.obj() ?: return@mapNotNull null
            KbOlgan(x["id"].lng() ?: return@mapNotNull null, x["nomidan_nom"].str().orEmpty(), x["obyekt_nom"].str().orEmpty(), x["amallar"].arr().orEmpty().any { it.str() == "qaror" })
        }
    }

    // ---- tekshiruv + jurnal
    private fun bandlar(a: JsonArray?): List<KbBand> = a.orEmpty().mapNotNull { e ->
        val b = e.obj() ?: return@mapNotNull null
        KbBand(b["kod"].str() ?: return@mapNotNull null, b["nom"].str().orEmpty(), b["natija"].str() ?: "yoq", b["izoh"].str().orEmpty(), b["muhimlik"].str() ?: "yuqori", b["document_ids"].arr().orEmpty().mapNotNull { it.lng() })
    }
    private fun tekshiruv(x: JsonObject): KbTekshiruv? {
        val id = x["id"].lng() ?: return null
        val obyektId = x["obyekt_id"].lng() ?: return null
        return KbTekshiruv(
            id, x["sana"].str().orEmpty(), obyektId, x["obyekt_nom"].str(), x["aloqa_id"].lng(), x["ish_turi"].str().orEmpty(), x["joy"].str(),
            x["holat"].str().orEmpty(), x["natija"].str(), x["izoh"].str(), bandlar(x["bandlar"].arr()), x["predpisaniya_soni"].int() ?: 0,
        )
    }

    suspend fun tekshiruvlar(dan: String, gacha: String): KOut<List<KbTekshiruv>> = tomon("tekshiruvlar", "dan" to dan, "gacha" to gacha, "limit" to 500).out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { it.obj()?.let(::tekshiruv) }
    }

    suspend fun tekshiruvTafsilot(id: Long): KOut<KbTekshiruvTafsilot> = tomon("tekshiruv", "tekshiruv_id" to id).out { o ->
        val d = o.natija() ?: return@out null
        val t = d["tekshiruv"].obj()?.let(::tekshiruv) ?: return@out null
        KbTekshiruvTafsilot(
            t, d["fotolar"].arr().orEmpty().mapNotNull { it.obj()?.get("document_id").lng() },
            d["predpisaniyalar"].arr().orEmpty().mapNotNull { e ->
                val p = e.obj() ?: return@mapNotNull null
                KbPred(p["id"].lng() ?: return@mapNotNull null, p["sarlavha"].str().orEmpty(), p["holat"].str().orEmpty(), p["raund"].int() ?: 1, p["muddat"].str(), p["kechikkan"].bool() == true)
            },
        )
    }

    /** Qoralama saqlash yoki yakunlash. [opId] ekran ochilganda bir marta olinadi (takror bosish ikkinchi tekshiruv yaratmaydi). */
    suspend fun tekshiruvYoz(y: KbTekshiruvYozuv, opId: String): KOut<KbYozNatija> = post("/api/tomon", KbBody.tekshiruvYoz(kompaniyaId, y, opId)).out { o ->
        val d = o.natija() ?: return@out null
        KbYozNatija(d["id"].lng() ?: return@out null, d["holat"].str().orEmpty(), d["natija"].str(), d["predpisaniyalar"].arr()?.size ?: 0, d["predpisaniya_yaratilmadi"].bool() == true)
    }.kod()

    // ---- hujjat qarori (taqdimlar): texnadzor/vakil (nazorat_qaror) va buyurtmachi (qaror)
    private fun taqdim(x: JsonObject): KbTaqdim? {
        val id = x["id"].lng() ?: return null
        return KbTaqdim(
            id, x["aloqa_id"].lng(), x["resurs"].str().orEmpty(), x["nom"].str() ?: x["resurs"].str().orEmpty(), x["oy"].str(), x["summa"].dbl(), x["holat"].str().orEmpty(),
            x["qarshi_nom"].str(), x["obyekt_nom"].str(), x["obyekt_id"].lng(), x["taqdim_vaqti"].str(), x["qaror_izoh"].str(),
        )
    }
    suspend fun taqdimlar(): KOut<List<KbTaqdim>> = tomon("taqdimlar", "yonalish" to "kelgan", "limit" to 100).out { o -> (o["natija"].arr() ?: return@out null).mapNotNull { it.obj()?.let(::taqdim) } }

    suspend fun f2Tekshiruv(taqdimId: Long): KOut<KbF2Tekshiruv> = tomon("f2_tekshiruv", "taqdim_id" to taqdimId).out { o ->
        val d = o.natija() ?: return@out null
        val x = d["xulosa"].obj() ?: return@out null
        KbF2Tekshiruv(
            x["jami_qator"].int() ?: 0, x["yashirin_qator"].int() ?: 0, x["akt_yoq"].int() ?: 0, x["akt_kutmoqda"].int() ?: 0, x["hajm_oshgan"].int(),
            d["muammolar"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { KbMuammo(it["kod"].str(), it["nom"].str(), it["birlik"].str(), it["f2_hajm"].dbl(), it["fakt_hajm"].dbl(), it["muammo"].str().orEmpty()) } },
        )
    }

    suspend fun nazoratQaror(taqdimId: Long, qaror: String, izoh: String?): KOut<Unit> = post("/api/tomon", KbBody.nazoratQaror(kompaniyaId, taqdimId, qaror, izoh, newOp())).out { Unit }

    // ---- buyurtmachi
    suspend fun aloqalar(): KOut<List<KbAloqa>> = tomon("aloqalar").out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { e -> e.obj()?.let { KbAloqa(it["id"].lng() ?: return@mapNotNull null, it["holat"].str().orEmpty(), it["qarshi_nom"].str().orEmpty(), it["qarshi_rol"].str().orEmpty()) } }
    }

    suspend fun bugun(): KOut<KbBugun> = tomon("bugun").out { o ->
        val d = o.natija() ?: return@out null
        fun paket(x: JsonObject, k: String) = x[k].obj()?.get("qqs_bilan").dbl()
        fun paketTola(x: JsonObject, k: String): KbPaket? = x[k].obj()?.let { p -> KbPaket(p["qqs_bilan"].dbl(), p["ustamali"].dbl(), p["ustamasiz"].dbl()) }
        val k = d["kutayotgan"].obj()
        KbBugun(
            d["obyektlar"].arr().orEmpty().mapNotNull { e ->
                val x = e.obj() ?: return@mapNotNull null
                KbBugunObyekt(
                    x["aloqa_id"].lng() ?: return@mapNotNull null, x["obyekt_id"].lng() ?: return@mapNotNull null, x["obyekt_nom"].str().orEmpty(), x["qarshi_nom"].str().orEmpty(), x["shartnoma_raqam"].str(), x["shartnoma_summa"].dbl(),
                    paket(x, "smeta"), paket(x, "fakt"), paket(x, "f2"), x["f3"].obj()?.get("summa").dbl(), x["tolangan"].obj()?.get("summa").dbl(), x["qarz"].dbl(), x["xabar_kutilmoqda"].dbl(),
                    x["kutayotgan_taqdim"].int() ?: 0, x["ochiq_murojaat"].int() ?: 0,
                    paketTola(x, "smeta"), paketTola(x, "fakt"), paketTola(x, "f2"), x["tolangan"].obj() != null,
                )
            },
            KbKutish(
                (k?.get("taqdim").obj()?.values?.sumOf { it.int() ?: 0 }) ?: 0, k?.get("murojaat_menga_ochiq").int() ?: 0, k?.get("murojaat_tekshiruv").int() ?: 0, k?.get("murojaat_kechikkan").int() ?: 0,
                k?.get("tolov_xabar_kutilmoqda").int() ?: 0,
            ),
            d["sana"].str(),
        )
    }

    suspend fun tolovXabarYoz(obyektId: Long, summa: Double, sana: String, hujjatRaqam: String?, izoh: String?, opId: String = newOp()): KOut<Unit> =
        post("/api/tomon", KbBody.tolovXabar(kompaniyaId, obyektId, summa, sana, null, hujjatRaqam, izoh, opId)).out { Unit }

    // ---- laboratoriya
    private fun maydonlar(a: JsonArray?): List<KbMaydon> = a.orEmpty().mapNotNull { e ->
        val m = e.obj() ?: return@mapNotNull null
        KbMaydon(m["kalit"].str() ?: return@mapNotNull null, m["nom"].str().orEmpty(), m["tur"].str() ?: "matn", m["birlik"].str(), m["majburiy"].bool() == true)
    }

    suspend fun turlar(): KOut<List<KbSinovTuri>> = lab("turlar").out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { e -> e.obj()?.let { KbSinovTuri(it["kalit"].str() ?: return@mapNotNull null, it["nom"].str().orEmpty(), it["standart"].str(), maydonlar(it["maydonlar"].arr())) } }
    }

    suspend fun sorovlar(yonalish: String, holat: String? = null): KOut<List<KbSorov>> = lab("royxat", "yonalish" to yonalish, "holat" to holat).out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { e ->
            val x = e.obj() ?: return@mapNotNull null
            KbSorov(
                x["id"].lng() ?: return@mapNotNull null, x["sinov_nom"].str().orEmpty(), x["holat"].str().orEmpty(), x["natija"].str() ?: "kutilmoqda", x["muddat"].str(), x["kechikkan"].bool() == true, x["majburiy"].bool() == true,
                x["qayta_sinov"].bool() == true, x["obyekt_id"].lng() ?: 0L, x["obyekt_nom"].str(), x["aosr_raqam"].str(), x["qarshi_nom"].str(), x["protokol_raqam"].str(), x["konstruksiya"].str(),
                x["aosr_id"].lng(), x["qator_id"].lng(),
            )
        }
    }

    /** Yangi sinov so'rovi / qayta sinov (`sorov_yarat`): sayt `sorovYubor` bilan bir xil tana; natija = so'rov id. */
    suspend fun sorovYubor(p: KbSorovYuborish, opId: String = newOp()): KOut<Long> = post("/api/laboratoriya", KbBody.sorovYarat(kompaniyaId, p, opId)).out { o -> o.natija()?.get("id").lng() ?: 0L }

    /** Yangi sinov so'rovi formasi: faol laboratoriya aloqalari, sinov turlari va obyektlar (`/api/tomon?bolim=obyektlar`, bir obyekt bir marta). */
    suspend fun sorovForma(): KOut<KbSorovForma> {
        val a = when (val r = aloqalar()) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
        val t = when (val r = turlar()) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
        val o = when (val r = obyektlar()) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
        return KOut.Ok(KbSorovForma(kbLabAloqalari(a), t, o.distinctBy { it.obyektId }.map { KbSorovObyekt(it.obyektId, it.obyektNom) }))
    }

    suspend fun sorovTafsilot(id: Long): KOut<KbSorovTafsilot> = lab("tafsilot", "murojaat_id" to id).out { o ->
        val d = o.natija() ?: return@out null
        val s = d["sorov"].obj() ?: return@out null
        KbSorovTafsilot(
            s["id"].lng() ?: return@out null, s["sinov_nom"].str().orEmpty(), s["standart"].str(), maydonlar(s["maydonlar"].arr()), s["holat"].str().orEmpty(), s["natija"].str() ?: "kutilmoqda", s["matn"].str(),
            s["joy"].str(), s["muddat"].str(), s["konstruksiya"].str(), s["namuna_soni"].int(), s["obyekt_id"].lng(), s["obyekt_nom"].str(), s["aosr_raqam"].str(), s["protokol_raqam"].str(), s["protokol_sana"].str(),
            s["natija_maydon"].obj()?.mapValues { it.value.str().orEmpty() }.orEmpty(), s["xulosa"].str(), s["versiya"].lng() ?: 0L, s["men_laboratoriyaman"].bool() == true, s["beruvchi_nom"].str(),
            s["predpisaniya_id"].lng() != null, d["hujjatlar"].arr().orEmpty().mapNotNull { it.obj()?.get("document_id").lng() },
        )
    }

    suspend fun labNatijaYubor(p: KbLabNatijaYuborish): KOut<String> = post("/api/laboratoriya", KbBody.labNatija(kompaniyaId, p)).out { o -> (o.natija() ?: o)["qarz"].str() ?: "" }

    suspend fun stol(filtr: String): KOut<KbStol> = lab("stol", "filtr" to filtr).out { o ->
        val d = o.natija() ?: return@out null
        KbStol(
            d["filtr"].str() ?: filtr, d["jami"].obj()?.mapValues { it.value.int() ?: 0 }.orEmpty(),
            d["qatorlar"].arr().orEmpty().mapNotNull { e ->
                val x = e.obj() ?: return@mapNotNull null
                KbStolQator(
                    x["id"].lng() ?: return@mapNotNull null, x["sinov_nom"].str().orEmpty(), x["natija"].str() ?: "kutilmoqda", x["protokol_raqam"].str(), x["protokol_sana"].str(), x["obyekt_id"].lng() ?: 0L, x["obyekt_nom"].str(),
                    x["aosr_id"].lng(), x["aosr_raqam"].str(), x["qayta_sinov"].bool() == true, x["taqdim_id"].lng(), x["taqdim_holat"].str(), x["qaror_izoh"].str(),
                )
            },
        )
    }

    suspend fun labObyektlar(): KOut<List<KbLabObyekt>> = lab("obyektlar").out { o ->
        val d = o.natija() ?: return@out null
        d["obyektlar"].arr().orEmpty().mapNotNull { e ->
            val x = e.obj() ?: return@mapNotNull null
            KbLabObyekt(
                x["aloqa_id"].lng() ?: return@mapNotNull null, x["obyekt_id"].lng() ?: return@mapNotNull null, x["obyekt_nom"].str().orEmpty(), x["pudratchi_nom"].str().orEmpty(),
                x["aosrlar"].arr().orEmpty().mapNotNull { a -> a.obj()?.let { KbLabAosr(it["id"].lng() ?: return@mapNotNull null, it["raqam"].str(), it["ish_nomi"].str()) } },
            )
        }
    }

    suspend fun protokolYukla(p: KbProtokolYuklash, opId: String = newOp()): KOut<Unit> = post("/api/laboratoriya", KbBody.protokolYukla(kompaniyaId, p, opId)).out { Unit }
    suspend fun protokolQayta(murojaatId: Long): KOut<Unit> = post("/api/laboratoriya", KbBody.protokolQayta(kompaniyaId, murojaatId, newOp())).out { Unit }

    fun yangiOp(): String = newOp()

    private suspend fun tomonOqi(bolim: String, vararg p: Pair<String, String?>): KRes {
        val q = buildString { append("/api/tomon?bolim=").append(urlKod(bolim)).append("&kompaniya_id=").append(kompaniyaId); p.forEach { (k, v) -> if (!v.isNullOrEmpty()) append('&').append(k).append('=').append(urlKod(v)) } }
        return tr.call(q, "GET", null)
    }
    private fun JsonObject.payload(): JsonElement = this["natija"] ?: this

    private fun yoz(o: JsonObject) = YozNatija(o["id"].lng(), o["versiya"].lng())

    // ---------------- umumiy ro'yxatlar
    suspend fun aloqalarSavdo(): KOut<List<Aloqa>> = tomonOqi("aloqalar").kabOut { o ->
        (o["natija"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            Aloqa(r["id"].lng() ?: return@mapNotNull null, r["holat"].str().orEmpty(), r["men_rol"].str().orEmpty(), r["qarshi_rol"].str().orEmpty(), r["qarshi_nom"].str().orEmpty(), r["qarshi_kompaniya_id"].lng())
        }
    }
    suspend fun obyektlarSavdo(): KOut<List<Obyekt>> = post("/api/sb", KabBody.obyektlar(kompaniyaId)).kabOut { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; Obyekt(r["id"].lng() ?: return@mapNotNull null, r["nom"].str().orEmpty()) }
    }
    suspend fun shartnomalar(): KOut<List<Shartnoma>> = post("/api/sb", KabBody.shartnomalar(kompaniyaId)).kabOut { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; val id = r["id"].lng() ?: return@mapNotNull null; Shartnoma(id, r["raqam"].str() ?: "#$id") }
    }

    // ---------------- subpudratchi (ijrochi tomoni)
    private fun subAkt(r: JsonObject, id: Long) = SubAkt(
        id, r["aloqa_id"].lng() ?: 0L, r["obyekt_id"].lng() ?: 0L, r["obyekt_nom"].str().orEmpty(), r["oy"].str().orEmpty(), r["raqam"].str(), r["holat"].str().orEmpty(),
        r["taqdim_id"].lng(), r["qaror_izoh"].str(), r["sub_nom"].str().orEmpty(), r["gc_nom"].str().orEmpty(), r["qator_soni"].lng(), r["jami_qqs_siz"].dbl(),
    )

    suspend fun subIshlarim(): KOut<List<SubIsh>> = tomonOqi("sub_ishlarim").kabOut { o ->
        (o.payload().obj()?.get("ishlar").arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            SubIsh(r["id"].lng() ?: return@mapNotNull null, r["aloqa_id"].lng() ?: 0L, r["gc_nom"].str().orEmpty(), r["obyekt_id"].lng() ?: 0L, r["obyekt_nom"].str().orEmpty(),
                r["kod"].str(), r["nom"].str(), r["birlik"].str(), r["hajm"].dbl(), r["narx"].dbl(), r["qqs_foiz"].dbl(), r["qabul_hajm"].dbl(), r["kutilayotgan_hajm"].dbl(), r["qoralama_hajm"].dbl())
        }
    }
    suspend fun subAktlar(yonalish: String): KOut<List<SubAkt>> = tomonOqi("sub_aktlar", "yonalish" to yonalish).kabOut { o ->
        (o.payload().obj()?.get("aktlar").arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; subAkt(r, r["id"].lng() ?: return@mapNotNull null) }
    }
    suspend fun subTolov(): KOut<List<SubTolov>> = tomonOqi("sub_tolov").kabOut { o ->
        (o.payload().obj()?.get("aktlar").arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            SubTolov(r["akt_id"].lng() ?: return@mapNotNull null, r["oy"].str().orEmpty(), r["obyekt_nom"].str().orEmpty(), r["gc_nom"].str().orEmpty(), r["ruxsat"].bool() == true,
                r["jami_qqs_siz"].dbl(), r["shartnoma_qabul_qqs_siz"].dbl(), r["tolangan"].dbl())
        }
    }
    suspend fun subAktYoz(aloqaId: Long, obyektId: Long, oy: String, aktId: Long?, izoh: String?, qatorlar: List<Pair<Long, Double>>, opId: String = newOp()): KOut<YozNatija> =
        post("/api/tomon", KabBody.subAktYoz(kompaniyaId, aloqaId, obyektId, oy, aktId, izoh?.ifBlank { null }, qatorlar, opId)).kabOut(true) { yoz(it) }
    suspend fun subAktYubor(aktId: Long, izoh: String?, opId: String = newOp()): KOut<YozNatija> = post("/api/tomon", KabBody.subAktYubor(kompaniyaId, aktId, izoh, opId)).kabOut(true) { yoz(it) }
    suspend fun subAktQaytar(aktId: Long): KOut<YozNatija> = post("/api/tomon", KabBody.subAktQaytar(kompaniyaId, aktId, null)).kabOut(true) { yoz(it) }
    suspend fun subKunHisobot(topshiriqId: Long, sana: String, hajm: Double, izoh: String?, opId: String = newOp()): KOut<YozNatija> =
        post("/api/tomon", KabBody.subKunHisobot(kompaniyaId, topshiriqId, sana, hajm, izoh, opId)).kabOut(true) { yoz(it) }
    suspend fun subAktQabulli(aktId: Long): KOut<YozNatija> = post("/api/tomon", KabBody.subAktQabulli(kompaniyaId, aktId)).kabOut(true) { yoz(it) }

    // ---------------- subpudrat (bosh pudratchi tomoni)
    suspend fun subBoshqaruv(obyektId: Long): KOut<List<SubTopshiriq>> = tomonOqi("sub_boshqaruv", "obyekt_id" to obyektId.toString()).kabOut { o ->
        (o.payload().obj()?.get("topshiriqlar").arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            SubTopshiriq(r["id"].lng() ?: return@mapNotNull null, r["aloqa_id"].lng() ?: 0L, r["sub_nom"].str().orEmpty(), r["kod"].str(), r["nom"].str(), r["birlik"].str(),
                r["hajm"].dbl(), r["narx"].dbl(), r["qabul_hajm"].dbl(), r["kutilayotgan_hajm"].dbl())
        }
    }
    suspend fun subTopshiriqBekor(topshiriqId: Long): KOut<YozNatija> = post("/api/tomon", KabBody.subTopshiriqBekor(kompaniyaId, topshiriqId)).kabOut(true) { yoz(it) }
    suspend fun subQaror(taqdimId: Long, qaror: String, izoh: String?): KOut<YozNatija> = post("/api/tomon", KabBody.subQaror(kompaniyaId, taqdimId, qaror, izoh)).kabOut(true) { yoz(it) }

    private fun kunAkt(r: JsonObject, id: Long) = SubKunAkt(
        id, r["oy"].str().orEmpty(), r["holat"].str().orEmpty(), r["obyekt_nom"].str().orEmpty(), r["sub_nom"].str().orEmpty(), r["gc_nom"].str().orEmpty(), r["tomon"].str().orEmpty(),
        r["kutilmoqda"].lng() ?: 0L, r["qabul"].lng() ?: 0L, r["rad"].lng() ?: 0L,
    )
    suspend fun subKunNavbat(): KOut<List<SubKunAkt>> = tomonOqi("sub_kun_navbat").kabOut { o ->
        (o.payload().obj()?.get("aktlar").arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; kunAkt(r, r["sub_akt_id"].lng() ?: return@mapNotNull null) }
    }
    suspend fun subKunAkt(aktId: Long): KOut<List<SubKunQator>> = tomonOqi("sub_kun_navbat", "sub_akt_id" to aktId.toString()).kabOut { o ->
        (o.payload().obj()?.get("qatorlar").arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            SubKunQator(r["id"].lng() ?: return@mapNotNull null, r["topshiriq_id"].lng() ?: 0L, r["kod"].str(), r["nom"].str(), r["birlik"].str(), r["akt_hajm"].dbl(),
                r["kunlar"].arr().orEmptyList().mapNotNull { k ->
                    val y = k.obj() ?: return@mapNotNull null
                    SubKunYozuv(y["operation_id"].str() ?: return@mapNotNull null, y["sana"].str().orEmpty(), y["hajm"].dbl(), y["izoh"].str(), y["qaror"].str().orEmpty(), y["sabab"].str())
                }, r["qabul_jami"].dbl())
        }
    }
    suspend fun subKunQaror(qatorId: Long, kunOpId: String, qaror: String, sabab: String?): KOut<YozNatija> =
        post("/api/tomon", KabBody.subKunQaror(kompaniyaId, qatorId, kunOpId, qaror, sabab)).kabOut(true) { yoz(it) }
    suspend fun subOyXulosa(oy: String?): KOut<SubOyXulosa> = tomonOqi("sub_oy_xulosa", "oy" to oy).kabOut { o ->
        val p = o.payload().obj() ?: return@kabOut null
        SubOyXulosa(p["oy"].str().orEmpty(),
            p["aktlar"].arr().orEmptyList().mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; kunAkt(r, r["sub_akt_id"].lng() ?: return@mapNotNull null) },
            p["subpudratchilar"].arr().orEmptyList().mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; Triple(r["sub_nom"].str().orEmpty(), r["akt_soni"].lng() ?: 0L, r["summa_qqs_siz"].dbl()) })
    }

    // ---------------- tender
    private fun tRoyxat(r: JsonObject, id: Long) = TRoyxat(
        id, r["raqam"].str(), r["nom"].str().orEmpty(), r["tur"].str().orEmpty(), r["holat"].str().orEmpty(), r["effektiv_holat"].str() ?: r["holat"].str().orEmpty(), r["doira"].str().orEmpty(), r["muddat"].str(),
        r["raund"].lng() ?: 1L, r["versiya"].lng() ?: 0L, r["valyuta"].str() ?: "UZS", r["egasi"].bool() == true, r["egasi_nom"].str(), r["byudjet_qqs_bilan"].dbl(),
        r["qator_soni"].lng() ?: 0L, r["takliflar_soni"].lng(), r["mening_taklifim"].obj()?.get("holat").str(),
    )
    suspend fun tenderRoyxat(yonalish: String, tur: String? = null, holat: String? = null, keyinId: Long? = null): KOut<TRoyxatSahifa> =
        post("/api/sb", KabBody.tenderRoyxat(kompaniyaId, yonalish, tur, holat, null, keyinId)).kabOut { o ->
            val n = o["natija"].obj() ?: return@kabOut null
            TRoyxatSahifa((n["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; tRoyxat(r, r["id"].lng() ?: return@mapNotNull null) }, n["keyingi_id"].lng())
        }

    suspend fun tenderTafsilot(rfqId: Long): KOut<TTafsilot> = post("/api/sb", KabBody.tenderTafsilot(kompaniyaId, rfqId)).kabOut { o ->
        val n = o["natija"].obj() ?: return@kabOut null
        val f = n["rfq"].obj() ?: return@kabOut null
        val rux = n["ruxsat"].obj()
        TTafsilot(
            n["egasi"].bool() == true, n["ochilgan"].bool() == true, rux?.get("yoz").bool() == true, rux?.get("tasdiq").bool() == true,
            f["id"].lng() ?: rfqId, f["raqam"].str(), f["nom"].str().orEmpty(), f["tur"].str().orEmpty(), f["holat"].str().orEmpty(), f["effektiv_holat"].str() ?: f["holat"].str().orEmpty(),
            f["doira"].str().orEmpty(), f["muddat"].str(), f["izoh"].str(), f["tolov_sharti"].str(), f["valyuta"].str() ?: "UZS", f["qqs_foiz"].dbl(), f["raund"].lng() ?: 1L, f["versiya"].lng() ?: 0L,
            f["byudjet_qqs_bilan"].dbl(), f["golib_asos"].str(), f["shartnoma_id"].lng(), f["obyekt_id"].lng(), f["baholash_usuli"].str() ?: "narx",
            n["qatorlar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                TQator(r["id"].lng() ?: return@mapNotNull null, r["qator_no"].lng() ?: 0L, r["lot_no"].lng() ?: 1L, r["nom"].str().orEmpty(), r["birlik"].str().orEmpty(), r["miqdor"].dbl(),
                    r["yetkazish_joyi"].str(), r["mening_yutganim"].bool(), r["golib_taklif_qator_id"].lng(),
                    r["talab_sana"].str(), r["spets"].str(), r["zayavka_id"].lng(), r["resurs_kodi"].str())
            },
            n["takliflar_soni"].lng(),
            n["takliflar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                TTaklif(r["id"].lng() ?: return@mapNotNull null, r["yetkazuvchi_nom"].str(), r["holat"].str().orEmpty(), r["versiya"].lng() ?: 0L, r["yetkazish_narx"].dbl(), r["qqs_foiz"].dbl(),
                    r["tolov_sharti"].str(), r["amal_kun"].lng(), r["kafolat_oy"].lng(), r["izoh"].str(),
                    r["qatorlar"].arr().orEmptyList().mapNotNull { x ->
                        val q = x.obj() ?: return@mapNotNull null
                        TTaklifQator(q["rfq_qator_id"].lng() ?: return@mapNotNull null, q["taklif_qator_id"].lng() ?: 0L, q["narx"].dbl(), q["muddat_kun"].lng(), q["mavjud_miqdor"].dbl())
                    },
                    r["yetkazuvchi_kompaniya_id"].lng() ?: 0L, r["reyting"].obj()?.get("ball").dbl())
            },
            n["savollar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                TSavol(r["id"].lng() ?: return@mapNotNull null, r["savol"].str().orEmpty(), r["javob"].str(), r["ommaviy"].bool() == true, r["meniki"].bool() == true, r["savol_nom"].str())
            },
            n["buyurtmalar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                TBuyurtma(r["id"].lng() ?: return@mapNotNull null, r["holat"].str().orEmpty(), r["ijrochi_nom"].str(), r["summa_nds_siz"].dbl(), r["baho"].dbl())
            },
            f["savol_muddat"].str(), f["byudjet_korsatish"].bool() == true,
            f["meyor"].obj()?.mapNotNull { (k, v) -> v.dbl()?.let { k to it } }?.toMap().orEmpty(),
            f["qabul_kompaniya_idlar"].arr().orEmptyList().mapNotNull { it.lng() },
            n["baholar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                TBaho(r["taklif_id"].lng() ?: return@mapNotNull null, r["raund"].lng() ?: 1L, r["ballar"].obj()?.mapNotNull { (k, v) -> v.dbl()?.let { k to it } }?.toMap().orEmpty())
            },
        )
    }

    suspend fun tenderYetkazuvchilar(): KOut<List<TYetkazuvchi>> = post("/api/sb", KabBody.tenderYetkazuvchilar(kompaniyaId)).kabOut { o ->
        val n = o["natija"].obj() ?: return@kabOut null
        (n["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; TYetkazuvchi(r["kompaniya_id"].lng() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["reyting_ball"].dbl()) }
    }
    /** Zayavkalar (saytdagi `sbZayavkalarOl` + `mapRow`: eski ustun nomlari ham o'qiladi). */
    suspend fun zayavkalar(): KOut<List<ZayavkaManba>> = post("/api/sb", KabBody.zayavkalar(kompaniyaId)).kabOut { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            ZayavkaManba(r["id"].lng() ?: return@mapNotNull null, (r["item_text"].str() ?: r["maxsulot"].str()).orEmpty(), (r["requested_qty"].dbl() ?: r["miqdor"].dbl()) ?: 0.0,
                r["unit"].str() ?: r["birlik"].str(), r["required_date"].str() ?: r["sana_kerak"].str(), (r["delivered_qty"].dbl() ?: r["etkazilgan"].dbl()) ?: 0.0,
                r["remaining_qty"].dbl(), zayavkaHolati(r["status"].str() ?: r["holat"].str()), r["note"].str() ?: r["izoh"].str())
        }
    }
    suspend fun daraxtBolimlar(obyektId: Long): KOut<List<DaraxtBolim>> = post("/api/sb", KabBody.daraxtBolimlar(obyektId)).kabOut { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            if (r["tur"].str() != "rz") return@mapNotNull null
            DaraxtBolim(r["id"].lng() ?: return@mapNotNull null, r["ota_id"].lng(), r["daraja"].lng()?.toInt() ?: 0, r["kod"].str(), r["nom"].str(), r["tartib"].dbl())
        }.let { bolimlarTartibi(it) }
    }

    suspend fun tenderSaqla(s: TSaqla, opId: String = newOp()) = post("/api/sb-yoz", KabBody.tenderSaqla(kompaniyaId, s, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderBaholashSaqla(rfqId: Long, kutilgan: Long, ballar: List<Pair<Long, Map<Mezon, Double>>>, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderBaholashSaqla(kompaniyaId, rfqId, kutilgan, ballar, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderOtish(rfqId: Long, kutilgan: Long, ga: String, izoh: String?, shartnomaId: Long?, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderOtish(kompaniyaId, rfqId, kutilgan, ga, izoh, shartnomaId, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderRaund(rfqId: Long, kutilgan: Long, muddat: String, izoh: String, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderRaund(kompaniyaId, rfqId, kutilgan, muddat, izoh, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderTaklif(rfqId: Long, qatorlar: List<TTaklifYozuvQator>, izoh: String?, shart: TTaklifShart, opId: String) =
        post("/api/sb-yoz", KabBody.tenderTaklif(kompaniyaId, rfqId, qatorlar, izoh, shart, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderTaklifQaytar(taklifId: Long, kutilgan: Long, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderTaklifQaytar(kompaniyaId, taklifId, kutilgan, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderSavolBer(rfqId: Long, savol: String, opId: String = newOp()) = post("/api/sb-yoz", KabBody.tenderSavolBer(kompaniyaId, rfqId, savol, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderJavob(savolId: Long, javob: String, ommaviy: Boolean, opId: String = newOp()) = post("/api/sb-yoz", KabBody.tenderJavob(kompaniyaId, savolId, javob, ommaviy, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderGolib(rfqId: Long, kutilgan: Long, tanlov: List<Pair<Long, List<Long>>>, asos: String, yakun: Boolean, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderGolib(kompaniyaId, rfqId, kutilgan, tanlov, asos, yakun, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderBahoBer(buyurtmaId: Long, ball: Double, opId: String = newOp()) = post("/api/sb-yoz", KabBody.tenderBahoBer(kompaniyaId, buyurtmaId, ball, opId)).kabOut(true) { yoz(it) }

    // ---------------- ochiq tender (/api/tender-p1: `{ok, natija}` o'rami)
    suspend fun lotSmetadan(obyektId: Long, bolimId: Long?, tur: String, doira: String, muddat: String, nom: String?, izoh: String?, opId: String = newOp()): KOut<YozNatija> =
        post("/api/tender-p1", KabBody.p1("lot_smetadan", kompaniyaId, KabBody.lotSmetadan(obyektId, bolimId, tur, doira, muddat, nom, izoh), opId)).kabOut { YozNatija(it["natija"].obj()?.get("id").lng(), it["natija"].obj()?.get("versiya").lng()) }
    suspend fun korsatish(rfqId: Long, korsat: Boolean, opId: String = newOp()): KOut<Unit> =
        post("/api/tender-p1", KabBody.p1("korsatish", kompaniyaId, buildJsonObject { put("rfq_id", rfqId); put("korsat", korsat) }, opId)).kabOut { Unit }
    suspend fun aloqaOrnat(rfqId: Long, taklifId: Long, opId: String = newOp()): KOut<Unit> =
        post("/api/tender-p1", KabBody.p1("aloqa", kompaniyaId, buildJsonObject { put("rfq_id", rfqId); put("taklif_id", taklifId) }, opId)).kabOut { Unit }
    suspend fun narxManba(rfqId: Long, opId: String = newOp()): KOut<Unit> =
        post("/api/tender-p1", KabBody.p1("narx_manba", kompaniyaId, buildJsonObject { put("rfq_id", rfqId) }, opId)).kabOut { Unit }
    /** Tender bayonnomasi (faqat o'qish; sayt `bayonnomaOl` bilan bir xil tana, operation_id YO'Q). */
    suspend fun bayonnoma(rfqId: Long): KOut<Bayonnoma> =
        post("/api/tender-p1", KabBody.p1("bayonnoma", kompaniyaId, buildJsonObject { put("rfq_id", rfqId) }, null)).kabOut { o -> o["natija"].obj()?.let { bayonnomaOqi(it) } }
    suspend fun ishQadam(rfqId: Long, qadam: String, opId: String = newOp()): KOut<Unit> =
        post("/api/tender-p1", KabBody.p1("ish_qadam", kompaniyaId, buildJsonObject { put("rfq_id", rfqId); put("qadam", qadam) }, opId)).kabOut { Unit }

    // ---------------- yetkazuvchi (buyurtmalar)
    suspend fun buyurtmalar(yonalish: String): KOut<List<BRoyxat>> = post("/api/sb-yoz", KabBody.buyurtmaRoyxat(kompaniyaId, yonalish)).kabOut(true) { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            BRoyxat(r["id"].lng() ?: return@mapNotNull null, r["holat"].str().orEmpty(), r["bosqich"].str(), r["summa_nds_siz"].dbl(), r["versiya"].lng() ?: 0L,
                r["xaridor_kompaniya_id"].lng() ?: 0L, r["ijrochi_kompaniya_id"].lng() ?: 0L, r["qator_soni"].lng() ?: 0L)
        }
    }
    suspend fun buyurtmaQatorlari(id: Long): KOut<List<BQator>> = post("/api/sb-yoz", KabBody.buyurtmaTafsilot(kompaniyaId, id)).kabOut(true) { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            BQator(r["id"].lng() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["birlik"].str().orEmpty(), r["miqdor"].dbl(), r["qabul_miqdor"].dbl())
        }
    }
    suspend fun buyurtmaTolov(): KOut<List<BTolov>> = post("/api/sb-yoz", KabBody.buyurtmaTolov(kompaniyaId)).kabOut(true) { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            BTolov(r["buyurtma_id"].lng() ?: return@mapNotNull null, r["xaridor_nom"].str().orEmpty(), r["ruxsat"].bool() == true, r["qarz_qqs_bilan"].dbl(), r["tolov_holati"].str())
        }
    }
    suspend fun buyurtmaOtish(id: Long, kutilgan: Long, holat: String, opId: String = newOp()) = post("/api/sb-yoz", KabBody.buyurtmaOtish(kompaniyaId, id, kutilgan, holat, opId)).kabOut(true) { yoz(it) }
    suspend fun buyurtmaOlish(id: Long, kutilgan: Long, manzil: String, opId: String = newOp()) = post("/api/sb-yoz", KabBody.buyurtmaOlish(kompaniyaId, id, kutilgan, manzil, opId)).kabOut(true) { yoz(it) }
}

private fun JsonArray?.orEmptyList(): List<JsonElement> = this?.toList() ?: emptyList()
