package uz.anncorp.qurai.ui.kabinet

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlin.math.abs
import kotlin.math.roundToLong
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str
import uz.anncorp.qurai.ui.kompaniya.urlKod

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
)
data class KbKutish(val hujjat: Int, val murojaatJavob: Int, val murojaatTekshiruv: Int, val kechikkan: Int, val tolovXabar: Int) { val jami: Int get() = hujjat + murojaatJavob + murojaatTekshiruv }
data class KbBugun(val obyektlar: List<KbBugunObyekt>, val kutish: KbKutish, val sana: String?)

// ---------------------------------------------------------------- modellar: laboratoriya
data class KbMaydon(val kalit: String, val nom: String, val tur: String, val birlik: String?, val majburiy: Boolean)
data class KbSinovTuri(val kalit: String, val nom: String, val standart: String?, val maydonlar: List<KbMaydon>)
data class KbSorov(
    val id: Long, val sinovNom: String, val holat: String, val natija: String, val muddat: String?, val kechikkan: Boolean, val majburiy: Boolean, val qayta: Boolean,
    val obyektId: Long, val obyektNom: String?, val aosrRaqam: String?, val qarshiNom: String?, val protokolRaqam: String?, val konstruksiya: String?,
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
    /** Buyurtmachining o'z hujjat qarori (sayt `taqdimQarori`): korilmoqda | qabul | rad | tuzatish. */
    fun buyurtmachiQaror(kid: Long, taqdimId: Long, qaror: String, izoh: String?) = buildJsonObject {
        put("amal", "qaror"); put("kompaniya_id", kid); put("taqdim_id", taqdimId); put("qaror", qaror)
        if (izoh.isNullOrBlank()) put("izoh", JsonNull) else put("izoh", izoh.trim())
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
    suspend fun buyurtmachiQaror(taqdimId: Long, qaror: String, izoh: String?): KOut<Unit> = post("/api/tomon", KbBody.buyurtmachiQaror(kompaniyaId, taqdimId, qaror, izoh)).out { Unit }

    // ---- buyurtmachi
    suspend fun aloqalar(): KOut<List<KbAloqa>> = tomon("aloqalar").out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { e -> e.obj()?.let { KbAloqa(it["id"].lng() ?: return@mapNotNull null, it["holat"].str().orEmpty(), it["qarshi_nom"].str().orEmpty(), it["qarshi_rol"].str().orEmpty()) } }
    }

    suspend fun bugun(): KOut<KbBugun> = tomon("bugun").out { o ->
        val d = o.natija() ?: return@out null
        fun paket(x: JsonObject, k: String) = x[k].obj()?.get("qqs_bilan").dbl()
        val k = d["kutayotgan"].obj()
        KbBugun(
            d["obyektlar"].arr().orEmpty().mapNotNull { e ->
                val x = e.obj() ?: return@mapNotNull null
                KbBugunObyekt(
                    x["aloqa_id"].lng() ?: return@mapNotNull null, x["obyekt_id"].lng() ?: return@mapNotNull null, x["obyekt_nom"].str().orEmpty(), x["qarshi_nom"].str().orEmpty(), x["shartnoma_raqam"].str(), x["shartnoma_summa"].dbl(),
                    paket(x, "smeta"), paket(x, "fakt"), paket(x, "f2"), x["f3"].obj()?.get("summa").dbl(), x["tolangan"].obj()?.get("summa").dbl(), x["qarz"].dbl(), x["xabar_kutilmoqda"].dbl(),
                    x["kutayotgan_taqdim"].int() ?: 0, x["ochiq_murojaat"].int() ?: 0,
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
            )
        }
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
}
